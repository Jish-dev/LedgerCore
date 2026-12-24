import crypto from 'crypto';
import { Types } from 'mongoose';
import { runInTransaction } from '../config/db';
import { AuthUserContext } from '../middleware/auth';
import { Account } from '../models/Account';
import { AccountingBook } from '../models/AccountingBook';
import { BankStatement, BankStatementLine } from '../models/BankStatement';
import { JournalEntry } from '../models/JournalEntry';
import { POSTED_LEDGER_STATUSES } from '../types/accounting';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/errors';
import { toMinorUnits } from '../utils/money';
import { createJournalInSession } from './accountingEngine';
import { recordAuditLog } from './auditService';
import { getBookOrThrow } from './coaService';

export interface ImportStatementRow {
  txDate: string | Date;
  reference?: string;
  description?: string;
  amountMinor?: number;
  amount?: string | number;
}

function buildDedupeHash(accountId: string, txDate: Date, reference: string, amountMinor: number): string {
  const payload = `${accountId}|${txDate.toISOString().slice(0, 10)}|${reference.trim().toLowerCase()}|${amountMinor}`;
  return crypto.createHash('sha256').update(payload).digest('hex');
}

export function parseBankStatementCsv(csvText: string, precision = 2): ImportStatementRow[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    throw new BadRequestError('CSV must contain a header row and at least one transaction row');
  }

  const header = lines[0].split(',').map((h) => h.trim().toLowerCase());
  const dateIdx = header.findIndex((h) => h.includes('date'));
  const refIdx = header.findIndex((h) => h.includes('ref'));
  const descIdx = header.findIndex((h) => h.includes('desc') || h.includes('narration'));
  const amtIdx = header.findIndex((h) => h === 'amount' || h.includes('net'));
  const drIdx = header.findIndex((h) => h.includes('debit') || h.includes('withdrawal'));
  const crIdx = header.findIndex((h) => h.includes('credit') || h.includes('deposit'));

  if (dateIdx < 0 || (amtIdx < 0 && drIdx < 0 && crIdx < 0)) {
    throw new BadRequestError('CSV header must include Date and Amount (or Debit/Credit) columns');
  }

  const rows: ImportStatementRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    const txDate = cols[dateIdx];
    const reference = refIdx >= 0 ? cols[refIdx] || '' : '';
    const description = descIdx >= 0 ? cols[descIdx] || '' : '';
    let amountMinor = 0;

    if (amtIdx >= 0 && cols[amtIdx]) {
      amountMinor = toMinorUnits(cols[amtIdx], precision);
    } else {
      const cr = crIdx >= 0 && cols[crIdx] ? toMinorUnits(cols[crIdx], precision) : 0;
      const dr = drIdx >= 0 && cols[drIdx] ? toMinorUnits(cols[drIdx], precision) : 0;
      amountMinor = cr - dr;
    }

    if (!txDate || amountMinor === 0) continue;
    rows.push({ txDate, reference, description, amountMinor });
  }
  return rows;
}

export async function importBankStatement(
  actor: AuthUserContext,
  input: {
    accountId: string;
    statementName: string;
    startDate: Date;
    endDate: Date;
    openingBalanceMinor: number;
    closingBalanceMinor: number;
    rows: ImportStatementRow[];
  }
) {
  return runInTransaction(async (session) => {
    const book = await AccountingBook.findOne({ companyId: actor.companyId, status: 'ACTIVE' }).session(
      session
    );
    if (!book) throw new NotFoundError('Accounting book not found');

    const account = await Account.findOne({
      _id: input.accountId,
      bookId: book._id,
      isPosting: true,
      isActive: true,
    }).session(session);
    if (!account) throw new NotFoundError('Active posting bank/cash account not found');

    const endDate = new Date(input.endDate);
    if (
      endDate.getUTCHours() === 0 &&
      endDate.getUTCMinutes() === 0 &&
      endDate.getUTCSeconds() === 0
    ) {
      endDate.setUTCHours(23, 59, 59, 999);
    }
    const startDate = new Date(input.startDate);

    // Calculate ERP book balance up to endDate
    const bookAgg = await JournalEntry.aggregate([
      {
        $match: {
          bookId: book._id,
          status: { $in: POSTED_LEDGER_STATUSES },
          journalDate: { $lte: endDate },
          'lines.accountId': account._id,
        },
      },
      { $unwind: '$lines' },
      { $match: { 'lines.accountId': account._id } },
      {
        $group: {
          _id: null,
          debitMinor: { $sum: '$lines.debitMinor' },
          creditMinor: { $sum: '$lines.creditMinor' },
        },
      },
    ]).session(session);

    const bookBalanceAtEndMinor =
      bookAgg.length > 0 ? (bookAgg[0].debitMinor || 0) - (bookAgg[0].creditMinor || 0) : 0;

    const [statement] = await BankStatement.create(
      [
        {
          companyId: book.companyId,
          bookId: book._id,
          accountId: account._id,
          statementName: input.statementName.trim(),
          startDate,
          endDate,
          openingBalanceMinor: input.openingBalanceMinor,
          closingBalanceMinor: input.closingBalanceMinor,
          bookBalanceAtEndMinor,
          status: 'IMPORTED',
          createdBy: actor.id,
        },
      ],
      session ? { session } : undefined
    );

    const insertedLines = [];
    const duplicates: Array<{ reference: string; amountMinor: number }> = [];

    for (const row of input.rows) {
      const txDate = new Date(row.txDate);
      const amountMinor =
        typeof row.amountMinor === 'number'
          ? row.amountMinor
          : toMinorUnits(row.amount ?? 0, book.currencyPrecision);
      const ref = row.reference || '';
      const dedupeHash = buildDedupeHash(String(account._id), txDate, ref, amountMinor);

      const exists = await BankStatementLine.findOne({
        accountId: account._id,
        dedupeHash,
      }).session(session);

      if (exists) {
        duplicates.push({ reference: ref, amountMinor });
        continue;
      }

      const [createdLine] = await BankStatementLine.create(
        [
          {
            companyId: book.companyId,
            bookId: book._id,
            statementId: statement._id,
            accountId: account._id,
            txDate,
            reference: ref,
            description: row.description || '',
            amountMinor,
            dedupeHash,
            matchStatus: 'UNMATCHED',
          },
        ],
        session ? { session } : undefined
      );
      insertedLines.push(createdLine);
    }

    await recordAuditLog({
      companyId: book.companyId,
      bookId: book._id as Types.ObjectId,
      entityType: 'BankStatement',
      entityId: String(statement._id),
      action: 'STATEMENT_IMPORTED',
      actor,
      after: {
        statementName: statement.statementName,
        importedCount: insertedLines.length,
        duplicateCount: duplicates.length,
      },
      session,
    });

    return { statement, lines: insertedLines, duplicates };
  });
}

export async function getStatementReconciliationWorkspace(companyId: string, statementId: string) {
  const book = await getBookOrThrow(companyId);
  const statement = await BankStatement.findOne({ _id: statementId, bookId: book._id }).lean();
  if (!statement) throw new NotFoundError('Bank statement not found');

  const statementLines = await BankStatementLine.find({ statementId: statement._id })
    .sort({ txDate: 1 })
    .lean();

  // Fetch ERP posted journal lines for this bank account up to statement endDate
  const endBound = new Date(statement.endDate);
  if (
    endBound.getUTCHours() === 0 &&
    endBound.getUTCMinutes() === 0 &&
    endBound.getUTCSeconds() === 0
  ) {
    endBound.setUTCHours(23, 59, 59, 999);
  }
  const journals = await JournalEntry.find({
    bookId: book._id,
    status: { $in: POSTED_LEDGER_STATUSES },
    journalDate: { $lte: endBound },
    'lines.accountId': statement.accountId,
  })
    .sort({ journalDate: 1 })
    .lean();

  // Map already matched ERP line IDs across non-reversed statements for this account
  const activeLines = await BankStatementLine.find({
    accountId: statement.accountId,
    matchStatus: { $in: ['MATCHED', 'PARTIAL', 'ADJUSTED'] },
  }).lean();

  const matchedAmountByErpLine = new Map<string, number>();
  for (const sl of activeLines) {
    for (const ref of sl.matchedRefs) {
      const k = String(ref.lineId);
      matchedAmountByErpLine.set(k, (matchedAmountByErpLine.get(k) || 0) + ref.matchedAmountMinor);
    }
  }

  const erpTransactions: Array<{
    journalId: string;
    lineId: string;
    journalNumber: string;
    journalDate: Date;
    referenceNumber?: string;
    description: string;
    signedAmountMinor: number; // positive = debit to bank (deposit), negative = credit (payment)
    matchedAmountMinor: number;
    remainingAmountMinor: number;
  }> = [];

  let bookBalanceMinor = 0;
  let outstandingDepositsMinor = 0;
  let outstandingPaymentsMinor = 0;

  for (const j of journals) {
    for (const l of j.lines) {
      if (String(l.accountId) !== String(statement.accountId)) continue;
      const signed = l.debitMinor - l.creditMinor;
      bookBalanceMinor += signed;
      const lid = String(l._id);
      const alreadyMatched = matchedAmountByErpLine.get(lid) || 0;
      const absSigned = Math.abs(signed);
      const remaining = Math.max(0, absSigned - alreadyMatched);

      if (remaining > 0) {
        if (signed > 0) outstandingDepositsMinor += remaining;
        else outstandingPaymentsMinor += remaining;
      }

      erpTransactions.push({
        journalId: String(j._id),
        lineId: lid,
        journalNumber: j.journalNumber,
        journalDate: j.journalDate,
        referenceNumber: j.referenceNumber,
        description: l.narration || j.description,
        signedAmountMinor: signed,
        matchedAmountMinor: alreadyMatched,
        remainingAmountMinor: remaining,
      });
    }
  }

  const matchedStatementCount = statementLines.filter(
    (s) => s.matchStatus === 'MATCHED' || s.matchStatus === 'ADJUSTED'
  ).length;
  const unmatchedStatementLines = statementLines.filter(
    (s) => s.matchStatus === 'UNMATCHED' || s.matchStatus === 'PARTIAL'
  );

  // Adjusted bank balance = statement closing + outstanding deposits - outstanding payments
  const adjustedBankBalanceMinor =
    statement.closingBalanceMinor + outstandingDepositsMinor - outstandingPaymentsMinor;
  const reconciliationDifferenceMinor = bookBalanceMinor - adjustedBankBalanceMinor;

  return {
    statement,
    statementLines,
    erpTransactions,
    summary: {
      openingBalanceMinor: statement.openingBalanceMinor,
      bookBalanceMinor,
      statementBalanceMinor: statement.closingBalanceMinor,
      matchedCount: matchedStatementCount,
      unmatchedStatementCount: unmatchedStatementLines.length,
      outstandingDepositsMinor,
      outstandingPaymentsMinor,
      adjustedBankBalanceMinor,
      reconciliationDifferenceMinor,
    },
  };
}

export async function autoMatchStatement(
  actor: AuthUserContext,
  statementId: string,
  dateToleranceDays = 3
) {
  const workspace = await getStatementReconciliationWorkspace(actor.companyId, statementId);
  if (workspace.statement.status === 'RECONCILED' || workspace.statement.status === 'REVERSED') {
    throw new BadRequestError(`Cannot match a statement in status ${workspace.statement.status}`);
  }

  const availableErp = workspace.erpTransactions.filter((t) => t.remainingAmountMinor > 0);
  const usedErpLineIds = new Set<string>();
  let matchedCount = 0;

  for (const sLine of workspace.statementLines) {
    if (sLine.matchStatus !== 'UNMATCHED') continue;
    const targetAmt = sLine.amountMinor;
    const sDate = new Date(sLine.txDate).getTime();

    // Find best candidate with exact signed amount & within date tolerance
    let best = availableErp.find(
      (e) =>
        !usedErpLineIds.has(e.lineId) &&
        e.signedAmountMinor === targetAmt &&
        Math.abs(new Date(e.journalDate).getTime() - sDate) <= dateToleranceDays * 86400000 &&
        sLine.reference &&
        (e.referenceNumber?.toLowerCase() === sLine.reference.toLowerCase() ||
          e.description.toLowerCase().includes(sLine.reference.toLowerCase()))
    );

    if (!best) {
      best = availableErp.find(
        (e) =>
          !usedErpLineIds.has(e.lineId) &&
          e.signedAmountMinor === targetAmt &&
          Math.abs(new Date(e.journalDate).getTime() - sDate) <= dateToleranceDays * 86400000
      );
    }

    if (best) {
      usedErpLineIds.add(best.lineId);
      await BankStatementLine.updateOne(
        { _id: sLine._id },
        {
          $set: {
            matchStatus: 'MATCHED',
            matchedTotalMinor: Math.abs(targetAmt),
            matchedRefs: [
              {
                journalId: new Types.ObjectId(best.journalId),
                lineId: new Types.ObjectId(best.lineId),
                matchedAmountMinor: Math.abs(targetAmt),
              },
            ],
          },
        }
      );
      matchedCount++;
    }
  }

  await BankStatement.updateOne(
    { _id: statementId },
    { $set: { status: 'IN_PROGRESS' } }
  );

  return { matchedCount };
}

export async function manualMatchStatementLines(
  actor: AuthUserContext,
  statementId: string,
  input: {
    statementLineIds: string[];
    erpLineRefs: Array<{ journalId: string; lineId: string; amountMinor: number }>;
  }
) {
  const book = await getBookOrThrow(actor.companyId);
  const statement = await BankStatement.findOne({ _id: statementId, bookId: book._id });
  if (!statement) throw new NotFoundError('Bank statement not found');
  if (statement.status === 'RECONCILED' || statement.status === 'REVERSED') {
    throw new BadRequestError('Cannot modify matches on a reconciled or reversed statement');
  }

  const sLines = await BankStatementLine.find({
    _id: { $in: input.statementLineIds },
    statementId: statement._id,
  });
  if (sLines.length !== input.statementLineIds.length || sLines.length === 0) {
    throw new BadRequestError('Invalid statementLineIds supplied');
  }

  const stmtTotalAbs = sLines.reduce((s, l) => s + Math.abs(l.amountMinor), 0);
  const erpTotal = input.erpLineRefs.reduce((s, r) => s + r.amountMinor, 0);

  if (erpTotal <= 0 || erpTotal > stmtTotalAbs) {
    throw new BadRequestError(
      `Matched ERP amount (${erpTotal}) must be > 0 and <= statement line total (${stmtTotalAbs})`
    );
  }

  const matchStatus = erpTotal === stmtTotalAbs ? 'MATCHED' : 'PARTIAL';

  if (sLines.length === 1) {
    const sl = sLines[0];
    sl.matchedRefs = input.erpLineRefs.map((r) => ({
      journalId: new Types.ObjectId(r.journalId),
      lineId: new Types.ObjectId(r.lineId),
      matchedAmountMinor: r.amountMinor,
    }));
    sl.matchedTotalMinor = erpTotal;
    sl.matchStatus = matchStatus;
    await sl.save();
  } else {
    // Many-to-one / many-to-many allocation across selected statement lines
    for (const sl of sLines) {
      sl.matchedRefs = input.erpLineRefs.map((r) => ({
        journalId: new Types.ObjectId(r.journalId),
        lineId: new Types.ObjectId(r.lineId),
        matchedAmountMinor: Math.abs(sl.amountMinor),
      }));
      sl.matchedTotalMinor = Math.abs(sl.amountMinor);
      sl.matchStatus = matchStatus;
      await sl.save();
    }
  }

  statement.status = 'IN_PROGRESS';
  await statement.save();

  return { matchStatus, matchedTotalMinor: erpTotal };
}

export async function createBankAdjustmentJournal(
  actor: AuthUserContext,
  statementId: string,
  statementLineId: string,
  input: {
    branchId: string;
    counterAccountId: string;
    description: string;
  }
) {
  return runInTransaction(async (session) => {
    const book = await AccountingBook.findOne({ companyId: actor.companyId, status: 'ACTIVE' }).session(
      session
    );
    if (!book) throw new NotFoundError('Accounting book not found');

    const statement = await BankStatement.findOne({ _id: statementId, bookId: book._id }).session(
      session
    );
    if (!statement) throw new NotFoundError('Bank statement not found');

    const sLine = await BankStatementLine.findOne({
      _id: statementLineId,
      statementId: statement._id,
    }).session(session);
    if (!sLine) throw new NotFoundError('Statement line not found');

    const absAmt = Math.abs(sLine.amountMinor);
    const isDeposit = sLine.amountMinor > 0;

    const lines = isDeposit
      ? [
          { accountId: String(statement.accountId), narration: input.description, debitMinor: absAmt, creditMinor: 0 },
          { accountId: input.counterAccountId, narration: input.description, debitMinor: 0, creditMinor: absAmt },
        ]
      : [
          { accountId: input.counterAccountId, narration: input.description, debitMinor: absAmt, creditMinor: 0 },
          { accountId: String(statement.accountId), narration: input.description, debitMinor: 0, creditMinor: absAmt },
        ];

    const journal = await createJournalInSession(
      actor,
      {
        branchId: input.branchId,
        journalDate: sLine.txDate,
        sourceModule: 'BANK_RECONCILIATION',
        sourceTransactionId: String(sLine._id),
        idempotencyKey: `BANK_RECON:${String(sLine._id)}`,
        referenceNumber: sLine.reference || statement.statementName,
        description: input.description,
        lines,
        action: 'POST',
      },
      session
    );

    const bankLine = journal.lines.find((l) => String(l.accountId) === String(statement.accountId));
    sLine.matchStatus = 'ADJUSTED';
    sLine.adjustmentJournalId = journal._id as Types.ObjectId;
    sLine.matchedTotalMinor = absAmt;
    if (bankLine?._id) {
      sLine.matchedRefs = [
        {
          journalId: journal._id as Types.ObjectId,
          lineId: bankLine._id as Types.ObjectId,
          matchedAmountMinor: absAmt,
        },
      ];
    }
    await sLine.save({ session: session || undefined });

    statement.status = 'IN_PROGRESS';
    await statement.save({ session: session || undefined });

    return { journal, statementLine: sLine };
  });
}

export async function finalizeReconciliation(actor: AuthUserContext, statementId: string) {
  const workspace = await getStatementReconciliationWorkspace(actor.companyId, statementId);
  if (workspace.statement.status === 'RECONCILED') {
    throw new ConflictError('Statement is already reconciled');
  }
  if (workspace.summary.unmatchedStatementCount > 0) {
    throw new BadRequestError(
      `Cannot finalize: ${workspace.summary.unmatchedStatementCount} statement line(s) remain unmatched`
    );
  }
  if (workspace.summary.reconciliationDifferenceMinor !== 0) {
    throw new BadRequestError(
      `Reconciliation difference must be 0 before finalizing (current diff: ${workspace.summary.reconciliationDifferenceMinor})`
    );
  }

  const updated = await BankStatement.findByIdAndUpdate(
    statementId,
    {
      $set: {
        status: 'RECONCILED',
        reconciledBy: new Types.ObjectId(actor.id),
        reconciledAt: new Date(),
      },
    },
    { new: true }
  );

  await recordAuditLog({
    companyId: workspace.statement.companyId,
    bookId: workspace.statement.bookId,
    entityType: 'BankStatement',
    entityId: statementId,
    action: 'RECONCILIATION_FINALIZED',
    actor,
    after: { statementName: workspace.statement.statementName },
  });

  return updated;
}

export async function reverseReconciliation(
  actor: AuthUserContext,
  statementId: string,
  reason: string
) {
  const book = await getBookOrThrow(actor.companyId);
  const statement = await BankStatement.findOne({ _id: statementId, bookId: book._id });
  if (!statement) throw new NotFoundError('Bank statement not found');
  if (statement.status !== 'RECONCILED') {
    throw new BadRequestError('Only RECONCILED statements can be reversed');
  }
  if (!reason?.trim()) throw new BadRequestError('Reversal reason is required');

  await BankStatementLine.updateMany(
    { statementId: statement._id },
    { $set: { matchStatus: 'UNMATCHED', matchedRefs: [], matchedTotalMinor: 0 } }
  );

  statement.status = 'REVERSED';
  statement.reversedBy = new Types.ObjectId(actor.id);
  statement.reversedAt = new Date();
  statement.reversalReason = reason.trim();
  await statement.save();

  await recordAuditLog({
    companyId: book.companyId,
    bookId: book._id as Types.ObjectId,
    entityType: 'BankStatement',
    entityId: statementId,
    action: 'RECONCILIATION_REVERSED',
    actor,
    after: { reason: reason.trim() },
  });

  return statement;
}

