import { Router } from 'express';
import { z } from 'zod';
import {
  AuthenticatedRequest,
  requireAuth,
  requirePermission,
} from '../middleware/auth';
import { AccountingAuditLog } from '../models/AccountingAuditLog';
import { initializeAccountingBook } from '../services/bookInitService';
import { getBookSettings, updateBookSettings } from '../services/bookSettingsService';
import { getAccountingOverview } from '../services/reportsService';

const router = Router();
router.use(requireAuth);

router.get('/overview', requirePermission('REPORT_VIEW'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const branchId = req.query.branchId ? String(req.query.branchId) : undefined;
    const fromDate = req.query.fromDate ? new Date(String(req.query.fromDate)) : undefined;
    const toDate = req.query.toDate ? new Date(String(req.query.toDate)) : undefined;

    const overview = await getAccountingOverview(req.user!.companyId, {
      branchId,
      fromDate,
      toDate,
    });
    res.json({ success: true, data: overview });
  } catch (err) {
    next(err);
  }
});

const initBookSchema = z.object({
  bookName: z.string().min(2).max(120),
  baseCurrency: z.string().min(3).max(5).optional(),
  financialYearStartMonth: z.number().int().min(1).max(12).optional(),
  fyStartYear: z.number().int().min(2000).max(2100).optional(),
  accountingMethod: z.enum(['ACCRUAL', 'CASH']).optional(),
  dateFormat: z.string().optional(),
  journalNumberPrefix: z.string().min(2).max(8).optional(),
  autoPostSystemJournals: z.boolean().optional(),
  requireManualJournalApproval: z.boolean().optional(),
});

router.post(
  '/books/initialize',
  requirePermission('BOOK_INIT'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const parsed = initBookSchema.parse(req.body);
      const result = await initializeAccountingBook(req.user!, {
        ...parsed,
        failIfExists: true,
      });
      res.status(201).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/books/settings', requirePermission('COA_VIEW'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const data = await getBookSettings(req.user!.companyId);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

const updateSettingsSchema = z.object({
  bookName: z.string().min(2).optional(),
  baseCurrency: z.string().min(3).max(5).optional(),
  currencyPrecision: z.number().int().min(0).max(4).optional(),
  baseCurrencyExchangeRate: z.number().positive().optional(),
  financialYearStartMonth: z.number().int().min(1).max(12).optional(),
  accountingMethod: z.enum(['ACCRUAL', 'CASH']).optional(),
  dateFormat: z.string().optional(),
  roundingMode: z.enum(['HALF_UP', 'HALF_EVEN']).optional(),
  defaultMappings: z.record(z.string()).optional(),
  postingSettings: z
    .object({
      autoPostSystemJournals: z.boolean().optional(),
      requireManualJournalApproval: z.boolean().optional(),
      allowBackdatedPosting: z.boolean().optional(),
      restrictClosedPeriodPosting: z.boolean().optional(),
      journalNumberPrefix: z.string().min(2).max(8).optional(),
      journalNumberPadding: z.number().int().min(3).max(10).optional(),
      approvalRoles: z.array(z.string()).optional(),
      reversalRoles: z.array(z.string()).optional(),
    })
    .optional(),
});

router.put(
  '/books/settings',
  requirePermission('BOOK_SETTINGS_EDIT'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const parsed = updateSettingsSchema.parse(req.body);
      const book = await updateBookSettings(req.user!, parsed);
      res.json({ success: true, data: book });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/audit-logs', requirePermission('AUDIT_VIEW'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const limit = Math.min(200, Number(req.query.limit || 50));
    const entityType = req.query.entityType ? String(req.query.entityType) : undefined;
    const filter: Record<string, unknown> = { companyId: req.user!.companyId };
    if (entityType) filter.entityType = entityType;

    const logs = await AccountingAuditLog.find(filter).sort({ timestamp: -1 }).limit(limit).lean();
    res.json({ success: true, data: logs });
  } catch (err) {
    next(err);
  }
});

export default router;

