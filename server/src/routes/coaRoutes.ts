import { Router } from 'express';
import { z } from 'zod';
import {
  AuthenticatedRequest,
  requireAuth,
  requirePermission,
} from '../middleware/auth';
import {
  createAccount,
  deleteAccount,
  getAccountLedgerHistory,
  importCoaAccounts,
  listAccountsWithBalances,
  updateAccount,
} from '../services/coaService';
import { generateCsvString } from '../services/exportService';
import { ACCOUNT_CLASSIFICATIONS, NORMAL_BALANCES } from '../types/accounting';
import { fromMinorUnits } from '../utils/money';

const router = Router();
router.use(requireAuth);

router.get('/accounts', requirePermission('COA_VIEW'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const search = req.query.search ? String(req.query.search) : undefined;
    const classification = req.query.classification
      ? (String(req.query.classification) as (typeof ACCOUNT_CLASSIFICATIONS)[number])
      : undefined;
    const isActive =
      req.query.isActive !== undefined ? req.query.isActive === 'true' : undefined;
    const isPosting =
      req.query.isPosting !== undefined ? req.query.isPosting === 'true' : undefined;
    const branchId = req.query.branchId ? String(req.query.branchId) : undefined;

    const result = await listAccountsWithBalances(req.user!.companyId, {
      search,
      classification,
      isActive,
      isPosting,
      branchId,
    });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

router.get('/accounts/export', requirePermission('COA_VIEW'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const { flat } = await listAccountsWithBalances(req.user!.companyId);
    const headers = ['Code', 'Name', 'Classification', 'AccountType', 'NormalBalance', 'Posting', 'Active', 'Balance'];
    const rows = flat.map((a) => [
      a.code,
      a.name,
      a.classification,
      a.accountType,
      a.normalBalance,
      a.isPosting ? 'Yes' : 'No',
      a.isActive ? 'Active' : 'Inactive',
      fromMinorUnits(a.balanceMinor, 2),
    ]);
    const csv = generateCsvString(headers, rows);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="chart-of-accounts.csv"');
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

const createAccountSchema = z.object({
  code: z.string().min(2).max(20),
  name: z.string().min(2).max(120),
  classification: z.enum(ACCOUNT_CLASSIFICATIONS),
  accountType: z.string().min(2).max(60),
  parentId: z.string().nullable().optional(),
  normalBalance: z.enum(NORMAL_BALANCES).optional(),
  description: z.string().optional(),
  currencyCode: z.string().optional(),
  isPosting: z.boolean().default(true),
  isContra: z.boolean().optional(),
  cashFlowCategory: z.enum(['OPERATING', 'INVESTING', 'FINANCING', 'NONE']).optional(),
});

router.post('/accounts', requirePermission('COA_MANAGE'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = createAccountSchema.parse(req.body);
    const account = await createAccount(req.user!, parsed);
    res.status(201).json({ success: true, data: account });
  } catch (err) {
    next(err);
  }
});

const updateAccountSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  accountType: z.string().min(2).max(60).optional(),
  parentId: z.string().nullable().optional(),
  description: z.string().optional(),
  isActive: z.boolean().optional(),
  isPosting: z.boolean().optional(),
  cashFlowCategory: z.enum(['OPERATING', 'INVESTING', 'FINANCING', 'NONE']).optional(),
});

router.put('/accounts/:id', requirePermission('COA_MANAGE'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = updateAccountSchema.parse(req.body);
    const account = await updateAccount(req.user!, String(req.params.id), parsed);
    res.json({ success: true, data: account });
  } catch (err) {
    next(err);
  }
});

router.delete('/accounts/:id', requirePermission('COA_MANAGE'), async (req: AuthenticatedRequest, res, next) => {
  try {
    await deleteAccount(req.user!, String(req.params.id));
    res.json({ success: true, message: 'Account deleted' });
  } catch (err) {
    next(err);
  }
});

router.get('/accounts/:id/ledger', requirePermission('COA_VIEW'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const fromDate = req.query.fromDate ? new Date(String(req.query.fromDate)) : undefined;
    const toDate = req.query.toDate ? new Date(String(req.query.toDate)) : undefined;
    const branchId = req.query.branchId ? String(req.query.branchId) : undefined;
    const data = await getAccountLedgerHistory(req.user!.companyId, String(req.params.id), {
      fromDate,
      toDate,
      branchId,
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

const importSchema = z.object({
  accounts: z.array(
    z.object({
      code: z.string().min(2),
      name: z.string().min(2),
      classification: z.enum(ACCOUNT_CLASSIFICATIONS),
      accountType: z.string().default('Operating'),
      parentCode: z.string().optional(),
      normalBalance: z.enum(NORMAL_BALANCES).optional(),
      isPosting: z.boolean().optional(),
      description: z.string().optional(),
    })
  ),
});

router.post('/accounts/import', requirePermission('COA_MANAGE'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = importSchema.parse(req.body);
    const result = await importCoaAccounts(req.user!, parsed.accounts);
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

export default router;

