import { ClientSession, Types } from 'mongoose';
import { runInTransaction } from '../config/db';
import { AuthUserContext, assertBranchAccess, hasPermission } from '../middleware/auth';
import { Account } from '../models/Account';
import { AccountingBook, IAccountingBook } from '../models/AccountingBook';
import { AccountingPeriod } from '../models/AccountingPeriod';
import { Branch } from '../models/Branch';
import { IJournalEntry, IJournalLine, JournalEntry } from '../models/JournalEntry';
import { JournalSequence } from '../models/JournalSequence';
import { ManualJournalType, SourceModule } from '../types/accounting';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../utils/errors';
import { assertSafeMinor, isBalancedLines } from '../utils/money';
import { recordAuditLog } from './auditService';

export interface JournalLineInput {
  accountId: string;
  narration?: string;
  debitMinor: number;
  creditMinor: number;
  costCenter?: string;
}

export interface CreateJournalInput {
  branchId: string;
  journalDate: Date;
  periodId?: string;
  sourceModule?: SourceModule;
  sourceTransactionId?: string;
  idempotencyKey?: string;
  referenceNumber?: string;
  description: string;
  manualJournalType?: ManualJournalType;
  lines: JournalLineInput[];
  action?: 'DRAFT' | 'SUBMIT' | 'POST';
  attachments?: string[];
  allowClosedPeriodOverride?: boolean;
  reversalOfJournalId?: string;
  reversalReason?: string;
}

async function generateNextJournalNumber(
  book: IAccountingBook,
  journalDate: Date,
  session: ClientSession | null
): Promise<string> {
  const prefix = book.postingSettings?.journalNumberPrefix || 'JRN';
  const padding = book.postingSettings?.journalNumberPadding || 5;
  const year = journalDate.getUTCFullYear();

  const seq = await JournalSequence.findOneAndUpdate(
    { bookId: book._id, prefix, year },
    {
      $setOnInsert: { companyId: book.companyId, bookId: book._id, prefix, year },
      $inc: { lastNumber: 1 },
    },
    { upsert: true, new: true, session: session || undefined }
  );

  return `${prefix}-${year}-${String(seq.lastNumber).padStart(padding, '0')}`;
}

async function resolveAndValidatePeriod(
  bookId: Types.ObjectId,
  journalDate: Date,
  explicitPeriodId: string | undefined,
  requireOpen: boolean,
  session: ClientSession | null
) {
  let period;
  if (explicitPeriodId) {
    period = await AccountingPeriod.findOne({ _id: explicitPeriodId, bookId }).session(session);
    if (!period) {
      throw new NotFoundError('Specified accounting period not found');
    }
    if (journalDate < period.startDate || journalDate > period.endDate) {
      throw new BadRequestError(
        `Journal date ${journalDate.toISOString().slice(0, 10)} does not fall within period ${period.name}`
      );
    }
  } else {
    period = await AccountingPeriod.findOne({
      bookId,
      startDate: { $lte: journalDate },
      endDate: { $gte: journalDate },
    }).session(session);
  }

  if (!period) {
    throw new BadRequestError(
      `No accounting period configured covering date ${journalDate.toISOString().slice(0, 10)}`
    );
  }

  if (requireOpen && period.status !== 'OPEN') {
    throw new BadRequestError(
      `Accounting period "${period.name}" is ${period.status}; posting is only permitted in OPEN periods`
    );
  }

  return period;
}

async function validateAndNormalizeLines(
  book: IAccountingBook,
  rawLines: JournalLineInput[],
  session: ClientSession | null
): Promise<{ lines: IJournalLine[]; totalDebitMinor: number; totalCreditMinor: number }> {
  if (!Array.isArray(rawLines) || rawLines.length < 2) {
    throw new BadRequestError('Journal entry must contain at least two valid lines');
  }

  const accountIds = [...new Set(rawLines.map((l) => String(l.accountId)))];
  const accounts = await Account.find({
    _id: { $in: accountIds },
    bookId: book._id,
    companyId: book.companyId,
  }).session(session);

  const accountMap = new Map(accounts.map((a) => [String(a._id), a]));

  const normalized: IJournalLine[] = [];
  for (let i = 0; i < rawLines.length; i++) {
    const raw = rawLines[i];
    const acc = accountMap.get(String(raw.accountId));
    if (!acc) {
      throw new BadRequestError(
        `Line ${i + 1}: Account not found in this company's accounting book`
      );
    }
    if (!acc.isActive) {
      throw new BadRequestError(`Line ${i + 1}: Account "${acc.code} - ${acc.name}" is inactive`);
    }
    if (!acc.isPosting) {
      throw new BadRequestError(
        `Line ${i + 1}: Cannot post directly to non-posting group account "${acc.code} - ${acc.name}"`
      );
    }

    const debitMinor = assertSafeMinor(raw.debitMinor ?? 0, `line[${i}].debitMinor`);
    const creditMinor = assertSafeMinor(raw.creditMinor ?? 0, `line[${i}].creditMinor`);

    if (debitMinor < 0 || creditMinor < 0) {
      throw new BadRequestError(`Line ${i + 1}: Negative debit or credit amounts are not allowed`);
    }
    if (debitMinor > 0 && creditMinor > 0) {
      throw new BadRequestError(
        `Line ${i + 1}: Debit and credit cannot both be positive on the same line`
      );
    }
    if (debitMinor === 0 && creditMinor === 0) {
      throw new BadRequestError(`Line ${i + 1}: Either debit or credit must be greater than zero`);
    }

    normalized.push({
      lineNumber: i + 1,
      accountId: acc._id as Types.ObjectId,
      accountCode: acc.code,
      accountName: acc.name,
      narration: raw.narration?.trim(),
      debitMinor,
      creditMinor,
      costCenter: raw.costCenter?.trim(),
    });
  }

  const { balanced, totalDebitMinor, totalCreditMinor } = isBalancedLines(normalized);
  if (totalDebitMinor <= 0) {
    throw new BadRequestError('Journal total amount must be greater than zero');
  }
  if (!balanced) {
    throw new BadRequestError(
      `Journal entry is unbalanced: total debit (${totalDebitMinor}) != total credit (${totalCreditMinor})`
    );
  }

  return { lines: normalized, totalDebitMinor, totalCreditMinor };
}

export async function createJournalInSession(
  actor: AuthUserContext,
  input: CreateJournalInput,
  session: ClientSession | null
): Promise<IJournalEntry> {
  const book = await AccountingBook.findOne({ companyId: actor.companyId, status: 'ACTIVE' }).session(
    session
  );
  if (!book) {
    throw new NotFoundError('No active accounting book found for company');
  }

  assertBranchAccess(actor, input.branchId);
  const branch = await Branch.findOne({
    _id: input.branchId,
    companyId: book.companyId,
    isActive: true,
  }).session(session);
  if (!branch) {
    throw new BadRequestError('Valid active branch in the same company is required');
  }

  if (!input.description || !input.description.trim()) {
    throw new BadRequestError('Journal description is required');
  }

  const journalDate = new Date(input.journalDate);
  if (Number.isNaN(journalDate.getTime())) {
    throw new BadRequestError('Invalid journalDate');
  }

  const action = input.action || 'DRAFT';
  const sourceModule: SourceModule = input.sourceModule || 'MANUAL';

  if (action === 'POST') {
    if (sourceModule === 'MANUAL' && !hasPermission(actor.role, 'JOURNAL_POST')) {
      throw new ForbiddenError('User lacks permission to post manual journals directly');
    }
    if (
      sourceModule === 'MANUAL' &&
      book.postingSettings.requireManualJournalApproval &&
      !hasPermission(actor.role, 'JOURNAL_APPROVE')
    ) {
      throw new ForbiddenError('Manual journals require approval before posting');
    }
  }

  if (input.idempotencyKey) {
    const existing = await JournalEntry.findOne({
      bookId: book._id,
      idempotencyKey: input.idempotencyKey,
    }).session(session);
    if (existing) {
      throw new ConflictError(
        `Duplicate posting rejected for idempotencyKey "${input.idempotencyKey}" (existing journal ${existing.journalNumber})`
      );
    }
  }

  const requireOpenPeriod = !input.allowClosedPeriodOverride && (action === 'POST' || book.postingSettings.restrictClosedPeriodPosting);
  const period = await resolveAndValidatePeriod(
    book._id as Types.ObjectId,
    journalDate,
    input.periodId,
    requireOpenPeriod,
    session
  );

  const { lines, totalDebitMinor, totalCreditMinor } = await validateAndNormalizeLines(
    book,
    input.lines,
    session
  );

  const journalNumber = await generateNextJournalNumber(book, journalDate, session);

  const now = new Date();
  let status: IJournalEntry['status'] = 'DRAFT';
  const auditHistory: IJournalEntry['auditHistory'] = [
    {
      action: 'CREATED',
      actorId: new Types.ObjectId(actor.id),
      actorName: actor.name,
      actorRole: actor.role,
      notes: `Source: ${sourceModule}`,
      timestamp: now,
    },
  ];

  const extraFields: Partial<IJournalEntry> = {};

  if (action === 'SUBMIT') {
    if (book.postingSettings.requireManualJournalApproval) {
      status = 'PENDING_APPROVAL';
      extraFields.submittedBy = new Types.ObjectId(actor.id);
      extraFields.submittedAt = now;
      auditHistory.push({
        action: 'SUBMITTED_FOR_APPROVAL',
        actorId: new Types.ObjectId(actor.id),
        actorName: actor.name,
        actorRole: actor.role,
        timestamp: now,
      });
    } else {
      status = 'APPROVED';
      extraFields.submittedBy = new Types.ObjectId(actor.id);
      extraFields.submittedAt = now;
      extraFields.approvedBy = new Types.ObjectId(actor.id);
      extraFields.approvedAt = now;
      auditHistory.push({
        action: 'AUTO_APPROVED',
        actorId: new Types.ObjectId(actor.id),
        actorName: actor.name,
        actorRole: actor.role,
        timestamp: now,
      });
    }
  } else if (action === 'POST') {
    status = 'POSTED';
    extraFields.postedBy = new Types.ObjectId(actor.id);
    extraFields.postedAt = now;
    if (sourceModule === 'MANUAL') {
      extraFields.approvedBy = new Types.ObjectId(actor.id);
      extraFields.approvedAt = now;
    }
    auditHistory.push({
      action: 'POSTED',
      actorId: new Types.ObjectId(actor.id),
      actorName: actor.name,
      actorRole: actor.role,
      timestamp: now,
    });
  }

  const [created] = await JournalEntry.create(
    [
      {
        companyId: book.companyId,
        branchId: branch._id,
        bookId: book._id,
        periodId: period._id,
        journalNumber,
        journalDate,
        sourceModule,
        sourceTransactionId: input.sourceTransactionId,
        idempotencyKey: input.idempotencyKey,
        referenceNumber: input.referenceNumber?.trim(),
        description: input.description.trim(),
        manualJournalType: input.manualJournalType,
        lines,
        totalDebitMinor,
        totalCreditMinor,
        status,
        createdBy: actor.id,
        reversalOfJournalId: input.reversalOfJournalId
          ? new Types.ObjectId(input.reversalOfJournalId)
          : undefined,
        reversalReason: input.reversalReason,
        attachments: input.attachments || [],
        auditHistory,
        ...extraFields,
      },
    ],
    session ? { session } : undefined
  );

  await recordAuditLog({
    companyId: book.companyId,
    bookId: book._id as Types.ObjectId,
    entityType: 'JournalEntry',
    entityId: String(created._id),
    action: `JOURNAL_${status}`,
    actor,
    after: {
      journalNumber: created.journalNumber,
      sourceModule: created.sourceModule,
      totalDebitMinor: created.totalDebitMinor,
      status: created.status,
    },
    session,
  });

  return created;
}

export async function createJournal(actor: AuthUserContext, input: CreateJournalInput) {
  return runInTransaction((session) => createJournalInSession(actor, input, session));
}

export async function updateDraftJournal(
  actor: AuthUserContext,
  journalId: string,
  input: Partial<CreateJournalInput>
) {
  return runInTransaction(async (session) => {
    const book = await AccountingBook.findOne({ companyId: actor.companyId, status: 'ACTIVE' }).session(
      session
    );
    if (!book) throw new NotFoundError('Accounting book not found');

    const journal = await JournalEntry.findOne({ _id: journalId, bookId: book._id }).session(session);
    if (!journal) throw new NotFoundError('Journal entry not found');

    if (journal.status !== 'DRAFT' && journal.status !== 'REJECTED') {
      throw new BadRequestError(
        `Only DRAFT or REJECTED journals can be edited (current status: ${journal.status})`
      );
    }

    if (input.branchId) {
      assertBranchAccess(actor, input.branchId);
      journal.branchId = new Types.ObjectId(input.branchId);
    }
    if (input.journalDate) {
      journal.journalDate = new Date(input.journalDate);
    }
    if (input.description !== undefined) {
      if (!input.description.trim()) throw new BadRequestError('Description cannot be empty');
      journal.description = input.description.trim();
    }
    if (input.referenceNumber !== undefined) {
      journal.referenceNumber = input.referenceNumber.trim();
    }
    if (input.manualJournalType !== undefined) {
      journal.manualJournalType = input.manualJournalType;
    }

    const period = await resolveAndValidatePeriod(
      book._id as Types.ObjectId,
      journal.journalDate,
      input.periodId,
      book.postingSettings.restrictClosedPeriodPosting,
      session
    );
    journal.periodId = period._id as Types.ObjectId;

    if (input.lines) {
      const { lines, totalDebitMinor, totalCreditMinor } = await validateAndNormalizeLines(
        book,
        input.lines,
        session
      );
      journal.lines = lines;
      journal.totalDebitMinor = totalDebitMinor;
      journal.totalCreditMinor = totalCreditMinor;
    }

    journal.status = 'DRAFT';
    journal.auditHistory.push({
      action: 'UPDATED_DRAFT',
      actorId: new Types.ObjectId(actor.id),
      actorName: actor.name,
      actorRole: actor.role,
      timestamp: new Date(),
    });

    await journal.save({ session: session || undefined });
    return journal;
  });
}

export async function deleteDraftJournal(actor: AuthUserContext, journalId: string) {
  return runInTransaction(async (session) => {
    const book = await AccountingBook.findOne({ companyId: actor.companyId, status: 'ACTIVE' }).session(
      session
    );
    if (!book) throw new NotFoundError('Accounting book not found');

    const journal = await JournalEntry.findOne({ _id: journalId, bookId: book._id }).session(session);
    if (!journal) throw new NotFoundError('Journal entry not found');

    if (journal.status !== 'DRAFT') {
      throw new BadRequestError('Only DRAFT journals can be deleted; use reversal for posted entries');
    }

    await journal.deleteOne({ session: session || undefined });
    await recordAuditLog({
      companyId: book.companyId,
      bookId: book._id as Types.ObjectId,
      entityType: 'JournalEntry',
      entityId: String(journal._id),
      action: 'JOURNAL_DRAFT_DELETED',
      actor,
      before: { journalNumber: journal.journalNumber },
      session,
    });
  });
}

export async function submitJournal(actor: AuthUserContext, journalId: string) {
  return runInTransaction(async (session) => {
    const book = await AccountingBook.findOne({ companyId: actor.companyId, status: 'ACTIVE' }).session(
      session
    );
    if (!book) throw new NotFoundError('Accounting book not found');

    const journal = await JournalEntry.findOne({ _id: journalId, bookId: book._id }).session(session);
    if (!journal) throw new NotFoundError('Journal entry not found');

    if (journal.status !== 'DRAFT' && journal.status !== 'REJECTED') {
      throw new BadRequestError(`Cannot submit journal in status ${journal.status}`);
    }

    await resolveAndValidatePeriod(
      book._id as Types.ObjectId,
      journal.journalDate,
      String(journal.periodId),
      true,
      session
    );

    const now = new Date();
    journal.submittedBy = new Types.ObjectId(actor.id);
    journal.submittedAt = now;
    if (book.postingSettings.requireManualJournalApproval) {
      journal.status = 'PENDING_APPROVAL';
      journal.auditHistory.push({
        action: 'SUBMITTED_FOR_APPROVAL',
        actorId: new Types.ObjectId(actor.id),
        actorName: actor.name,
        actorRole: actor.role,
        timestamp: now,
      });
    } else {
      journal.status = 'APPROVED';
      journal.approvedBy = new Types.ObjectId(actor.id);
      journal.approvedAt = now;
      journal.auditHistory.push({
        action: 'AUTO_APPROVED',
        actorId: new Types.ObjectId(actor.id),
        actorName: actor.name,
        actorRole: actor.role,
        timestamp: now,
      });
    }

    await journal.save({ session: session || undefined });
    return journal;
  });
}

export async function approveJournal(actor: AuthUserContext, journalId: string) {
  return runInTransaction(async (session) => {
    const book = await AccountingBook.findOne({ companyId: actor.companyId, status: 'ACTIVE' }).session(
      session
    );
    if (!book) throw new NotFoundError('Accounting book not found');

    if (!book.postingSettings.approvalRoles.includes(actor.role)) {
      throw new ForbiddenError('Your role is not configured to approve journals in this book');
    }

    const journal = await JournalEntry.findOne({ _id: journalId, bookId: book._id }).session(session);
    if (!journal) throw new NotFoundError('Journal entry not found');

    if (journal.status !== 'PENDING_APPROVAL') {
      throw new BadRequestError(`Only PENDING_APPROVAL journals can be approved (current: ${journal.status})`);
    }

    const now = new Date();
    journal.status = 'APPROVED';
    journal.approvedBy = new Types.ObjectId(actor.id);
    journal.approvedAt = now;
    journal.auditHistory.push({
      action: 'APPROVED',
      actorId: new Types.ObjectId(actor.id),
      actorName: actor.name,
      actorRole: actor.role,
      timestamp: now,
    });

    await journal.save({ session: session || undefined });
    await recordAuditLog({
      companyId: book.companyId,
      bookId: book._id as Types.ObjectId,
      entityType: 'JournalEntry',
      entityId: String(journal._id),
      action: 'JOURNAL_APPROVED',
      actor,
      after: { journalNumber: journal.journalNumber },
      session,
    });

    return journal;
  });
}

export async function rejectJournal(actor: AuthUserContext, journalId: string, reason: string) {
  return runInTransaction(async (session) => {
    const book = await AccountingBook.findOne({ companyId: actor.companyId, status: 'ACTIVE' }).session(
      session
    );
    if (!book) throw new NotFoundError('Accounting book not found');

    if (!book.postingSettings.approvalRoles.includes(actor.role)) {
      throw new ForbiddenError('Your role is not configured to reject journals in this book');
    }

    const journal = await JournalEntry.findOne({ _id: journalId, bookId: book._id }).session(session);
    if (!journal) throw new NotFoundError('Journal entry not found');

    if (journal.status !== 'PENDING_APPROVAL') {
      throw new BadRequestError(`Only PENDING_APPROVAL journals can be rejected`);
    }
    if (!reason?.trim()) {
      throw new BadRequestError('Rejection reason is required');
    }

    const now = new Date();
    journal.status = 'REJECTED';
    journal.rejectedBy = new Types.ObjectId(actor.id);
    journal.rejectedAt = now;
    journal.rejectionReason = reason.trim();
    journal.auditHistory.push({
      action: 'REJECTED',
      actorId: new Types.ObjectId(actor.id),
      actorName: actor.name,
      actorRole: actor.role,
      notes: reason.trim(),
      timestamp: now,
    });

    await journal.save({ session: session || undefined });
    await recordAuditLog({
      companyId: book.companyId,
      bookId: book._id as Types.ObjectId,
      entityType: 'JournalEntry',
      entityId: String(journal._id),
      action: 'JOURNAL_REJECTED',
      actor,
      metadata: { reason: reason.trim() },
      session,
    });

    return journal;
  });
}

export async function postJournal(actor: AuthUserContext, journalId: string) {
  return runInTransaction(async (session) => {
    const book = await AccountingBook.findOne({ companyId: actor.companyId, status: 'ACTIVE' }).session(
      session
    );
    if (!book) throw new NotFoundError('Accounting book not found');

    const journal = await JournalEntry.findOne({ _id: journalId, bookId: book._id }).session(session);
    if (!journal) throw new NotFoundError('Journal entry not found');

    if (journal.status === 'POSTED' || journal.status === 'REVERSED') {
      throw new ConflictError(`Journal ${journal.journalNumber} is already ${journal.status}`);
    }

    if (book.postingSettings.requireManualJournalApproval && journal.status !== 'APPROVED') {
      throw new BadRequestError(
        `Journal must be APPROVED before posting (current status: ${journal.status})`
      );
    }

    if (!book.postingSettings.requireManualJournalApproval && journal.status !== 'APPROVED' && journal.status !== 'DRAFT') {
      throw new BadRequestError(`Cannot post journal in status ${journal.status}`);
    }

    // Re-validate period and accounts at posting time
    await resolveAndValidatePeriod(
      book._id as Types.ObjectId,
      journal.journalDate,
      String(journal.periodId),
      true,
      session
    );

    await validateAndNormalizeLines(
      book,
      journal.lines.map((l) => ({
        accountId: String(l.accountId),
        narration: l.narration,
        debitMinor: l.debitMinor,
        creditMinor: l.creditMinor,
        costCenter: l.costCenter,
      })),
      session
    );

    const now = new Date();
    journal.status = 'POSTED';
    journal.postedBy = new Types.ObjectId(actor.id);
    journal.postedAt = now;
    journal.auditHistory.push({
      action: 'POSTED',
      actorId: new Types.ObjectId(actor.id),
      actorName: actor.name,
      actorRole: actor.role,
      timestamp: now,
    });

    await journal.save({ session: session || undefined });
    await recordAuditLog({
      companyId: book.companyId,
      bookId: book._id as Types.ObjectId,
      entityType: 'JournalEntry',
      entityId: String(journal._id),
      action: 'JOURNAL_POSTED',
      actor,
      after: { journalNumber: journal.journalNumber, totalDebitMinor: journal.totalDebitMinor },
      session,
    });

    return journal;
  });
}

export async function reverseJournalInSession(
  actor: AuthUserContext,
  journalId: string,
  options: { reversalDate?: Date; reason: string },
  session: ClientSession | null
): Promise<{ original: IJournalEntry; reversal: IJournalEntry }> {
  const book = await AccountingBook.findOne({ companyId: actor.companyId, status: 'ACTIVE' }).session(
    session
  );
  if (!book) throw new NotFoundError('Accounting book not found');

  if (!book.postingSettings.reversalRoles.includes(actor.role)) {
    throw new ForbiddenError('Your role is not permitted to reverse posted journals');
  }

  const original = await JournalEntry.findOne({ _id: journalId, bookId: book._id }).session(session);
  if (!original) throw new NotFoundError('Journal entry not found');

  if (original.status === 'REVERSED') {
    throw new ConflictError(`Journal ${original.journalNumber} has already been reversed`);
  }
  if (original.status !== 'POSTED') {
    throw new BadRequestError('Only POSTED journals can be reversed');
  }
  if (!options.reason?.trim()) {
    throw new BadRequestError('Reversal reason is required');
  }

  const revDate = options.reversalDate ? new Date(options.reversalDate) : new Date(original.journalDate);

  const reversal = await createJournalInSession(
    actor,
    {
      branchId: String(original.branchId),
      journalDate: revDate,
      sourceModule: 'REVERSAL',
      sourceTransactionId: String(original._id),
      idempotencyKey: `REVERSAL:${String(original._id)}`,
      referenceNumber: `REV-${original.journalNumber}`,
      description: `Reversal of ${original.journalNumber}: ${options.reason.trim()}`,
      lines: original.lines.map((l) => ({
        accountId: String(l.accountId),
        narration: `Reversal: ${l.narration || original.description}`,
        debitMinor: l.creditMinor,
        creditMinor: l.debitMinor,
        costCenter: l.costCenter,
      })),
      action: 'POST',
      reversalOfJournalId: String(original._id),
      reversalReason: options.reason.trim(),
    },
    session
  );

  original.status = 'REVERSED';
  original.reversedByJournalId = reversal._id as Types.ObjectId;
  original.reversalReason = options.reason.trim();
  original.auditHistory.push({
    action: 'REVERSED',
    actorId: new Types.ObjectId(actor.id),
    actorName: actor.name,
    actorRole: actor.role,
    notes: `Reversed by ${reversal.journalNumber}: ${options.reason.trim()}`,
    timestamp: new Date(),
  });

  await original.save({ session: session || undefined });

  await recordAuditLog({
    companyId: book.companyId,
    bookId: book._id as Types.ObjectId,
    entityType: 'JournalEntry',
    entityId: String(original._id),
    action: 'JOURNAL_REVERSED',
    actor,
    after: {
      originalJournalNumber: original.journalNumber,
      reversalJournalNumber: reversal.journalNumber,
      reason: options.reason.trim(),
    },
    session,
  });

  return { original, reversal };
}

export async function reverseJournal(
  actor: AuthUserContext,
  journalId: string,
  options: { reversalDate?: Date; reason: string }
) {
  return runInTransaction((session) => reverseJournalInSession(actor, journalId, options, session));
}

