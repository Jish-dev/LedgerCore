import { Types } from 'mongoose';
import { runInTransaction } from '../config/db';
import { AuthUserContext } from '../middleware/auth';
import { Account } from '../models/Account';
import { AccountingBook } from '../models/AccountingBook';
import { AccountingPeriod } from '../models/AccountingPeriod';
import { CutoverSession, ICutoverRow } from '../models/CutoverSession';
import { Customer, InventoryItem, PurchaseBill, SalesInvoice, Supplier } from '../models/ErpEntities';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/errors';
import { toMinorUnits } from '../utils/money';
import { createJournalInSession } from './accountingEngine';
import { recordAuditLog } from './auditService';
import { getBookOrThrow } from './coaService';

export function getCutoverTemplateCsv(): string {
  return [
    'legacyCode,legacyName,category,subledgerEntityName,targetAccountCode,debit,credit,reference,dueDate,notes',
    'OLD-101,Legacy Cash Box,CASH_BANK,,1110,5000.00,0.00,OP-CASH,,Opening petty cash',
    'OLD-102,Legacy Checking,CASH_BANK,,1120,25000.00,0.00,OP-BANK,,Opening operating bank',
    'OLD-120,Legacy AR - Acme,CUSTOMER_AR,Acme Corp,1130,8000.00,0.00,OP-INV-001,2026-12-31,Open customer receivable',
    'OLD-201,Legacy AP - Global Supply,SUPPLIER_AP,Global Supply Co,2110,0.00,6000.00,OP-BILL-001,2026-12-20,Open supplier payable',
    'OLD-301,Owner Equity,CAPITAL_RETAINED,,3100,0.00,32000.00,OP-EQ,,Opening share capital',
  ].join('\n');
}

export async function prepareCutoverSession(
  actor: AuthUserContext,
  input: { branchId: string; cutoverDate: Date }
) {
  const book = await getBookOrThrow(actor.companyId);
  if (book.cutoverCompleted) {
    throw new ConflictError('Opening balance cutover has already been completed for this book');
  }

  const cutoverDate = new Date(input.cutoverDate);
  if (Number.isNaN(cutoverDate.getTime())) {
    throw new BadRequestError('Invalid cutover date');
  }

  const period = await AccountingPeriod.findOne({
    bookId: book._id,
    startDate: { $lte: cutoverDate },
    endDate: { $gte: cutoverDate },
  });
  if (!period || period.status !== 'OPEN') {
    throw new BadRequestError('Cutover date must fall inside an OPEN accounting period');
  }

  const sessionDoc = await CutoverSession.create({
    companyId: book.companyId,
    branchId: input.branchId,
    bookId: book._id,
    cutoverDate,
    stage: 1,
    status: 'PREPARED',
    createdBy: actor.id,
  });

  return sessionDoc;
}

export async function uploadCutoverRows(
  actor: AuthUserContext,
  sessionId: string,
  payload: {
    csvText?: string;
    rows?: Array<{
      legacyCode: string;
      legacyName: string;
      category?: ICutoverRow['category'];
      subledgerEntityName?: string;
      targetAccountCode?: string;
      targetAccountId?: string;
      debit?: string | number;
      credit?: string | number;
      debitMinor?: number;
      creditMinor?: number;
      reference?: string;
      dueDate?: string;
      notes?: string;
    }>;
  }
) {
  const book = await getBookOrThrow(actor.companyId);
  const cutover = await CutoverSession.findOne({ _id: sessionId, bookId: book._id });
  if (!cutover) throw new NotFoundError('Cutover session not found');
  if (cutover.status === 'POSTED' || cutover.status === 'COMPLETED') {
    throw new BadRequestError('Cannot modify a posted/completed cutover session');
  }

  let rawRows = payload.rows || [];
  if (payload.csvText) {
    const lines = payload.csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) throw new BadRequestError('CSV must have headers and at least one row');
    const headers = lines[0].split(',').map((h) => h.trim());
    rawRows = lines.slice(1).map((line) => {
      const cols = line.split(',').map((c) => c.trim());
      const obj: Record<string, string> = {};
      headers.forEach((h, idx) => {
        obj[h] = cols[idx] || '';
      });
      return {
        legacyCode: obj.legacyCode || '',
        legacyName: obj.legacyName || '',
        category: (obj.category as ICutoverRow['category']) || 'ACCOUNT',
        subledgerEntityName: obj.subledgerEntityName || undefined,
        targetAccountCode: obj.targetAccountCode || undefined,
        debit: obj.debit || '0',
        credit: obj.credit || '0',
        reference: obj.reference || undefined,
        dueDate: obj.dueDate || undefined,
        notes: obj.notes || undefined,
      };
    });
  }

  const accounts = await Account.find({ bookId: book._id }).lean();
  const byCode = new Map(accounts.map((a) => [a.code.toUpperCase(), a]));

  const parsedRows: ICutoverRow[] = rawRows.map((r, idx) => {
    const debitMinor =
      typeof r.debitMinor === 'number'
        ? r.debitMinor
        : toMinorUnits(r.debit ?? 0, book.currencyPrecision);
    const creditMinor =
      typeof r.creditMinor === 'number'
        ? r.creditMinor
        : toMinorUnits(r.credit ?? 0, book.currencyPrecision);

    const matchedAcc = r.targetAccountCode
      ? byCode.get(r.targetAccountCode.trim().toUpperCase())
      : undefined;

    return {
      rowIndex: idx + 1,
      legacyCode: String(r.legacyCode || `ROW-${idx + 1}`).trim(),
      legacyName: String(r.legacyName || '').trim(),
      category: r.category || 'ACCOUNT',
      subledgerEntityName: r.subledgerEntityName?.trim(),
      targetAccountId: r.targetAccountId
        ? new Types.ObjectId(r.targetAccountId)
        : matchedAcc
        ? (matchedAcc._id as Types.ObjectId)
        : null,
      targetAccountCode: r.targetAccountCode?.trim().toUpperCase() || matchedAcc?.code,
      debitMinor,
      creditMinor,
      reference: r.reference?.trim(),
      dueDate: r.dueDate ? new Date(r.dueDate) : undefined,
      notes: r.notes?.trim(),
      errors: [],
    };
  });

  cutover.rows = parsedRows;
  cutover.stage = 3;
  cutover.status = 'UPLOADED';
  await cutover.save();
  return cutover;
}

export async function mapCutoverAccounts(
  actor: AuthUserContext,
  sessionId: string,
  mappings: Array<{ rowIndex: number; targetAccountId: string }>
) {
  const book = await getBookOrThrow(actor.companyId);
  const cutover = await CutoverSession.findOne({ _id: sessionId, bookId: book._id });
  if (!cutover) throw new NotFoundError('Cutover session not found');

  const accounts = await Account.find({ bookId: book._id }).lean();
  const accMap = new Map(accounts.map((a) => [String(a._id), a]));

  const mapByRow = new Map(mappings.map((m) => [m.rowIndex, m.targetAccountId]));
  for (const row of cutover.rows) {
    const aid = mapByRow.get(row.rowIndex);
    if (aid) {
      const acc = accMap.get(aid);
      row.targetAccountId = new Types.ObjectId(aid);
      row.targetAccountCode = acc?.code;
    }
  }

  cutover.stage = 4;
  cutover.status = 'MAPPED';
  await cutover.save();
  return cutover;
}

export async function validateCutoverSession(actor: AuthUserContext, sessionId: string) {
  const book = await getBookOrThrow(actor.companyId);
  const cutover = await CutoverSession.findOne({ _id: sessionId, bookId: book._id });
  if (!cutover) throw new NotFoundError('Cutover session not found');

  const accounts = await Account.find({ bookId: book._id }).lean();
  const accById = new Map(accounts.map((a) => [String(a._id), a]));
  const seenKeys = new Set<string>();
  const globalErrors: string[] = [];

  if (book.cutoverCompleted) {
    globalErrors.push('Book cutover has already been finalized');
  }
  if (cutover.rows.length === 0) {
    globalErrors.push('No opening balance rows uploaded');
  }

  let totalDebitMinor = 0;
  let totalCreditMinor = 0;

  for (const row of cutover.rows) {
    const errs: string[] = [];
    const dedupeKey = `${row.legacyCode}|${row.reference || ''}`.toLowerCase();
    if (seenKeys.has(dedupeKey)) {
      errs.push(`Duplicate record detected for legacyCode "${row.legacyCode}" and reference "${row.reference || ''}"`);
    }
    seenKeys.add(dedupeKey);

    if (!row.targetAccountId) {
      errs.push('Missing target account mapping');
    } else {
      const acc = accById.get(String(row.targetAccountId));
      if (!acc) {
        errs.push('Mapped target account does not belong to this accounting book');
      } else {
        if (!acc.isActive) errs.push(`Mapped account ${acc.code} is inactive`);
        if (!acc.isPosting) errs.push(`Mapped account ${acc.code} is a non-posting group account`);
      }
    }

    if (row.debitMinor < 0 || row.creditMinor < 0) {
      errs.push('Negative debit or credit amounts are not allowed');
    }
    if (row.debitMinor > 0 && row.creditMinor > 0) {
      errs.push('Row cannot have both positive debit and credit');
    }
    if (row.debitMinor === 0 && row.creditMinor === 0) {
      errs.push('Row must have either a debit or credit amount > 0');
    }

    row.errors = errs;
    if (errs.length > 0) {
      globalErrors.push(`Row ${row.rowIndex} (${row.legacyCode}): ${errs.join('; ')}`);
    }

    totalDebitMinor += row.debitMinor;
    totalCreditMinor += row.creditMinor;
  }

  const isBalanced = totalDebitMinor === totalCreditMinor && totalDebitMinor > 0;
  if (!isBalanced) {
    globalErrors.push(
      `Opening balances are unbalanced: Total Debit (${totalDebitMinor}) != Total Credit (${totalCreditMinor})`
    );
  }

  cutover.totalDebitMinor = totalDebitMinor;
  cutover.totalCreditMinor = totalCreditMinor;
  cutover.isBalanced = isBalanced;
  cutover.validationErrors = globalErrors;
  cutover.stage = globalErrors.length === 0 ? 6 : 5;
  cutover.status = globalErrors.length === 0 ? 'VALIDATED' : 'FAILED';
  await cutover.save();

  return cutover;
}

export async function approveCutoverSession(actor: AuthUserContext, sessionId: string) {
  const book = await getBookOrThrow(actor.companyId);
  const cutover = await CutoverSession.findOne({ _id: sessionId, bookId: book._id });
  if (!cutover) throw new NotFoundError('Cutover session not found');

  if (cutover.status !== 'VALIDATED' || cutover.validationErrors.length > 0 || !cutover.isBalanced) {
    throw new BadRequestError('Cutover session must pass validation and balance before approval');
  }

  cutover.status = 'APPROVED';
  cutover.stage = 7;
  cutover.approvedBy = new Types.ObjectId(actor.id);
  cutover.approvedAt = new Date();
  await cutover.save();

  await recordAuditLog({
    companyId: book.companyId,
    bookId: book._id as Types.ObjectId,
    entityType: 'CutoverSession',
    entityId: String(cutover._id),
    action: 'CUTOVER_APPROVED',
    actor,
    after: { totalDebitMinor: cutover.totalDebitMinor, rowCount: cutover.rows.length },
  });

  return cutover;
}

export async function postAndCompleteCutover(actor: AuthUserContext, sessionId: string) {
  return runInTransaction(async (session) => {
    const book = await AccountingBook.findOne({ companyId: actor.companyId, status: 'ACTIVE' }).session(
      session
    );
    if (!book) throw new NotFoundError('Accounting book not found');
    if (book.cutoverCompleted) {
      throw new ConflictError('Cutover opening balances have already been posted for this book');
    }

    const cutover = await CutoverSession.findOne({ _id: sessionId, bookId: book._id }).session(
      session
    );
    if (!cutover) throw new NotFoundError('Cutover session not found');
    if (cutover.status !== 'APPROVED') {
      throw new BadRequestError('Cutover session must be APPROVED before posting');
    }
    if (!cutover.isBalanced || cutover.validationErrors.length > 0) {
      throw new BadRequestError('Cannot post an unbalanced or invalid cutover migration');
    }

    // Post single balanced Opening Balance Journal via central engine (prevents double-counting)
    const journalLines = cutover.rows.map((r) => ({
      accountId: String(r.targetAccountId!),
      narration: `Opening Balance: ${r.legacyCode} - ${r.legacyName}${r.subledgerEntityName ? ` (${r.subledgerEntityName})` : ''}`,
      debitMinor: r.debitMinor,
      creditMinor: r.creditMinor,
    }));

    const openingJournal = await createJournalInSession(
      actor,
      {
        branchId: String(cutover.branchId),
        journalDate: cutover.cutoverDate,
        sourceModule: 'OPENING_BALANCE',
        sourceTransactionId: String(cutover._id),
        idempotencyKey: `CUTOVER_OPENING:${String(book._id)}`,
        referenceNumber: `CUTOVER-${cutover.cutoverDate.toISOString().slice(0, 10)}`,
        description: `Opening Balance Cutover Migration (${cutover.rows.length} lines)`,
        lines: journalLines,
        action: 'POST',
      },
      session
    );

    // Create subledger open items (AR/AP/Inventory) linked to the same openingJournal WITHOUT posting duplicate journals!
    for (const row of cutover.rows) {
      if (row.category === 'CUSTOMER_AR' && row.debitMinor > 0) {
        const custName = row.subledgerEntityName || row.legacyName;
        let customer = await Customer.findOne({ companyId: book.companyId, name: custName }).session(
          session
        );
        if (!customer) {
          const [createdCust] = await Customer.create(
            [
              {
                companyId: book.companyId,
                code: `CUT-C-${row.rowIndex}`,
                name: custName,
                isActive: true,
              },
            ],
            session ? { session } : undefined
          );
          customer = createdCust;
        }
        await SalesInvoice.create(
          [
            {
              companyId: book.companyId,
              branchId: cutover.branchId,
              invoiceNumber: row.reference || `OP-AR-${row.rowIndex}`,
              customerId: customer._id,
              customerName: customer.name,
              invoiceDate: cutover.cutoverDate,
              dueDate: row.dueDate || cutover.cutoverDate,
              lines: [
                {
                  description: `Opening AR Balance (${row.legacyCode})`,
                  qty: 1,
                  unitPriceMinor: row.debitMinor,
                  unitCostMinor: 0,
                  taxRatePercent: 0,
                  lineNetMinor: row.debitMinor,
                  lineTaxMinor: 0,
                },
              ],
              subtotalMinor: row.debitMinor,
              taxMinor: 0,
              totalMinor: row.debitMinor,
              paidMinor: 0,
              status: 'POSTED',
              journalId: openingJournal._id,
              accountingStatus: 'POSTED',
              createdBy: actor.id,
            },
          ],
          session ? { session } : undefined
        );
      } else if (row.category === 'SUPPLIER_AP' && row.creditMinor > 0) {
        const supName = row.subledgerEntityName || row.legacyName;
        let supplier = await Supplier.findOne({ companyId: book.companyId, name: supName }).session(
          session
        );
        if (!supplier) {
          const [createdSup] = await Supplier.create(
            [
              {
                companyId: book.companyId,
                code: `CUT-S-${row.rowIndex}`,
                name: supName,
                isActive: true,
              },
            ],
            session ? { session } : undefined
          );
          supplier = createdSup;
        }
        await PurchaseBill.create(
          [
            {
              companyId: book.companyId,
              branchId: cutover.branchId,
              billNumber: row.reference || `OP-AP-${row.rowIndex}`,
              supplierId: supplier._id,
              supplierName: supplier.name,
              billDate: cutover.cutoverDate,
              dueDate: row.dueDate || cutover.cutoverDate,
              lines: [
                {
                  description: `Opening AP Balance (${row.legacyCode})`,
                  qty: 1,
                  unitCostMinor: row.creditMinor,
                  taxRatePercent: 0,
                  lineNetMinor: row.creditMinor,
                  lineTaxMinor: 0,
                  postToInventory: false,
                },
              ],
              subtotalMinor: row.creditMinor,
              taxMinor: 0,
              totalMinor: row.creditMinor,
              paidMinor: 0,
              status: 'POSTED',
              journalId: openingJournal._id,
              accountingStatus: 'POSTED',
              createdBy: actor.id,
            },
          ],
          session ? { session } : undefined
        );
      } else if (row.category === 'INVENTORY' && row.debitMinor > 0) {
        await InventoryItem.create(
          [
            {
              companyId: book.companyId,
              sku: row.legacyCode,
              name: row.subledgerEntityName || row.legacyName,
              unitCostMinor: row.debitMinor,
              unitPriceMinor: row.debitMinor,
              quantityOnHand: 1,
              isActive: true,
            },
          ],
          session ? { session } : undefined
        );
      }
    }

    const now = new Date();
    cutover.status = 'COMPLETED';
    cutover.stage = 9;
    cutover.postedBy = new Types.ObjectId(actor.id);
    cutover.postedAt = now;
    cutover.openingJournalId = openingJournal._id as Types.ObjectId;
    await cutover.save({ session: session || undefined });

    book.cutoverCompleted = true;
    book.cutoverDate = cutover.cutoverDate;
    book.updatedBy = new Types.ObjectId(actor.id);
    await book.save({ session: session || undefined });

    await recordAuditLog({
      companyId: book.companyId,
      bookId: book._id as Types.ObjectId,
      entityType: 'CutoverSession',
      entityId: String(cutover._id),
      action: 'CUTOVER_COMPLETED',
      actor,
      after: {
        openingJournalNumber: openingJournal.journalNumber,
        totalDebitMinor: cutover.totalDebitMinor,
      },
      session,
    });

    return { cutover, openingJournal };
  });
}

