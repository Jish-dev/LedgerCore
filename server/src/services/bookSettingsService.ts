import { Types } from 'mongoose';
import { AuthUserContext } from '../middleware/auth';
import { Account } from '../models/Account';
import { AccountingAuditLog } from '../models/AccountingAuditLog';
import { AccountingBook } from '../models/AccountingBook';
import { Company } from '../models/Company';
import { Currency } from '../models/Currency';
import { JournalEntry } from '../models/JournalEntry';
import { BankStatement, BankStatementLine } from '../models/BankStatement';
import { CutoverSession } from '../models/CutoverSession';
import {
  Customer,
  CustomerReceipt,
  ExpenseVoucher,
  FixedAsset,
  InventoryItem,
  PurchaseBill,
  SalesInvoice,
  SupplierPayment,
} from '../models/ErpEntities';
import { BadRequestError, ForbiddenError, NotFoundError } from '../utils/errors';
import { recordAuditLog } from './auditService';

const convertedMinor = (value: number | undefined, rate: number) =>
  Number.isFinite(value) ? Math.round((value || 0) * rate) : 0;

export async function getBookSettings(companyId: string) {
  const book = await AccountingBook.findOne({ companyId, status: 'ACTIVE' }).lean();
  if (!book) throw new NotFoundError('No accounting book initialized');

  const hasPostedJournals = Boolean(
    await JournalEntry.exists({ bookId: book._id, status: { $in: ['POSTED', 'REVERSED'] } })
  );

  const auditLogs = await AccountingAuditLog.find({
    bookId: book._id,
    entityType: 'AccountingBook',
  })
    .sort({ timestamp: -1 })
    .limit(25)
    .lean();

  return {
    book,
    criticalSettingsLocked: hasPostedJournals,
    auditLogs,
  };
}

export async function updateBookSettings(
  actor: AuthUserContext,
  input: {
    bookName?: string;
    baseCurrency?: string;
    currencyPrecision?: number;
    baseCurrencyExchangeRate?: number;
    financialYearStartMonth?: number;
    accountingMethod?: 'ACCRUAL' | 'CASH';
    dateFormat?: string;
    roundingMode?: 'HALF_UP' | 'HALF_EVEN';
    defaultMappings?: Record<string, string>;
    postingSettings?: {
      autoPostSystemJournals?: boolean;
      requireManualJournalApproval?: boolean;
      allowBackdatedPosting?: boolean;
      restrictClosedPeriodPosting?: boolean;
      journalNumberPrefix?: string;
      journalNumberPadding?: number;
      approvalRoles?: string[];
      reversalRoles?: string[];
    };
  }
) {
  const book = await AccountingBook.findOne({ companyId: actor.companyId, status: 'ACTIVE' });
  if (!book) throw new NotFoundError('No accounting book initialized');

  const hasPostedJournals = Boolean(
    await JournalEntry.exists({ bookId: book._id, status: { $in: ['POSTED', 'REVERSED'] } })
  );

  if (hasPostedJournals) {
    if (input.accountingMethod && input.accountingMethod !== book.accountingMethod) {
      throw new ForbiddenError('Accounting method is locked after transactions have been posted');
    }
  }

  const before = {
    bookName: book.bookName,
    baseCurrency: book.baseCurrency,
    baseCurrencyExchangeRate: book.baseCurrencyExchangeRate,
    accountingMethod: book.accountingMethod,
    defaultMappings: book.defaultMappings,
    postingSettings: book.postingSettings,
  };

  if (input.bookName) book.bookName = input.bookName.trim();
  if (input.baseCurrency) {
    const code = input.baseCurrency.toUpperCase();
    const currency = await Currency.findOne({ code, isActive: true }).lean();
    if (!currency) throw new BadRequestError(`Unsupported currency code "${code}"`);
    const previousCurrency = book.baseCurrency;
    const exchangeRate =
      previousCurrency === 'INR' && code === 'SAR'
        ? (input.baseCurrencyExchangeRate || 0.0435)
        : input.baseCurrencyExchangeRate;

    if (previousCurrency !== code && exchangeRate) {
      if (exchangeRate <= 0) throw new BadRequestError('Exchange rate must be greater than zero');

      const convert = (value: number | undefined) => convertedMinor(value, exchangeRate);

      const journals = await JournalEntry.find({ bookId: book._id }).lean();
      for (const journal of journals) {
        const lines = (journal.lines || []).map((line: any) => ({
          ...line,
          debitMinor: convert(line.debitMinor),
          creditMinor: convert(line.creditMinor),
        }));
        await JournalEntry.updateOne(
          { _id: journal._id },
          {
            $set: {
              lines,
              totalDebitMinor: convert(journal.totalDebitMinor),
              totalCreditMinor: convert(journal.totalCreditMinor),
            },
          }
        );
      }

      const cutovers = await CutoverSession.find({ bookId: book._id }).lean();
      for (const cutover of cutovers) {
        const rows = (cutover.rows || []).map((row: any) => ({
          ...row,
          debitMinor: convert(row.debitMinor),
          creditMinor: convert(row.creditMinor),
        }));
        await CutoverSession.updateOne(
          { _id: cutover._id },
          {
            $set: {
              rows,
              totalDebitMinor: convert(cutover.totalDebitMinor),
              totalCreditMinor: convert(cutover.totalCreditMinor),
            },
          }
        );
      }

      const sales = await SalesInvoice.find({ companyId: book.companyId }).lean();
      for (const invoice of sales) {
        await SalesInvoice.updateOne(
          { _id: invoice._id },
          {
            $set: {
              subtotalMinor: convert(invoice.subtotalMinor),
              taxMinor: convert(invoice.taxMinor),
              totalMinor: convert(invoice.totalMinor),
              paidMinor: convert(invoice.paidMinor),
              lines: (invoice.lines || []).map((line: any) => ({
                ...line,
                unitPriceMinor: convert(line.unitPriceMinor),
                unitCostMinor: convert(line.unitCostMinor),
                lineNetMinor: convert(line.lineNetMinor),
                lineTaxMinor: convert(line.lineTaxMinor),
              })),
            },
          }
        );
      }

      const receipts = await CustomerReceipt.find({ companyId: book.companyId }).lean();
      for (const receipt of receipts) {
        await CustomerReceipt.updateOne({ _id: receipt._id }, { $set: { amountMinor: convert(receipt.amountMinor) } });
      }

      const purchases = await PurchaseBill.find({ companyId: book.companyId }).lean();
      for (const bill of purchases) {
        await PurchaseBill.updateOne(
          { _id: bill._id },
          {
            $set: {
              subtotalMinor: convert(bill.subtotalMinor),
              taxMinor: convert(bill.taxMinor),
              totalMinor: convert(bill.totalMinor),
              paidMinor: convert(bill.paidMinor),
              lines: (bill.lines || []).map((line: any) => ({
                ...line,
                unitPriceMinor: convert(line.unitPriceMinor),
                unitCostMinor: convert(line.unitCostMinor),
                lineNetMinor: convert(line.lineNetMinor),
                lineTaxMinor: convert(line.lineTaxMinor),
              })),
            },
          }
        );
      }

      const payments = await SupplierPayment.find({ companyId: book.companyId }).lean();
      for (const payment of payments) {
        await SupplierPayment.updateOne({ _id: payment._id }, { $set: { amountMinor: convert(payment.amountMinor) } });
      }

      const expenses = await ExpenseVoucher.find({ companyId: book.companyId }).lean();
      for (const expense of expenses) {
        await ExpenseVoucher.updateOne({ _id: expense._id }, { $set: { amountMinor: convert(expense.amountMinor) } });
      }

      const assets = await FixedAsset.find({ companyId: book.companyId }).lean();
      for (const asset of assets) {
        await FixedAsset.updateOne(
          { _id: asset._id },
          {
            $set: {
              costMinor: convert(asset.costMinor),
              salvageValueMinor: convert(asset.salvageValueMinor),
              accumulatedDepreciationMinor: convert(asset.accumulatedDepreciationMinor),
            },
          }
        );
      }

      await InventoryItem.updateMany(
        { companyId: book.companyId },
        [
          {
            $set: {
              unitCostMinor: { $round: [{ $multiply: ['$unitCostMinor', exchangeRate] }, 0] },
              unitPriceMinor: { $round: [{ $multiply: ['$unitPriceMinor', exchangeRate] }, 0] },
            },
          },
        ]
      );

      await Customer.updateMany(
        { companyId: book.companyId },
        [
          { $set: { creditLimitMinor: { $round: [{ $multiply: ['$creditLimitMinor', exchangeRate] }, 0] } } }
        ]
      );

      const statements = await BankStatement.find({ companyId: book.companyId }).lean();
      for (const statement of statements) {
        await BankStatement.updateOne(
          { _id: statement._id },
          {
            $set: {
              openingBalanceMinor: convert(statement.openingBalanceMinor),
              closingBalanceMinor: convert(statement.closingBalanceMinor),
              bookBalanceAtEndMinor: convert(statement.bookBalanceAtEndMinor),
            },
          }
        );
      }

      const bankLines = await BankStatementLine.find({ companyId: book.companyId }).lean();
      for (const line of bankLines) {
        await BankStatementLine.updateOne(
          { _id: line._id },
          {
            $set: {
              amountMinor: convert(line.amountMinor),
              matchedTotalMinor: convert(line.matchedTotalMinor),
              matchedRefs: (line.matchedRefs || []).map((ref: any) => ({
                ...ref,
                matchedAmountMinor: convert(ref.matchedAmountMinor),
              })),
            },
          }
        );
      }

      book.previousBaseCurrency = previousCurrency;
      book.baseCurrencyExchangeRate = exchangeRate;
    }

    book.baseCurrency = code;
    book.currencyPrecision = currency.precision;
    await Company.updateOne({ _id: book.companyId }, { $set: { baseCurrency: code } });
    await Account.updateMany(
      { companyId: book.companyId, bookId: book._id },
      { $set: { currencyCode: code } }
    );
  }
  if (typeof input.currencyPrecision === 'number') {
    book.currencyPrecision = input.currencyPrecision;
  }
  if (typeof input.financialYearStartMonth === 'number') {
    book.financialYearStartMonth = input.financialYearStartMonth;
  }
  if (input.accountingMethod && !hasPostedJournals) {
    book.accountingMethod = input.accountingMethod;
  }
  if (input.dateFormat) book.dateFormat = input.dateFormat;
  if (input.roundingMode) book.roundingMode = input.roundingMode;

  if (input.defaultMappings) {
    const accountIds = Object.values(input.defaultMappings).filter(Boolean);
    const validAccounts = await Account.find({
      _id: { $in: accountIds },
      bookId: book._id,
      isPosting: true,
      isActive: true,
    }).lean();
    const validSet = new Set(validAccounts.map((a) => String(a._id)));
    for (const [k, v] of Object.entries(input.defaultMappings)) {
      if (!v) continue;
      if (!validSet.has(String(v))) {
        throw new BadRequestError(`Default mapping "${k}" references an invalid/inactive/non-posting account`);
      }
      (book.defaultMappings as Record<string, unknown>)[k] = new Types.ObjectId(v);
    }
  }

  if (input.postingSettings) {
    Object.assign(book.postingSettings, input.postingSettings);
  }

  book.updatedBy = new Types.ObjectId(actor.id);
  await book.save();

  await recordAuditLog({
    companyId: book.companyId,
    bookId: book._id as Types.ObjectId,
    entityType: 'AccountingBook',
    entityId: String(book._id),
    action: 'BOOK_SETTINGS_UPDATED',
    actor,
    before,
    after: {
      bookName: book.bookName,
      baseCurrency: book.baseCurrency,
      baseCurrencyExchangeRate: book.baseCurrencyExchangeRate,
      accountingMethod: book.accountingMethod,
      defaultMappings: book.defaultMappings,
      postingSettings: book.postingSettings,
    },
  });

  return book;
}

