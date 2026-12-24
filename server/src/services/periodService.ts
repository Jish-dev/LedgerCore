import { Types } from 'mongoose';
import { runInTransaction } from '../config/db';
import { AuthUserContext } from '../middleware/auth';
import { Account } from '../models/Account';
import { AccountingBook } from '../models/AccountingBook';
import { AccountingPeriod } from '../models/AccountingPeriod';
import { BankStatement } from '../models/BankStatement';
import { Branch } from '../models/Branch';
import { PurchaseBill, SalesInvoice } from '../models/ErpEntities';
import { FinancialYear } from '../models/FinancialYear';
import { JournalEntry } from '../models/JournalEntry';
import { POSTED_LEDGER_STATUSES } from '../types/accounting';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/errors';
import { createJournalInSession } from './accountingEngine';
import { recordAuditLog } from './auditService';
import { getBookOrThrow } from './coaService';
import { buildMonthlyPeriodRanges as buildRanges } from './bookInitService';

export async function listFinancialYearsAndPeriods(companyId: string) {
  const book = await getBookOrThrow(companyId);
  const financialYears = await FinancialYear.find({ bookId: book._id }).sort({ startDate: -1 }).lean();
  const periods = await AccountingPeriod.find({ bookId: book._id })
    .sort({ startDate: 1 })
    .lean();
  return { financialYears, periods };
}

export async function createFinancialYearWithPeriods(
  actor: AuthUserContext,
  input: { startYear: number; startMonth?: number }
) {
  return runInTransaction(async (session) => {
    const book = await AccountingBook.findOne({ companyId: actor.companyId, status: 'ACTIVE' }).session(
      session
    );
    if (!book) throw new NotFoundError('Accounting book not found');

    const startMonth = input.startMonth ?? book.financialYearStartMonth;
    const ranges = buildRanges(input.startYear, startMonth);
    const fyStartDate = ranges[0].startDate;
    const fyEndDate = ranges[ranges.length - 1].endDate;

    const overlap = await AccountingPeriod.findOne({
      bookId: book._id,
      startDate: { $lte: fyEndDate },
      endDate: { $gte: fyStartDate },
    }).session(session);
    if (overlap) {
      throw new ConflictError(`Overlaps with existing accounting period "${overlap.name}"`);
    }

    const endYear = fyEndDate.getUTCFullYear();
    const name =
      fyStartDate.getUTCFullYear() === endYear
        ? `FY ${fyStartDate.getUTCFullYear()}`
        : `FY ${fyStartDate.getUTCFullYear()}-${String(endYear).slice(-2)}`;
    const code =
      fyStartDate.getUTCFullYear() === endYear
        ? `FY${fyStartDate.getUTCFullYear()}`
        : `FY${fyStartDate.getUTCFullYear()}_${String(endYear).slice(-2)}`;

    const [fy] = await FinancialYear.create(
      [
        {
          companyId: book.companyId,
          bookId: book._id,
          name,
          code,
          startDate: fyStartDate,
          endDate: fyEndDate,
          status: 'OPEN',
          createdBy: actor.id,
        },
      ],
      session ? { session } : undefined
    );

    const periodDocs = ranges.map((r) => ({
      companyId: book.companyId,
      bookId: book._id,
      financialYearId: fy._id,
      periodNumber: r.periodNumber,
      name: r.name,
      startDate: r.startDate,
      endDate: r.endDate,
      status: 'UPCOMING' as const,
      history: [
        {
          action: 'CREATED' as const,
          actorId: new Types.ObjectId(actor.id),
          actorName: actor.name,
          reason: `Generated with ${name}`,
          timestamp: new Date(),
        },
      ],
    }));

    const periods = await AccountingPeriod.insertMany(periodDocs, session ? { session } : {});
    return { financialYear: fy, periods };
  });
}

export interface PeriodClosingChecklist {
  periodId: string;
  periodName: string;
  canClose: boolean;
  blockingErrors: Array<{ code: string; message: string; count: number }>;
  warnings: Array<{ code: string; message: string; count: number }>;
}

export async function runPeriodClosingChecks(
  companyId: string,
  periodId: string
): Promise<PeriodClosingChecklist> {
  const book = await getBookOrThrow(companyId);
  const period = await AccountingPeriod.findOne({ _id: periodId, bookId: book._id }).lean();
  if (!period) throw new NotFoundError('Accounting period not found');

  const blockingErrors: PeriodClosingChecklist['blockingErrors'] = [];
  const warnings: PeriodClosingChecklist['warnings'] = [];

  // 1. Draft / Approved (unposted) journals in period
  const unpostedCount = await JournalEntry.countDocuments({
    bookId: book._id,
    periodId: period._id,
    status: { $in: ['DRAFT', 'APPROVED'] },
  });
  if (unpostedCount > 0) {
    blockingErrors.push({
      code: 'UNPOSTED_JOURNALS',
      message: `${unpostedCount} draft/approved journal(s) must be posted or deleted before closing`,
      count: unpostedCount,
    });
  }

  // 2. Pending approval journals
  const pendingApprovalCount = await JournalEntry.countDocuments({
    bookId: book._id,
    periodId: period._id,
    status: 'PENDING_APPROVAL',
  });
  if (pendingApprovalCount > 0) {
    blockingErrors.push({
      code: 'PENDING_APPROVALS',
      message: `${pendingApprovalCount} journal(s) are pending approval in this period`,
      count: pendingApprovalCount,
    });
  }

  // 3. Unbalanced posted entries integrity check
  const unbalancedCount = await JournalEntry.countDocuments({
    bookId: book._id,
    periodId: period._id,
    status: { $in: POSTED_LEDGER_STATUSES },
    $expr: { $ne: ['$totalDebitMinor', '$totalCreditMinor'] },
  });
  if (unbalancedCount > 0) {
    blockingErrors.push({
      code: 'UNBALANCED_ENTRIES',
      message: `${unbalancedCount} unbalanced posted entry/entries detected`,
      count: unbalancedCount,
    });
  }

  // 4. Failed ERP accounting integrations in period date range
  const failedInvoices = await SalesInvoice.countDocuments({
    companyId: book.companyId,
    invoiceDate: { $gte: period.startDate, $lte: period.endDate },
    accountingStatus: 'FAILED',
  });
  const failedBills = await PurchaseBill.countDocuments({
    companyId: book.companyId,
    billDate: { $gte: period.startDate, $lte: period.endDate },
    accountingStatus: 'FAILED',
  });
  if (failedInvoices + failedBills > 0) {
    blockingErrors.push({
      code: 'FAILED_ERP_INTEGRATIONS',
      message: `${failedInvoices + failedBills} ERP transaction(s) failed accounting posting`,
      count: failedInvoices + failedBills,
    });
  }

  // 5. Warnings: unreconciled bank statements in period
  const unreconciledStatements = await BankStatement.countDocuments({
    bookId: book._id,
    endDate: { $gte: period.startDate, $lte: period.endDate },
    status: { $in: ['IMPORTED', 'IN_PROGRESS'] },
  });
  if (unreconciledStatements > 0) {
    warnings.push({
      code: 'UNRECONCILED_STATEMENTS',
      message: `${unreconciledStatements} imported bank statement(s) are not yet finalized`,
      count: unreconciledStatements,
    });
  }

  return {
    periodId: String(period._id),
    periodName: period.name,
    canClose: blockingErrors.length === 0,
    blockingErrors,
    warnings,
  };
}

export async function openPeriod(actor: AuthUserContext, periodId: string) {
  const book = await getBookOrThrow(actor.companyId);
  const period = await AccountingPeriod.findOne({ _id: periodId, bookId: book._id });
  if (!period) throw new NotFoundError('Accounting period not found');

  if (period.status !== 'UPCOMING') {
    throw new BadRequestError(`Only UPCOMING periods can be opened (current: ${period.status})`);
  }

  period.status = 'OPEN';
  period.history.push({
    action: 'OPENED',
    actorId: new Types.ObjectId(actor.id),
    actorName: actor.name,
    timestamp: new Date(),
  });
  await period.save();

  await recordAuditLog({
    companyId: book.companyId,
    bookId: book._id as Types.ObjectId,
    entityType: 'AccountingPeriod',
    entityId: String(period._id),
    action: 'PERIOD_OPENED',
    actor,
    after: { name: period.name, status: period.status },
  });

  return period;
}

export async function closePeriod(actor: AuthUserContext, periodId: string) {
  const book = await getBookOrThrow(actor.companyId);
  const period = await AccountingPeriod.findOne({ _id: periodId, bookId: book._id });
  if (!period) throw new NotFoundError('Accounting period not found');

  if (period.status !== 'OPEN') {
    throw new BadRequestError(`Only OPEN periods can be closed (current: ${period.status})`);
  }

  const checklist = await runPeriodClosingChecks(actor.companyId, periodId);
  if (!checklist.canClose) {
    throw new BadRequestError('Period closing checks failed', checklist);
  }

  const now = new Date();
  period.status = 'CLOSED';
  period.closedBy = new Types.ObjectId(actor.id);
  period.closedAt = now;
  period.history.push({
    action: 'CLOSED',
    actorId: new Types.ObjectId(actor.id),
    actorName: actor.name,
    timestamp: now,
  });
  await period.save();

  await recordAuditLog({
    companyId: book.companyId,
    bookId: book._id as Types.ObjectId,
    entityType: 'AccountingPeriod',
    entityId: String(period._id),
    action: 'PERIOD_CLOSED',
    actor,
    after: { name: period.name, status: period.status },
  });

  return { period, checklist };
}

export async function lockPeriod(actor: AuthUserContext, periodId: string) {
  const book = await getBookOrThrow(actor.companyId);
  const period = await AccountingPeriod.findOne({ _id: periodId, bookId: book._id });
  if (!period) throw new NotFoundError('Accounting period not found');

  if (period.status !== 'CLOSED') {
    throw new BadRequestError('Period must be CLOSED before it can be LOCKED');
  }

  const now = new Date();
  period.status = 'LOCKED';
  period.lockedBy = new Types.ObjectId(actor.id);
  period.lockedAt = now;
  period.history.push({
    action: 'LOCKED',
    actorId: new Types.ObjectId(actor.id),
    actorName: actor.name,
    timestamp: now,
  });
  await period.save();

  await recordAuditLog({
    companyId: book.companyId,
    bookId: book._id as Types.ObjectId,
    entityType: 'AccountingPeriod',
    entityId: String(period._id),
    action: 'PERIOD_LOCKED',
    actor,
    after: { name: period.name, status: period.status },
  });

  return period;
}

export async function reopenPeriod(actor: AuthUserContext, periodId: string, reason: string) {
  const book = await getBookOrThrow(actor.companyId);
  const period = await AccountingPeriod.findOne({ _id: periodId, bookId: book._id });
  if (!period) throw new NotFoundError('Accounting period not found');

  if (period.status === 'LOCKED') {
    throw new BadRequestError('LOCKED periods cannot be reopened');
  }
  if (period.status !== 'CLOSED') {
    throw new BadRequestError('Only CLOSED periods can be reopened');
  }
  if (!reason?.trim()) {
    throw new BadRequestError('Reopening reason is required');
  }

  const fy = await FinancialYear.findById(period.financialYearId);
  if (fy && fy.status === 'CLOSED') {
    throw new BadRequestError('Cannot reopen a period belonging to a closed financial year');
  }

  const now = new Date();
  period.status = 'OPEN';
  period.reopenedBy = new Types.ObjectId(actor.id);
  period.reopenedAt = now;
  period.reopenReason = reason.trim();
  period.history.push({
    action: 'REOPENED',
    actorId: new Types.ObjectId(actor.id),
    actorName: actor.name,
    reason: reason.trim(),
    timestamp: now,
  });
  await period.save();

  await recordAuditLog({
    companyId: book.companyId,
    bookId: book._id as Types.ObjectId,
    entityType: 'AccountingPeriod',
    entityId: String(period._id),
    action: 'PERIOD_REOPENED',
    actor,
    after: { name: period.name, status: period.status, reason: reason.trim() },
  });

  return period;
}

export async function closeFinancialYear(actor: AuthUserContext, financialYearId: string) {
  return runInTransaction(async (session) => {
    const book = await AccountingBook.findOne({ companyId: actor.companyId, status: 'ACTIVE' }).session(
      session
    );
    if (!book) throw new NotFoundError('Accounting book not found');

    const fy = await FinancialYear.findOne({ _id: financialYearId, bookId: book._id }).session(session);
    if (!fy) throw new NotFoundError('Financial year not found');
    if (fy.status === 'CLOSED') throw new ConflictError('Financial year is already closed');

    const periods = await AccountingPeriod.find({ financialYearId: fy._id })
      .sort({ periodNumber: 1 })
      .session(session);

    const lastPeriod = periods[periods.length - 1];
    if (!lastPeriod) throw new BadRequestError('Financial year has no periods');

    // Ensure all prior periods are closed/locked, and last period is open or closed
    const nonClosedOther = periods.slice(0, -1).filter((p) => p.status !== 'CLOSED' && p.status !== 'LOCKED');
    if (nonClosedOther.length > 0) {
      throw new BadRequestError(
        `All prior periods in ${fy.name} must be closed before year-end close (${nonClosedOther
          .map((p) => p.name)
          .join(', ')})`
      );
    }

    const retainedEarningsId = book.defaultMappings?.retainedEarningsAccountId;
    if (!retainedEarningsId) {
      throw new BadRequestError('Retained Earnings default account mapping is missing');
    }

    const branch = await Branch.findOne({ companyId: book.companyId, isActive: true })
      .sort({ isHeadOffice: -1 })
      .session(session);
    if (!branch) throw new BadRequestError('No active branch found for year-end closing entry');

    // Aggregate all nominal (REVENUE and EXPENSE) account balances within this FY
    const nominalAccounts = await Account.find({
      bookId: book._id,
      classification: { $in: ['REVENUE', 'EXPENSE'] },
      isPosting: true,
    }).session(session);
    const nominalMap = new Map(nominalAccounts.map((a) => [String(a._id), a]));

    const agg = await JournalEntry.aggregate([
      {
        $match: {
          bookId: book._id,
          status: { $in: POSTED_LEDGER_STATUSES },
          journalDate: { $gte: fy.startDate, $lte: fy.endDate },
        },
      },
      { $unwind: '$lines' },
      {
        $group: {
          _id: '$lines.accountId',
          debitMinor: { $sum: '$lines.debitMinor' },
          creditMinor: { $sum: '$lines.creditMinor' },
        },
      },
    ]).session(session);

    const closingLines: Array<{
      accountId: string;
      narration: string;
      debitMinor: number;
      creditMinor: number;
    }> = [];

    let netIncomeMinor = 0; // positive = profit (credit to retained earnings), negative = loss (debit)

    for (const row of agg) {
      const acc = nominalMap.get(String(row._id));
      if (!acc) continue;
      const net = (row.creditMinor || 0) - (row.debitMinor || 0);
      if (net === 0) continue;

      if (net > 0) {
        // Credit balance (e.g. Revenue) -> Debit to close to zero
        closingLines.push({
          accountId: String(acc._id),
          narration: `Year-end close ${fy.name}: ${acc.name}`,
          debitMinor: net,
          creditMinor: 0,
        });
        netIncomeMinor += net;
      } else {
        // Debit balance (e.g. Expense / Contra Revenue) -> Credit to close to zero
        const abs = Math.abs(net);
        closingLines.push({
          accountId: String(acc._id),
          narration: `Year-end close ${fy.name}: ${acc.name}`,
          debitMinor: 0,
          creditMinor: abs,
        });
        netIncomeMinor -= abs;
      }
    }

    let closingJournalId: Types.ObjectId | undefined;
    if (closingLines.length > 0 && netIncomeMinor !== 0) {
      if (netIncomeMinor > 0) {
        closingLines.push({
          accountId: String(retainedEarningsId),
          narration: `Net profit transfer to Retained Earnings (${fy.name})`,
          debitMinor: 0,
          creditMinor: netIncomeMinor,
        });
      } else {
        closingLines.push({
          accountId: String(retainedEarningsId),
          narration: `Net loss transfer to Retained Earnings (${fy.name})`,
          debitMinor: Math.abs(netIncomeMinor),
          creditMinor: 0,
        });
      }

      // Ensure last period is temporarily open if closed, or allow override on last day
      const closingJournal = await createJournalInSession(
        actor,
        {
          branchId: String(branch._id),
          journalDate: fy.endDate,
          periodId: String(lastPeriod._id),
          sourceModule: 'YEAR_END_CLOSE',
          sourceTransactionId: String(fy._id),
          idempotencyKey: `YEAR_END_CLOSE:${String(fy._id)}`,
          referenceNumber: `YEC-${fy.code}`,
          description: `Year-end closing entry for ${fy.name}`,
          lines: closingLines,
          action: 'POST',
          allowClosedPeriodOverride: true,
        },
        session
      );
      closingJournalId = closingJournal._id as Types.ObjectId;
    }

    // Close & lock remaining open periods in FY
    const now = new Date();
    for (const p of periods) {
      if (p.status === 'OPEN' || p.status === 'UPCOMING') {
        p.status = 'CLOSED';
        p.closedBy = new Types.ObjectId(actor.id);
        p.closedAt = now;
        p.history.push({
          action: 'CLOSED',
          actorId: new Types.ObjectId(actor.id),
          actorName: actor.name,
          reason: `Closed via year-end close (${fy.name})`,
          timestamp: now,
        });
        await p.save({ session: session || undefined });
      }
    }

    fy.status = 'CLOSED';
    fy.closedBy = new Types.ObjectId(actor.id);
    fy.closedAt = now;
    fy.closingJournalId = closingJournalId;
    await fy.save({ session: session || undefined });

    await recordAuditLog({
      companyId: book.companyId,
      bookId: book._id as Types.ObjectId,
      entityType: 'FinancialYear',
      entityId: String(fy._id),
      action: 'FINANCIAL_YEAR_CLOSED',
      actor,
      after: { name: fy.name, netIncomeMinor, closingJournalId: closingJournalId ? String(closingJournalId) : null },
      session,
    });

    return { financialYear: fy, netIncomeMinor, closingJournalId };
  });
}
