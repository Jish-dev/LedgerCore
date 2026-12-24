import { Types } from 'mongoose';
import { AuthUserContext } from '../middleware/auth';
import { Account, IAccount } from '../models/Account';
import { AccountingBook } from '../models/AccountingBook';
import { JournalEntry } from '../models/JournalEntry';
import {
  AccountClassification,
  CLASSIFICATION_NORMAL_BALANCE,
  NormalBalance,
  POSTED_LEDGER_STATUSES,
} from '../types/accounting';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors';
import { recordAuditLog } from './auditService';

export interface AccountWithBalance {
  _id: string;
  code: string;
  name: string;
  classification: AccountClassification;
  accountType: string;
  parentId: string | null;
  normalBalance: NormalBalance;
  description?: string;
  currencyCode?: string;
  isActive: boolean;
  isPosting: boolean;
  isSystem: boolean;
  isContra: boolean;
  level: number;
  cashFlowCategory?: string;
  debitTotalMinor: number;
  creditTotalMinor: number;
  balanceMinor: number;
  children?: AccountWithBalance[];
}

export async function getBookOrThrow(companyId: string) {
  const book = await AccountingBook.findOne({ companyId, status: 'ACTIVE' });
  if (!book) {
    throw new NotFoundError('No accounting book initialized for this company');
  }
  return book;
}

export async function getAccountBalancesMap(
  bookId: Types.ObjectId | string,
  options?: { asOfDate?: Date; branchId?: string }
): Promise<Map<string, { debitMinor: number; creditMinor: number }>> {
  const match: Record<string, unknown> = {
    bookId: new Types.ObjectId(bookId),
    status: { $in: POSTED_LEDGER_STATUSES },
  };
  if (options?.asOfDate) {
    match.journalDate = { $lte: options.asOfDate };
  }
  if (options?.branchId) {
    match.branchId = new Types.ObjectId(options.branchId);
  }

  const agg = await JournalEntry.aggregate([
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
  for (const row of agg) {
    map.set(String(row._id), {
      debitMinor: row.debitMinor || 0,
      creditMinor: row.creditMinor || 0,
    });
  }
  return map;
}

export function computeSignedBalance(
  normalBalance: NormalBalance,
  debitMinor: number,
  creditMinor: number
): number {
  return normalBalance === 'DEBIT' ? debitMinor - creditMinor : creditMinor - debitMinor;
}

export async function listAccountsWithBalances(
  companyId: string,
  filters?: {
    search?: string;
    classification?: AccountClassification;
    isActive?: boolean;
    isPosting?: boolean;
    asOfDate?: Date;
    branchId?: string;
  }
): Promise<{ flat: AccountWithBalance[]; tree: AccountWithBalance[] }> {
  const book = await getBookOrThrow(companyId);

  const query: Record<string, unknown> = { bookId: book._id };
  if (filters?.classification) query.classification = filters.classification;
  if (typeof filters?.isActive === 'boolean') query.isActive = filters.isActive;
  if (typeof filters?.isPosting === 'boolean') query.isPosting = filters.isPosting;

  const allAccounts = await Account.find({ bookId: book._id }).sort({ code: 1 }).lean();
  const balancesMap = await getAccountBalancesMap(book._id as Types.ObjectId, {
    asOfDate: filters?.asOfDate,
    branchId: filters?.branchId,
  });

  const mappedAll: AccountWithBalance[] = allAccounts.map((acc) => {
    const bal = balancesMap.get(String(acc._id)) || { debitMinor: 0, creditMinor: 0 };
    return {
      _id: String(acc._id),
      code: acc.code,
      name: acc.name,
      classification: acc.classification,
      accountType: acc.accountType,
      parentId: acc.parentId ? String(acc.parentId) : null,
      normalBalance: acc.normalBalance,
      description: acc.description,
      currencyCode: acc.currencyCode,
      isActive: acc.isActive,
      isPosting: acc.isPosting,
      isSystem: acc.isSystem,
      isContra: acc.isContra,
      level: acc.level,
      cashFlowCategory: acc.cashFlowCategory,
      debitTotalMinor: bal.debitMinor,
      creditTotalMinor: bal.creditMinor,
      balanceMinor: computeSignedBalance(acc.normalBalance, bal.debitMinor, bal.creditMinor),
    };
  });

  // Roll up group balances in tree
  const byId = new Map<string, AccountWithBalance>();
  for (const item of mappedAll) {
    byId.set(item._id, { ...item, children: [] });
  }

  const roots: AccountWithBalance[] = [];
  for (const node of byId.values()) {
    if (node.parentId && byId.has(node.parentId)) {
      byId.get(node.parentId)!.children!.push(node);
    } else {
      roots.push(node);
    }
  }

  const rollup = (node: AccountWithBalance): { dr: number; cr: number } => {
    let dr = node.debitTotalMinor;
    let cr = node.creditTotalMinor;
    for (const child of node.children || []) {
      const childTotals = rollup(child);
      dr += childTotals.dr;
      cr += childTotals.cr;
    }
    if (!node.isPosting) {
      node.debitTotalMinor = dr;
      node.creditTotalMinor = cr;
      node.balanceMinor = computeSignedBalance(node.normalBalance, dr, cr);
    }
    return { dr, cr };
  };
  for (const r of roots) rollup(r);

  // Sync rolled-up values back to flat list
  const rolledFlat = mappedAll.map((item) => {
    const node = byId.get(item._id)!;
    return {
      ...item,
      debitTotalMinor: node.debitTotalMinor,
      creditTotalMinor: node.creditTotalMinor,
      balanceMinor: node.balanceMinor,
    };
  });

  const searchLower = filters?.search?.trim().toLowerCase();
  const filteredFlat = rolledFlat.filter((acc) => {
    if (filters?.classification && acc.classification !== filters.classification) return false;
    if (typeof filters?.isActive === 'boolean' && acc.isActive !== filters.isActive) return false;
    if (typeof filters?.isPosting === 'boolean' && acc.isPosting !== filters.isPosting) return false;
    if (searchLower) {
      const hit =
        acc.code.toLowerCase().includes(searchLower) ||
        acc.name.toLowerCase().includes(searchLower) ||
        acc.accountType.toLowerCase().includes(searchLower);
      if (!hit) return false;
    }
    return true;
  });

  return { flat: filteredFlat, tree: roots };
}

async function assertNoCircularParent(
  bookId: Types.ObjectId,
  accountId: string | null,
  candidateParentId: string | null | undefined
): Promise<{ parent: IAccount | null; level: number }> {
  if (!candidateParentId) {
    return { parent: null, level: 0 };
  }
  if (accountId && String(candidateParentId) === String(accountId)) {
    throw new BadRequestError('Account cannot be its own parent');
  }

  const parent = await Account.findOne({ _id: candidateParentId, bookId });
  if (!parent) {
    throw new NotFoundError('Parent account not found in this accounting book');
  }
  if (parent.isPosting) {
    throw new BadRequestError('Parent account must be a non-posting group/header account');
  }

  let cursor: IAccount | null = parent;
  let depth = 1;
  const visited = new Set<string>([String(parent._id)]);
  while (cursor && cursor.parentId) {
    if (accountId && String(cursor.parentId) === String(accountId)) {
      throw new BadRequestError('Circular account hierarchy detected');
    }
    if (visited.has(String(cursor.parentId))) {
      throw new BadRequestError('Corrupted circular parent chain detected');
    }
    visited.add(String(cursor.parentId));
    cursor = await Account.findOne({ _id: cursor.parentId, bookId });
    depth += 1;
    if (depth > 15) {
      throw new BadRequestError('Account hierarchy depth exceeds limit');
    }
  }

  return { parent, level: depth };
}

export async function createAccount(
  actor: AuthUserContext,
  input: {
    code: string;
    name: string;
    classification: AccountClassification;
    accountType: string;
    parentId?: string | null;
    normalBalance?: NormalBalance;
    description?: string;
    currencyCode?: string;
    isPosting: boolean;
    isContra?: boolean;
    cashFlowCategory?: 'OPERATING' | 'INVESTING' | 'FINANCING' | 'NONE';
  }
): Promise<IAccount> {
  const book = await getBookOrThrow(actor.companyId);
  const code = input.code.trim().toUpperCase();

  const dup = await Account.findOne({ bookId: book._id, code });
  if (dup) {
    throw new ConflictError(`Account code "${code}" already exists in this accounting book`);
  }

  const { parent, level } = await assertNoCircularParent(
    book._id as Types.ObjectId,
    null,
    input.parentId
  );
  if (parent && parent.classification !== input.classification) {
    throw new BadRequestError(
      `Child account classification (${input.classification}) must match parent classification (${parent.classification})`
    );
  }

  const normalBalance =
    input.normalBalance || CLASSIFICATION_NORMAL_BALANCE[input.classification];

  const account = await Account.create({
    companyId: book.companyId,
    bookId: book._id,
    code,
    name: input.name.trim(),
    classification: input.classification,
    accountType: input.accountType.trim(),
    parentId: parent ? parent._id : null,
    normalBalance,
    description: input.description?.trim(),
    currencyCode: (input.currencyCode || book.baseCurrency).toUpperCase(),
    isActive: true,
    isPosting: input.isPosting,
    isSystem: false,
    isContra: Boolean(input.isContra),
    level,
    cashFlowCategory: input.cashFlowCategory || (input.isPosting ? 'OPERATING' : 'NONE'),
    createdBy: actor.id,
    updatedBy: actor.id,
  });

  await recordAuditLog({
    companyId: book.companyId,
    bookId: book._id as Types.ObjectId,
    entityType: 'Account',
    entityId: String(account._id),
    action: 'ACCOUNT_CREATED',
    actor,
    after: { code: account.code, name: account.name, classification: account.classification, isPosting: account.isPosting },
  });

  return account;
}

export async function updateAccount(
  actor: AuthUserContext,
  accountId: string,
  input: {
    name?: string;
    accountType?: string;
    parentId?: string | null;
    description?: string;
    isActive?: boolean;
    isPosting?: boolean;
    cashFlowCategory?: 'OPERATING' | 'INVESTING' | 'FINANCING' | 'NONE';
  }
): Promise<IAccount> {
  const book = await getBookOrThrow(actor.companyId);
  const account = await Account.findOne({ _id: accountId, bookId: book._id });
  if (!account) {
    throw new NotFoundError('Account not found');
  }

  const before = {
    name: account.name,
    isActive: account.isActive,
    isPosting: account.isPosting,
    parentId: account.parentId ? String(account.parentId) : null,
  };

  if (account.isSystem) {
    if (typeof input.isPosting === 'boolean' && input.isPosting !== account.isPosting) {
      throw new ForbiddenError('Cannot change posting eligibility of a system-controlled account');
    }
    if (input.isActive === false) {
      throw new ForbiddenError('Cannot deactivate a core system-controlled account');
    }
  }

  if (typeof input.isPosting === 'boolean' && input.isPosting !== account.isPosting) {
    const hasChildren = await Account.exists({ bookId: book._id, parentId: account._id });
    if (hasChildren && input.isPosting) {
      throw new BadRequestError('Cannot mark a parent account with sub-accounts as a posting account');
    }
    const hasTx = await JournalEntry.exists({ bookId: book._id, 'lines.accountId': account._id });
    if (hasTx) {
      throw new BadRequestError('Cannot change posting eligibility for an account with journal transactions');
    }
    account.isPosting = input.isPosting;
  }

  if (input.parentId !== undefined) {
    const { parent, level } = await assertNoCircularParent(
      book._id as Types.ObjectId,
      String(account._id),
      input.parentId
    );
    if (parent && parent.classification !== account.classification) {
      throw new BadRequestError('Parent account classification must match');
    }
    account.parentId = parent ? (parent._id as Types.ObjectId) : null;
    account.level = level;
  }

  if (input.name !== undefined) account.name = input.name.trim();
  if (input.accountType !== undefined) account.accountType = input.accountType.trim();
  if (input.description !== undefined) account.description = input.description.trim();
  if (typeof input.isActive === 'boolean') account.isActive = input.isActive;
  if (input.cashFlowCategory !== undefined) account.cashFlowCategory = input.cashFlowCategory;
  account.updatedBy = new Types.ObjectId(actor.id);

  await account.save();

  await recordAuditLog({
    companyId: book.companyId,
    bookId: book._id as Types.ObjectId,
    entityType: 'Account',
    entityId: String(account._id),
    action: 'ACCOUNT_UPDATED',
    actor,
    before,
    after: {
      name: account.name,
      isActive: account.isActive,
      isPosting: account.isPosting,
      parentId: account.parentId ? String(account.parentId) : null,
    },
  });

  return account;
}

export async function deleteAccount(actor: AuthUserContext, accountId: string): Promise<void> {
  const book = await getBookOrThrow(actor.companyId);
  const account = await Account.findOne({ _id: accountId, bookId: book._id });
  if (!account) {
    throw new NotFoundError('Account not found');
  }
  if (account.isSystem) {
    throw new ForbiddenError('System-controlled accounts cannot be deleted');
  }
  const hasChildren = await Account.exists({ bookId: book._id, parentId: account._id });
  if (hasChildren) {
    throw new BadRequestError('Cannot delete an account group that has child accounts');
  }
  const hasJournals = await JournalEntry.exists({ bookId: book._id, 'lines.accountId': account._id });
  if (hasJournals) {
    throw new BadRequestError(
      'Cannot delete an account with journal history; deactivate it instead'
    );
  }

  await Account.deleteOne({ _id: account._id });

  await recordAuditLog({
    companyId: book.companyId,
    bookId: book._id as Types.ObjectId,
    entityType: 'Account',
    entityId: String(account._id),
    action: 'ACCOUNT_DELETED',
    actor,
    before: { code: account.code, name: account.name },
  });
}

export async function getAccountLedgerHistory(
  companyId: string,
  accountId: string,
  options?: { fromDate?: Date; toDate?: Date; branchId?: string }
) {
  const book = await getBookOrThrow(companyId);
  const account = await Account.findOne({ _id: accountId, bookId: book._id }).lean();
  if (!account) {
    throw new NotFoundError('Account not found');
  }

  const baseMatch: Record<string, unknown> = {
    bookId: book._id,
    status: { $in: POSTED_LEDGER_STATUSES },
    'lines.accountId': account._id,
  };
  if (options?.branchId) {
    baseMatch.branchId = new Types.ObjectId(options.branchId);
  }

  // Opening balance prior to fromDate
  let openingBalanceMinor = 0;
  if (options?.fromDate) {
    const preMatch = { ...baseMatch, journalDate: { $lt: options.fromDate } };
    const preAgg = await JournalEntry.aggregate([
      { $match: preMatch },
      { $unwind: '$lines' },
      { $match: { 'lines.accountId': account._id } },
      {
        $group: {
          _id: null,
          debitMinor: { $sum: '$lines.debitMinor' },
          creditMinor: { $sum: '$lines.creditMinor' },
        },
      },
    ]);
    if (preAgg.length > 0) {
      openingBalanceMinor = computeSignedBalance(
        account.normalBalance,
        preAgg[0].debitMinor,
        preAgg[0].creditMinor
      );
    }
  }

  const txMatch = { ...baseMatch };
  if (options?.fromDate || options?.toDate) {
    const dateRange: Record<string, Date> = {};
    if (options.fromDate) dateRange.$gte = options.fromDate;
    if (options.toDate) dateRange.$lte = options.toDate;
    txMatch.journalDate = dateRange;
  }

  const journals = await JournalEntry.find(txMatch)
    .sort({ journalDate: 1, postedAt: 1, journalNumber: 1 })
    .lean();

  let runningMinor = openingBalanceMinor;
  const transactions: Array<{
    journalId: string;
    journalNumber: string;
    journalDate: Date;
    sourceModule: string;
    referenceNumber?: string;
    description: string;
    narration?: string;
    debitMinor: number;
    creditMinor: number;
    runningBalanceMinor: number;
  }> = [];

  for (const j of journals) {
    for (const line of j.lines) {
      if (String(line.accountId) !== String(account._id)) continue;
      const delta = computeSignedBalance(account.normalBalance, line.debitMinor, line.creditMinor);
      runningMinor += delta;
      transactions.push({
        journalId: String(j._id),
        journalNumber: j.journalNumber,
        journalDate: j.journalDate,
        sourceModule: j.sourceModule,
        referenceNumber: j.referenceNumber,
        description: j.description,
        narration: line.narration,
        debitMinor: line.debitMinor,
        creditMinor: line.creditMinor,
        runningBalanceMinor: runningMinor,
      });
    }
  }

  return {
    account,
    openingBalanceMinor,
    closingBalanceMinor: runningMinor,
    transactions,
  };
}

export async function importCoaAccounts(
  actor: AuthUserContext,
  rows: Array<{
    code: string;
    name: string;
    classification: AccountClassification;
    accountType: string;
    parentCode?: string;
    normalBalance?: NormalBalance;
    isPosting?: boolean;
    description?: string;
  }>
) {
  const book = await getBookOrThrow(actor.companyId);
  const created: string[] = [];
  const skipped: Array<{ code: string; reason: string }> = [];

  for (const row of rows) {
    const code = row.code.trim().toUpperCase();
    const existing = await Account.findOne({ bookId: book._id, code });
    if (existing) {
      skipped.push({ code, reason: 'Duplicate account code' });
      continue;
    }
    let parentId: string | null = null;
    if (row.parentCode) {
      const parent = await Account.findOne({
        bookId: book._id,
        code: row.parentCode.trim().toUpperCase(),
      });
      if (!parent) {
        skipped.push({ code, reason: `Parent code "${row.parentCode}" not found` });
        continue;
      }
      parentId = String(parent._id);
    }

    const acc = await createAccount(actor, {
      code,
      name: row.name,
      classification: row.classification,
      accountType: row.accountType || row.classification,
      parentId,
      normalBalance: row.normalBalance,
      isPosting: row.isPosting ?? true,
      description: row.description,
    });
    created.push(acc.code);
  }

  return { createdCount: created.length, created, skipped };
}

