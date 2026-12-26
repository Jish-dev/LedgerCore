import { Types } from 'mongoose';
import { Account } from '../models/Account';
import { AccountingBook } from '../models/AccountingBook';
import { AccountingPeriod } from '../models/AccountingPeriod';
import { BankStatementLine } from '../models/BankStatement';
import { PurchaseBill, SalesInvoice } from '../models/ErpEntities';
import { JournalEntry } from '../models/JournalEntry';
import { POSTED_LEDGER_STATUSES } from '../types/accounting';
import { NotFoundError } from '../utils/errors';
import { computeSignedBalance, getBookOrThrow } from './coaService';

export interface ReportFilter {
  companyId: string;
  fromDate?: Date;
  toDate?: Date;
  asOfDate?: Date;
  branchId?: string;
  financialYearId?: string;
  accountId?: string;
  compareFromDate?: Date;
  compareToDate?: Date;
}

function buildPostedMatch(
  bookId: Types.ObjectId,
  filter: { fromDate?: Date; toDate?: Date; branchId?: string }
) {
  const match: Record<string, unknown> = {
    bookId,
    status: { $in: POSTED_LEDGER_STATUSES },
  };
  if (filter.branchId) {
    match.branchId = new Types.ObjectId(filter.branchId);
  }
  if (filter.fromDate || filter.toDate) {
    const range: Record<string, Date> = {};
    if (filter.fromDate) range.$gte = filter.fromDate;
    if (filter.toDate) {
      const end = new Date(filter.toDate);
      if (end.getUTCHours() === 0 && end.getUTCMinutes() === 0 && end.getUTCSeconds() === 0) {
        end.setUTCHours(23, 59, 59, 999);
      }
      range.$lte = end;
    }
    match.journalDate = range;
  }
  return match;
}

async function aggregateAccountMovements(
  bookId: Types.ObjectId,
  filter: { fromDate?: Date; toDate?: Date; branchId?: string }
) {
  const match = buildPostedMatch(bookId, filter);
  const rows = await JournalEntry.aggregate([
    { $match: match },
    { $unwind: '$lines' },
    {
      $group: {
        _id: '$lines.accountId',
        debitMinor: { $sum: '$lines.debitMinor' },
        creditMinor: { $sum: '$lines.creditMinor' },
      },
    },
  ]);

  const map = new Map<string, { debitMinor: number; creditMinor: number }>();
  for (const r of rows) {
    map.set(String(r._id), { debitMinor: r.debitMinor || 0, creditMinor: r.creditMinor || 0 });
  }
  return map;
}

export async function getAccountingOverview(
  companyId: string,
  filters?: { branchId?: string; fromDate?: Date; toDate?: Date }
) {
  const book = await AccountingBook.findOne({ companyId, status: 'ACTIVE' }).lean();
  if (!book) {
    return {
      initialized: false,
      book: null,
    };
  }

  const bookId = book._id as Types.ObjectId;
  const asOf = filters?.toDate || new Date();
  const [bs, pnl, tb, accounts, mapById, periods] = await Promise.all([
    getBalanceSheetReport({
      companyId,
      asOfDate: asOf,
      branchId: filters?.branchId,
    }),
    getProfitAndLossReport({
      companyId,
      fromDate: filters?.fromDate || book.fyStartDate,
      toDate: asOf,
      branchId: filters?.branchId,
    }),
    getTrialBalanceReport({
      companyId,
      fromDate: filters?.fromDate,
      toDate: asOf,
      branchId: filters?.branchId,
    }),
    Account.find({ bookId, isPosting: true }).lean(),
    aggregateAccountMovements(bookId, {
      toDate: asOf,
      branchId: filters?.branchId,
    }),
    AccountingPeriod.find({ bookId }).sort({ startDate: 1 }).lean(),
  ]);

  const getBalForAccountId = (id?: Types.ObjectId) => {
    if (!id) return 0;
    const acc = accounts.find((a) => String(a._id) === String(id));
    if (!acc) return 0;
    const mov = mapById.get(String(id)) || { debitMinor: 0, creditMinor: 0 };
    return computeSignedBalance(acc.normalBalance, mov.debitMinor, mov.creditMinor);
  };

  // Sum all Cash-type accounts and Bank-type accounts
  let cashBalanceMinor = 0;
  let bankBalanceMinor = 0;
  for (const acc of accounts) {
    const mov = mapById.get(String(acc._id)) || { debitMinor: 0, creditMinor: 0 };
    const bal = computeSignedBalance(acc.normalBalance, mov.debitMinor, mov.creditMinor);
    if (acc.accountType === 'Cash') cashBalanceMinor += bal;
    if (acc.accountType === 'Bank') bankBalanceMinor += bal;
  }

  const accountsReceivableMinor = getBalForAccountId(book.defaultMappings?.accountsReceivableAccountId);
  const accountsPayableMinor = getBalForAccountId(book.defaultMappings?.accountsPayableAccountId);

  const now = new Date();
  const currentPeriod =
    periods.find((p) => p.status === 'OPEN' && p.startDate <= now && p.endDate >= now) ||
    periods.find((p) => p.status === 'OPEN') ||
    null;
  const closedPeriods = periods.filter((p) => p.status === 'CLOSED' || p.status === 'LOCKED');
  const lastClosedPeriod = closedPeriods.length > 0 ? closedPeriods[closedPeriods.length - 1] : null;

  const [draftJournals, postedJournals, pendingApprovals, unreconciledTransactions, recentJournals] =
    await Promise.all([
      JournalEntry.countDocuments({ bookId, status: 'DRAFT' }),
      JournalEntry.countDocuments({ bookId, status: 'POSTED' }),
      JournalEntry.countDocuments({ bookId, status: 'PENDING_APPROVAL' }),
      BankStatementLine.countDocuments({ bookId, matchStatus: { $in: ['UNMATCHED', 'PARTIAL'] } }),
      JournalEntry.find({ bookId })
        .sort({ createdAt: -1 })
        .limit(8)
        .select('journalNumber journalDate sourceModule description totalDebitMinor status createdAt')
        .lean(),
    ]);

  // Accounting integrity checks
  const unbalancedPostedCount = await JournalEntry.countDocuments({
    bookId,
    status: { $in: POSTED_LEDGER_STATUSES },
    $expr: { $ne: ['$totalDebitMinor', '$totalCreditMinor'] },
  });

  return {
    initialized: true,
    book,
    kpis: {
      totalAssetsMinor: bs.totalAssetsMinor,
      totalLiabilitiesMinor: bs.totalLiabilitiesMinor,
      totalEquityMinor: bs.totalEquityWithEarningsMinor,
      totalRevenueMinor: pnl.totalRevenueMinor,
      totalExpensesMinor: pnl.totalExpensesMinor,
      netProfitMinor: pnl.netProfitMinor,
      cashBalanceMinor,
      bankBalanceMinor,
      accountsReceivableMinor,
      accountsPayableMinor,
    },
    periods: {
      currentPeriod,
      lastClosedPeriod,
    },
    counts: {
      draftJournals,
      postedJournals,
      pendingApprovals,
      unreconciledTransactions,
    },
    recentJournals,
    integrity: {
      trialBalanceBalanced: tb.isBalanced,
      trialBalanceDifferenceMinor: tb.totals.closingDebitMinor - tb.totals.closingCreditMinor,
      balanceSheetBalanced: bs.equationBalanced,
      balanceSheetDifferenceMinor:
        bs.totalAssetsMinor - (bs.totalLiabilitiesMinor + bs.totalEquityWithEarningsMinor),
      unbalancedPostedCount,
    },
  };
}

export async function getTrialBalanceReport(filter: ReportFilter) {
  const book = await getBookOrThrow(filter.companyId);
  const bookId = book._id as Types.ObjectId;
  const accounts = await Account.find({ bookId, isPosting: true }).sort({ code: 1 }).lean();

  const openingMap = filter.fromDate
    ? await aggregateAccountMovements(bookId, {
        toDate: new Date(filter.fromDate.getTime() - 1),
        branchId: filter.branchId,
      })
    : new Map<string, { debitMinor: number; creditMinor: number }>();

  const periodMap = await aggregateAccountMovements(bookId, {
    fromDate: filter.fromDate,
    toDate: filter.toDate,
    branchId: filter.branchId,
  });

  let totalOpeningDebitMinor = 0;
  let totalOpeningCreditMinor = 0;
  let totalPeriodDebitMinor = 0;
  let totalPeriodCreditMinor = 0;
  let totalClosingDebitMinor = 0;
  let totalClosingCreditMinor = 0;

  const rows = accounts
    .map((acc) => {
      const op = openingMap.get(String(acc._id)) || { debitMinor: 0, creditMinor: 0 };
      const per = periodMap.get(String(acc._id)) || { debitMinor: 0, creditMinor: 0 };

      const opNet = op.debitMinor - op.creditMinor;
      const openingDebitMinor = opNet > 0 ? opNet : 0;
      const openingCreditMinor = opNet < 0 ? Math.abs(opNet) : 0;

      const closingNet = opNet + (per.debitMinor - per.creditMinor);
      const closingDebitMinor = closingNet > 0 ? closingNet : 0;
      const closingCreditMinor = closingNet < 0 ? Math.abs(closingNet) : 0;

      totalOpeningDebitMinor += openingDebitMinor;
      totalOpeningCreditMinor += openingCreditMinor;
      totalPeriodDebitMinor += per.debitMinor;
      totalPeriodCreditMinor += per.creditMinor;
      totalClosingDebitMinor += closingDebitMinor;
      totalClosingCreditMinor += closingCreditMinor;

      return {
        accountId: String(acc._id),
        code: acc.code,
        name: acc.name,
        classification: acc.classification,
        openingDebitMinor,
        openingCreditMinor,
        periodDebitMinor: per.debitMinor,
        periodCreditMinor: per.creditMinor,
        closingDebitMinor,
        closingCreditMinor,
      };
    })
    .filter(
      (r) =>
        r.openingDebitMinor ||
        r.openingCreditMinor ||
        r.periodDebitMinor ||
        r.periodCreditMinor ||
        r.closingDebitMinor ||
        r.closingCreditMinor
    );

  return {
    bookName: book.bookName,
    baseCurrency: book.baseCurrency,
    currencyPrecision: book.currencyPrecision,
    rows,
    totals: {
      openingDebitMinor: totalOpeningDebitMinor,
      openingCreditMinor: totalOpeningCreditMinor,
      periodDebitMinor: totalPeriodDebitMinor,
      periodCreditMinor: totalPeriodCreditMinor,
      closingDebitMinor: totalClosingDebitMinor,
      closingCreditMinor: totalClosingCreditMinor,
    },
    isBalanced:
      totalClosingDebitMinor === totalClosingCreditMinor &&
      totalPeriodDebitMinor === totalPeriodCreditMinor,
  };
}

export async function getProfitAndLossReport(filter: ReportFilter) {
  const book = await getBookOrThrow(filter.companyId);
  const bookId = book._id as Types.ObjectId;
  const accounts = await Account.find({
    bookId,
    isPosting: true,
    classification: { $in: ['REVENUE', 'EXPENSE'] },
  })
    .sort({ code: 1 })
    .lean();

  const movMap = await aggregateAccountMovements(bookId, {
    fromDate: filter.fromDate,
    toDate: filter.toDate,
    branchId: filter.branchId,
  });

  const revenueItems: Array<{ accountId: string; code: string; name: string; amountMinor: number }> = [];
  const otherIncomeItems: Array<{ accountId: string; code: string; name: string; amountMinor: number }> = [];
  const cogsItems: Array<{ accountId: string; code: string; name: string; amountMinor: number }> = [];
  const operatingExpenseItems: Array<{ accountId: string; code: string; name: string; amountMinor: number }> = [];
  const adminExpenseItems: Array<{ accountId: string; code: string; name: string; amountMinor: number }> = [];
  const financeExpenseItems: Array<{ accountId: string; code: string; name: string; amountMinor: number }> = [];

  for (const acc of accounts) {
    const mov = movMap.get(String(acc._id));
    if (!mov) continue;

    if (acc.classification === 'REVENUE') {
      const net = mov.creditMinor - mov.debitMinor; // contra-revenue becomes negative
      if (net === 0) continue;
      const item = { accountId: String(acc._id), code: acc.code, name: acc.name, amountMinor: net };
      if (acc.accountType === 'Other Income') {
        otherIncomeItems.push(item);
      } else {
        revenueItems.push(item);
      }
    } else {
      const net = mov.debitMinor - mov.creditMinor;
      if (net === 0) continue;
      const item = { accountId: String(acc._id), code: acc.code, name: acc.name, amountMinor: net };
      if (acc.accountType === 'COGS') {
        cogsItems.push(item);
      } else if (acc.accountType === 'Administrative Expense') {
        adminExpenseItems.push(item);
      } else if (acc.accountType === 'Finance Expense') {
        financeExpenseItems.push(item);
      } else {
        operatingExpenseItems.push(item);
      }
    }
  }

  const sum = (arr: Array<{ amountMinor: number }>) => arr.reduce((s, x) => s + x.amountMinor, 0);
  const operatingRevenueMinor = sum(revenueItems);
  const otherIncomeMinor = sum(otherIncomeItems);
  const totalRevenueMinor = operatingRevenueMinor + otherIncomeMinor;
  const cogsMinor = sum(cogsItems);
  const grossProfitMinor = operatingRevenueMinor - cogsMinor;
  const operatingExpensesMinor = sum(operatingExpenseItems);
  const adminExpensesMinor = sum(adminExpenseItems);
  const financeExpensesMinor = sum(financeExpenseItems);
  const totalExpensesMinor = cogsMinor + operatingExpensesMinor + adminExpensesMinor + financeExpensesMinor;
  const netProfitMinor = totalRevenueMinor - totalExpensesMinor;

  return {
    baseCurrency: book.baseCurrency,
    currencyPrecision: book.currencyPrecision,
    sections: {
      revenue: revenueItems,
      otherIncome: otherIncomeItems,
      cogs: cogsItems,
      operatingExpenses: operatingExpenseItems,
      adminExpenses: adminExpenseItems,
      financeExpenses: financeExpenseItems,
    },
    operatingRevenueMinor,
    otherIncomeMinor,
    totalRevenueMinor,
    cogsMinor,
    grossProfitMinor,
    operatingExpensesMinor,
    adminExpensesMinor,
    financeExpensesMinor,
    totalExpensesMinor,
    netProfitMinor,
  };
}

export async function getBalanceSheetReport(filter: ReportFilter) {
  const book = await getBookOrThrow(filter.companyId);
  const bookId = book._id as Types.ObjectId;
  const asOfDate = filter.asOfDate || filter.toDate || new Date();

  const accounts = await Account.find({ bookId, isPosting: true }).sort({ code: 1 }).lean();
  const movMap = await aggregateAccountMovements(bookId, {
    toDate: asOfDate,
    branchId: filter.branchId,
  });

  // Build parent map to distinguish Current vs Non-Current
  const allAccounts = await Account.find({ bookId }).lean();
  const parentById = new Map(allAccounts.map((a) => [String(a._id), a]));

  const isNonCurrent = (acc: (typeof accounts)[number]): boolean => {
    if (['Fixed Asset', 'Contra Asset', 'Long-Term Liability'].includes(acc.accountType)) {
      return true;
    }
    let pid = acc.parentId ? String(acc.parentId) : null;
    while (pid) {
      const parent = parentById.get(pid);
      if (!parent) break;
      if (parent.name.toLowerCase().includes('non-current')) return true;
      pid = parent.parentId ? String(parent.parentId) : null;
    }
    return false;
  };

  const currentAssets: Array<{ accountId: string; code: string; name: string; amountMinor: number }> = [];
  const nonCurrentAssets: Array<{ accountId: string; code: string; name: string; amountMinor: number }> = [];
  const currentLiabilities: Array<{ accountId: string; code: string; name: string; amountMinor: number }> = [];
  const nonCurrentLiabilities: Array<{ accountId: string; code: string; name: string; amountMinor: number }> = [];
  const equityItems: Array<{ accountId: string; code: string; name: string; amountMinor: number }> = [];

  let unclosedNominalEarningsMinor = 0;

  for (const acc of accounts) {
    const mov = movMap.get(String(acc._id)) || { debitMinor: 0, creditMinor: 0 };

    if (acc.classification === 'ASSET') {
      const net = mov.debitMinor - mov.creditMinor; // contra-assets reduce total assets naturally
      if (net === 0) continue;
      const item = { accountId: String(acc._id), code: acc.code, name: acc.name, amountMinor: net };
      if (isNonCurrent(acc)) nonCurrentAssets.push(item);
      else currentAssets.push(item);
    } else if (acc.classification === 'LIABILITY') {
      const net = mov.creditMinor - mov.debitMinor;
      if (net === 0) continue;
      const item = { accountId: String(acc._id), code: acc.code, name: acc.name, amountMinor: net };
      if (isNonCurrent(acc)) nonCurrentLiabilities.push(item);
      else currentLiabilities.push(item);
    } else if (acc.classification === 'EQUITY') {
      const net = mov.creditMinor - mov.debitMinor;
      if (net === 0) continue;
      equityItems.push({ accountId: String(acc._id), code: acc.code, name: acc.name, amountMinor: net });
    } else if (acc.classification === 'REVENUE' || acc.classification === 'EXPENSE') {
      // Unclosed revenue & expense balances up to asOfDate form Current-Period Earnings
      unclosedNominalEarningsMinor += mov.creditMinor - mov.debitMinor;
    }
  }

  const sum = (arr: Array<{ amountMinor: number }>) => arr.reduce((s, x) => s + x.amountMinor, 0);
  const totalCurrentAssetsMinor = sum(currentAssets);
  const totalNonCurrentAssetsMinor = sum(nonCurrentAssets);
  const totalAssetsMinor = totalCurrentAssetsMinor + totalNonCurrentAssetsMinor;

  const totalCurrentLiabilitiesMinor = sum(currentLiabilities);
  const totalNonCurrentLiabilitiesMinor = sum(nonCurrentLiabilities);
  const totalLiabilitiesMinor = totalCurrentLiabilitiesMinor + totalNonCurrentLiabilitiesMinor;

  const baseEquityMinor = sum(equityItems);
  const totalEquityWithEarningsMinor = baseEquityMinor + unclosedNominalEarningsMinor;

  return {
    baseCurrency: book.baseCurrency,
    currencyPrecision: book.currencyPrecision,
    asOfDate,
    sections: {
      currentAssets,
      nonCurrentAssets,
      currentLiabilities,
      nonCurrentLiabilities,
      equity: equityItems,
    },
    totalCurrentAssetsMinor,
    totalNonCurrentAssetsMinor,
    totalAssetsMinor,
    totalCurrentLiabilitiesMinor,
    totalNonCurrentLiabilitiesMinor,
    totalLiabilitiesMinor,
    baseEquityMinor,
    currentPeriodEarningsMinor: unclosedNominalEarningsMinor,
    totalEquityWithEarningsMinor,
    equationBalanced: totalAssetsMinor === totalLiabilitiesMinor + totalEquityWithEarningsMinor,
  };
}

export async function getCashFlowReport(filter: ReportFilter) {
  const book = await getBookOrThrow(filter.companyId);
  const bookId = book._id as Types.ObjectId;
  const accounts = await Account.find({ bookId, isPosting: true }).lean();
  const accMap = new Map(accounts.map((a) => [String(a._id), a]));

  const cashAccountIds = new Set(
    accounts.filter((a) => a.accountType === 'Cash' || a.accountType === 'Bank').map((a) => String(a._id))
  );

  // Opening cash before fromDate
  let openingCashMinor = 0;
  if (filter.fromDate) {
    const preMap = await aggregateAccountMovements(bookId, {
      toDate: new Date(filter.fromDate.getTime() - 1),
      branchId: filter.branchId,
    });
    for (const cid of cashAccountIds) {
      const m = preMap.get(cid);
      if (m) openingCashMinor += m.debitMinor - m.creditMinor;
    }
  }

  const match = buildPostedMatch(bookId, {
    fromDate: filter.fromDate,
    toDate: filter.toDate,
    branchId: filter.branchId,
  });

  const journals = await JournalEntry.find(match).sort({ journalDate: 1 }).lean();

  const operating: Array<{ label: string; amountMinor: number }> = [];
  const investing: Array<{ label: string; amountMinor: number }> = [];
  const financing: Array<{ label: string; amountMinor: number }> = [];

  let operatingTotalMinor = 0;
  let investingTotalMinor = 0;
  let financingTotalMinor = 0;

  for (const j of journals) {
    let cashDeltaMinor = 0;
    const nonCashLines: typeof j.lines = [];

    for (const line of j.lines) {
      if (cashAccountIds.has(String(line.accountId))) {
        cashDeltaMinor += line.debitMinor - line.creditMinor;
      } else {
        nonCashLines.push(line);
      }
    }

    if (cashDeltaMinor === 0 || nonCashLines.length === 0) continue;

    // Determine dominant cash flow activity from counterparty non-cash lines
    const categoryTotals = { OPERATING: 0, INVESTING: 0, FINANCING: 0 };
    for (const ncl of nonCashLines) {
      const acc = accMap.get(String(ncl.accountId));
      const cat =
        acc?.cashFlowCategory && acc.cashFlowCategory !== 'NONE'
          ? acc.cashFlowCategory
          : 'OPERATING';
      categoryTotals[cat] += ncl.debitMinor + ncl.creditMinor;
    }

    let dominant: 'OPERATING' | 'INVESTING' | 'FINANCING' = 'OPERATING';
    if (categoryTotals.INVESTING > categoryTotals.OPERATING && categoryTotals.INVESTING >= categoryTotals.FINANCING) {
      dominant = 'INVESTING';
    } else if (categoryTotals.FINANCING > categoryTotals.OPERATING) {
      dominant = 'FINANCING';
    }

    const item = {
      label: `${j.journalNumber}: ${j.description}`,
      amountMinor: cashDeltaMinor,
    };

    if (dominant === 'INVESTING') {
      investing.push(item);
      investingTotalMinor += cashDeltaMinor;
    } else if (dominant === 'FINANCING') {
      financing.push(item);
      financingTotalMinor += cashDeltaMinor;
    } else {
      operating.push(item);
      operatingTotalMinor += cashDeltaMinor;
    }
  }

  const netCashMovementMinor = operatingTotalMinor + investingTotalMinor + financingTotalMinor;
  const closingCashMinor = openingCashMinor + netCashMovementMinor;

  return {
    baseCurrency: book.baseCurrency,
    currencyPrecision: book.currencyPrecision,
    openingCashMinor,
    operatingTotalMinor,
    investingTotalMinor,
    financingTotalMinor,
    netCashMovementMinor,
    closingCashMinor,
    reconciles: openingCashMinor + netCashMovementMinor === closingCashMinor,
    activities: {
      operating,
      investing,
      financing,
    },
  };
}

export async function getGeneralLedgerReport(filter: ReportFilter) {
  const book = await getBookOrThrow(filter.companyId);
  const bookId = book._id as Types.ObjectId;

  const accountQuery: Record<string, unknown> = { bookId, isPosting: true };
  if (filter.accountId) accountQuery._id = new Types.ObjectId(filter.accountId);
  const accounts = await Account.find(accountQuery).sort({ code: 1 }).lean();

  const openingMap = filter.fromDate
    ? await aggregateAccountMovements(bookId, {
        toDate: new Date(filter.fromDate.getTime() - 1),
        branchId: filter.branchId,
      })
    : new Map<string, { debitMinor: number; creditMinor: number }>();

  const txMatch = buildPostedMatch(bookId, {
    fromDate: filter.fromDate,
    toDate: filter.toDate,
    branchId: filter.branchId,
  });
  if (filter.accountId) {
    txMatch['lines.accountId'] = new Types.ObjectId(filter.accountId);
  }

  const journals = await JournalEntry.find(txMatch)
    .sort({ journalDate: 1, postedAt: 1, journalNumber: 1 })
    .lean();

  const ledgerByAccount = new Map<
    string,
    Array<{
      journalId: string;
      journalNumber: string;
      journalDate: Date;
      referenceNumber?: string;
      narration: string;
      debitMinor: number;
      creditMinor: number;
    }>
  >();

  for (const j of journals) {
    for (const line of j.lines) {
      const aid = String(line.accountId);
      if (filter.accountId && aid !== filter.accountId) continue;
      if (!ledgerByAccount.has(aid)) ledgerByAccount.set(aid, []);
      ledgerByAccount.get(aid)!.push({
        journalId: String(j._id),
        journalNumber: j.journalNumber,
        journalDate: j.journalDate,
        referenceNumber: j.referenceNumber,
        narration: line.narration || j.description,
        debitMinor: line.debitMinor,
        creditMinor: line.creditMinor,
      });
    }
  }

  const ledgers = accounts
    .map((acc) => {
      const aid = String(acc._id);
      const op = openingMap.get(aid) || { debitMinor: 0, creditMinor: 0 };
      const openingBalanceMinor = computeSignedBalance(acc.normalBalance, op.debitMinor, op.creditMinor);
      let running = openingBalanceMinor;
      const entries = (ledgerByAccount.get(aid) || []).map((e) => {
        running += computeSignedBalance(acc.normalBalance, e.debitMinor, e.creditMinor);
        return { ...e, runningBalanceMinor: running };
      });
      return {
        accountId: aid,
        code: acc.code,
        name: acc.name,
        classification: acc.classification,
        normalBalance: acc.normalBalance,
        openingBalanceMinor,
        closingBalanceMinor: running,
        entries,
      };
    })
    .filter((l) => l.openingBalanceMinor !== 0 || l.entries.length > 0 || Boolean(filter.accountId));

  return {
    baseCurrency: book.baseCurrency,
    currencyPrecision: book.currencyPrecision,
    ledgers,
  };
}

export async function getAgingReport(companyId: string, type: 'AR' | 'AP', asOfDate = new Date()) {
  const book = await getBookOrThrow(companyId);
  const buckets = {
    current: 0,
    days1to30: 0,
    days31to60: 0,
    days61to90: 0,
    days90plus: 0,
    totalOutstandingMinor: 0,
  };

  const rows: Array<{
    documentId: string;
    documentNumber: string;
    partyName: string;
    documentDate: Date;
    dueDate: Date;
    totalMinor: number;
    paidMinor: number;
    outstandingMinor: number;
    daysOverdue: number;
    bucket: string;
  }> = [];

  const classify = (dueDate: Date, outstanding: number) => {
    const diffDays = Math.floor((asOfDate.getTime() - new Date(dueDate).getTime()) / 86400000);
    let bucket = 'Current';
    if (diffDays <= 0) {
      buckets.current += outstanding;
    } else if (diffDays <= 30) {
      buckets.days1to30 += outstanding;
      bucket = '1-30 Days';
    } else if (diffDays <= 60) {
      buckets.days31to60 += outstanding;
      bucket = '31-60 Days';
    } else if (diffDays <= 90) {
      buckets.days61to90 += outstanding;
      bucket = '61-90 Days';
    } else {
      buckets.days90plus += outstanding;
      bucket = '90+ Days';
    }
    buckets.totalOutstandingMinor += outstanding;
    return { daysOverdue: Math.max(0, diffDays), bucket };
  };

  if (type === 'AR') {
    const invoices = await SalesInvoice.find({
      companyId: book.companyId,
      status: { $in: ['POSTED', 'PARTIALLY_PAID'] },
    }).lean();
    for (const inv of invoices) {
      const outstanding = inv.totalMinor - inv.paidMinor;
      if (outstanding <= 0) continue;
      const { daysOverdue, bucket } = classify(inv.dueDate, outstanding);
      rows.push({
        documentId: String(inv._id),
        documentNumber: inv.invoiceNumber,
        partyName: inv.customerName,
        documentDate: inv.invoiceDate,
        dueDate: inv.dueDate,
        totalMinor: inv.totalMinor,
        paidMinor: inv.paidMinor,
        outstandingMinor: outstanding,
        daysOverdue,
        bucket,
      });
    }
  } else {
    const bills = await PurchaseBill.find({
      companyId: book.companyId,
      status: { $in: ['POSTED', 'PARTIALLY_PAID'] },
    }).lean();
    for (const bill of bills) {
      const outstanding = bill.totalMinor - bill.paidMinor;
      if (outstanding <= 0) continue;
      const { daysOverdue, bucket } = classify(bill.dueDate, outstanding);
      rows.push({
        documentId: String(bill._id),
        documentNumber: bill.billNumber,
        partyName: bill.supplierName,
        documentDate: bill.billDate,
        dueDate: bill.dueDate,
        totalMinor: bill.totalMinor,
        paidMinor: bill.paidMinor,
        outstandingMinor: outstanding,
        daysOverdue,
        bucket,
      });
    }
  }

  return {
    type,
    baseCurrency: book.baseCurrency,
    currencyPrecision: book.currencyPrecision,
    asOfDate,
    buckets,
    rows,
  };
}

export async function getDayBookAndCashBook(
  filter: ReportFilter,
  mode: 'DAY_BOOK' | 'CASH_BOOK' | 'BANK_BOOK' | 'JOURNAL_REGISTER'
) {
  const book = await getBookOrThrow(filter.companyId);
  const bookId = book._id as Types.ObjectId;
  const match = buildPostedMatch(bookId, {
    fromDate: filter.fromDate,
    toDate: filter.toDate,
    branchId: filter.branchId,
  });

  if (mode === 'JOURNAL_REGISTER') {
    delete match.status;
  }

  if (mode === 'CASH_BOOK' || mode === 'BANK_BOOK') {
    const targetType = mode === 'CASH_BOOK' ? 'Cash' : 'Bank';
    const matchingAccounts = await Account.find({ bookId, accountType: targetType }).select('_id').lean();
    match['lines.accountId'] = { $in: matchingAccounts.map((a) => a._id) };
  }

  const entries = await JournalEntry.find(match)
    .sort({ journalDate: 1, journalNumber: 1 })
    .lean();

  return {
    mode,
    baseCurrency: book.baseCurrency,
    currencyPrecision: book.currencyPrecision,
    entries,
  };
}

