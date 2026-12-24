import { ClientSession, Types } from 'mongoose';
import { runInTransaction } from '../config/db';
import { AuthUserContext } from '../middleware/auth';
import { Account } from '../models/Account';
import { AccountingBook, IAccountingBook, IDefaultMappings } from '../models/AccountingBook';
import { AccountingPeriod } from '../models/AccountingPeriod';
import { Company } from '../models/Company';
import { Currency } from '../models/Currency';
import { FinancialYear } from '../models/FinancialYear';
import { ConflictError, NotFoundError, BadRequestError } from '../utils/errors';
import { recordAuditLog } from './auditService';
import { DEFAULT_COA_NODES } from './defaultCoaTemplate';

export interface InitializeBookInput {
  bookName: string;
  baseCurrency?: string;
  financialYearStartMonth?: number;
  fyStartYear?: number;
  accountingMethod?: 'ACCRUAL' | 'CASH';
  dateFormat?: string;
  journalNumberPrefix?: string;
  autoPostSystemJournals?: boolean;
  requireManualJournalApproval?: boolean;
  failIfExists?: boolean;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function buildMonthlyPeriodRanges(fyStartYear: number, startMonth: number) {
  const periods: Array<{
    periodNumber: number;
    name: string;
    startDate: Date;
    endDate: Date;
  }> = [];

  for (let i = 0; i < 12; i++) {
    const absoluteMonth = startMonth - 1 + i;
    const year = fyStartYear + Math.floor(absoluteMonth / 12);
    const monthIndex = absoluteMonth % 12; // 0..11
    const startDate = new Date(Date.UTC(year, monthIndex, 1, 0, 0, 0, 0));
    const endDate = new Date(Date.UTC(year, monthIndex + 1, 0, 23, 59, 59, 999));
    periods.push({
      periodNumber: i + 1,
      name: `${MONTH_NAMES[monthIndex]} ${year}`,
      startDate,
      endDate,
    });
  }
  return periods;
}

export async function initializeAccountingBook(
  actor: AuthUserContext,
  input: InitializeBookInput
): Promise<{ book: IAccountingBook; created: boolean; accountCount: number; periodCount: number }> {
  const failIfExists = input.failIfExists ?? true;

  return runInTransaction(async (session: ClientSession | null) => {
    const company = await Company.findById(actor.companyId).session(session);
    if (!company || !company.isActive) {
      throw new NotFoundError('Active company not found for book initialization');
    }

    const existingBook = await AccountingBook.findOne({ companyId: company._id }).session(session);
    if (existingBook) {
      if (failIfExists) {
        throw new ConflictError('An accounting book already exists for this company');
      }
      const accountCount = await Account.countDocuments({ bookId: existingBook._id }).session(session);
      const periodCount = await AccountingPeriod.countDocuments({ bookId: existingBook._id }).session(
        session
      );
      return { book: existingBook, created: false, accountCount, periodCount };
    }

    const currencyCode = (input.baseCurrency || company.baseCurrency || 'INR').toUpperCase();
    const currency = await Currency.findOne({ code: currencyCode, isActive: true }).session(session);
    if (!currency) {
      throw new BadRequestError(`Currency "${currencyCode}" is not configured or inactive`);
    }

    const startMonth = input.financialYearStartMonth ?? company.fiscalYearStartMonth ?? 1;
    const now = new Date();
    const defaultFyStartYear =
      input.fyStartYear ??
      (now.getUTCMonth() + 1 >= startMonth ? now.getUTCFullYear() : now.getUTCFullYear() - 1);

    const periodRanges = buildMonthlyPeriodRanges(defaultFyStartYear, startMonth);
    const fyStartDate = periodRanges[0].startDate;
    const fyEndDate = periodRanges[periodRanges.length - 1].endDate;
    const endYear = fyEndDate.getUTCFullYear();
    const fyLabel =
      fyStartDate.getUTCFullYear() === endYear
        ? `FY ${fyStartDate.getUTCFullYear()}`
        : `FY ${fyStartDate.getUTCFullYear()}-${String(endYear).slice(-2)}`;
    const fyCode =
      fyStartDate.getUTCFullYear() === endYear
        ? `FY${fyStartDate.getUTCFullYear()}`
        : `FY${fyStartDate.getUTCFullYear()}_${String(endYear).slice(-2)}`;

    const bookId = new Types.ObjectId();

    // 1. Create default Chart of Accounts hierarchy
    const codeToAccount = new Map<string, { _id: Types.ObjectId; level: number }>();
    const defaultMappings: IDefaultMappings = {};

    for (const node of DEFAULT_COA_NODES) {
      const parentInfo = node.parentCode ? codeToAccount.get(node.parentCode) : undefined;
      const level = parentInfo ? parentInfo.level + 1 : 0;
      const [createdAccount] = await Account.create(
        [
          {
            companyId: company._id,
            bookId,
            code: node.code,
            name: node.name,
            classification: node.classification,
            accountType: node.accountType,
            parentId: parentInfo ? parentInfo._id : null,
            normalBalance: node.normalBalance,
            description: node.description,
            currencyCode,
            isActive: true,
            isPosting: node.isPosting,
            isSystem: node.isSystem,
            isContra: Boolean(node.isContra),
            systemKey: node.systemKey,
            level,
            cashFlowCategory: node.cashFlowCategory,
            createdBy: actor.id,
            updatedBy: actor.id,
          },
        ],
        session ? { session } : undefined
      );

      codeToAccount.set(node.code, { _id: createdAccount._id as Types.ObjectId, level });
      if (node.systemKey) {
        defaultMappings[node.systemKey] = createdAccount._id as Types.ObjectId;
      }
    }

    // 2. Create Accounting Book
    const [book] = await AccountingBook.create(
      [
        {
          _id: bookId,
          companyId: company._id,
          bookName: input.bookName.trim(),
          baseCurrency: currency.code,
          currencyPrecision: currency.precision,
          financialYearStartMonth: startMonth,
          initialFinancialYearLabel: fyLabel,
          fyStartDate,
          fyEndDate,
          accountingMethod: input.accountingMethod || 'ACCRUAL',
          dateFormat: input.dateFormat || 'YYYY-MM-DD',
          roundingMode: 'HALF_UP',
          defaultMappings,
          postingSettings: {
            autoPostSystemJournals: input.autoPostSystemJournals ?? true,
            requireManualJournalApproval: input.requireManualJournalApproval ?? true,
            allowBackdatedPosting: true,
            restrictClosedPeriodPosting: true,
            journalNumberPrefix: (input.journalNumberPrefix || 'JRN').toUpperCase(),
            journalNumberPadding: 5,
            approvalRoles: ['ACCOUNTING_ADMIN', 'ACCOUNTANT', 'JOURNAL_APPROVER'],
            reversalRoles: ['ACCOUNTING_ADMIN', 'ACCOUNTANT'],
          },
          status: 'ACTIVE',
          cutoverCompleted: false,
          createdBy: actor.id,
          updatedBy: actor.id,
        },
      ],
      session ? { session } : undefined
    );

    // 3. Create initial Financial Year
    const [fy] = await FinancialYear.create(
      [
        {
          companyId: company._id,
          bookId: book._id,
          name: fyLabel,
          code: fyCode,
          startDate: fyStartDate,
          endDate: fyEndDate,
          status: 'OPEN',
          createdBy: actor.id,
        },
      ],
      session ? { session } : undefined
    );

    // 4. Create 12 monthly Accounting Periods; open all periods up to current date (or at least period 1)
    const periodDocs = periodRanges.map((pr, idx) => {
      const isCurrentOrPast = pr.startDate <= now || idx === 0;
      const status = isCurrentOrPast ? 'OPEN' : 'UPCOMING';
      return {
        companyId: company._id,
        bookId: book._id,
        financialYearId: fy._id,
        periodNumber: pr.periodNumber,
        name: pr.name,
        startDate: pr.startDate,
        endDate: pr.endDate,
        status,
        history: [
          {
            action: status === 'OPEN' ? 'OPENED' : 'CREATED',
            actorId: new Types.ObjectId(actor.id),
            actorName: actor.name,
            reason: 'Initial accounting book setup',
            timestamp: new Date(),
          },
        ],
      };
    });

    await AccountingPeriod.insertMany(periodDocs, session ? { session } : {});

    await recordAuditLog({
      companyId: company._id as Types.ObjectId,
      bookId: book._id as Types.ObjectId,
      entityType: 'AccountingBook',
      entityId: String(book._id),
      action: 'BOOK_INITIALIZED',
      actor,
      after: {
        bookName: book.bookName,
        baseCurrency: book.baseCurrency,
        fyLabel,
        accountsCreated: DEFAULT_COA_NODES.length,
        periodsCreated: periodDocs.length,
      },
      session,
    });

    return {
      book,
      created: true,
      accountCount: DEFAULT_COA_NODES.length,
      periodCount: periodDocs.length,
    };
  });
}
