import { Router } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest, requireAuth, requirePermission } from '../middleware/auth';
import { BankStatement } from '../models/BankStatement';
import { getBookOrThrow } from '../services/coaService';
import {
  autoMatchStatement,
  createBankAdjustmentJournal,
  finalizeReconciliation,
  getStatementReconciliationWorkspace,
  importBankStatement,
  manualMatchStatementLines,
  parseBankStatementCsv,
  reverseReconciliation,
} from '../services/reconciliationService';

const router = Router();
router.use(requireAuth);

router.get('/reconciliation/statements', requirePermission('REPORT_VIEW'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const book = await getBookOrThrow(req.user!.companyId);
    const statements = await BankStatement.find({ bookId: book._id })
      .populate('accountId', 'code name')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ success: true, data: statements });
  } catch (err) {
    next(err);
  }
});

const importSchema = z.object({
  accountId: z.string().min(1),
  statementName: z.string().min(2),
  startDate: z.string(),
  endDate: z.string(),
  openingBalanceMinor: z.number().int(),
  closingBalanceMinor: z.number().int(),
  csvText: z.string().optional(),
  rows: z
    .array(
      z.object({
        txDate: z.string(),
        reference: z.string().optional(),
        description: z.string().optional(),
        amountMinor: z.number().int(),
      })
    )
    .optional(),
});

router.post(
  '/reconciliation/statements/import',
  requirePermission('RECONCILE_MANAGE'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const parsed = importSchema.parse(req.body);
      const book = await getBookOrThrow(req.user!.companyId);
      const rows = parsed.csvText
        ? parseBankStatementCsv(parsed.csvText, book.currencyPrecision)
        : parsed.rows || [];

      const result = await importBankStatement(req.user!, {
        accountId: parsed.accountId,
        statementName: parsed.statementName,
        startDate: new Date(parsed.startDate),
        endDate: new Date(parsed.endDate),
        openingBalanceMinor: parsed.openingBalanceMinor,
        closingBalanceMinor: parsed.closingBalanceMinor,
        rows,
      });
      res.status(201).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/reconciliation/statements/:id',
  requirePermission('REPORT_VIEW'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = await getStatementReconciliationWorkspace(
        req.user!.companyId,
        String(req.params.id)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/reconciliation/statements/:id/auto-match',
  requirePermission('RECONCILE_MANAGE'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const toleranceDays = Number(req.body?.dateToleranceDays ?? 3);
      const result = await autoMatchStatement(req.user!, String(req.params.id), toleranceDays);
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/reconciliation/statements/:id/manual-match',
  requirePermission('RECONCILE_MANAGE'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const parsed = z
        .object({
          statementLineIds: z.array(z.string().min(1)).min(1),
          erpLineRefs: z
            .array(
              z.object({
                journalId: z.string().min(1),
                lineId: z.string().min(1),
                amountMinor: z.number().int().positive(),
              })
            )
            .min(1),
        })
        .parse(req.body);
      const result = await manualMatchStatementLines(req.user!, String(req.params.id), parsed);
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/reconciliation/statements/:id/lines/:lineId/adjust',
  requirePermission('RECONCILE_MANAGE'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const parsed = z
        .object({
          branchId: z.string().min(1),
          counterAccountId: z.string().min(1),
          description: z.string().min(2),
        })
        .parse(req.body);
      const result = await createBankAdjustmentJournal(
        req.user!,
        String(req.params.id),
        String(req.params.lineId),
        parsed
      );
      res.status(201).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/reconciliation/statements/:id/finalize',
  requirePermission('RECONCILE_MANAGE'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const result = await finalizeReconciliation(req.user!, String(req.params.id));
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/reconciliation/statements/:id/reverse',
  requirePermission('RECONCILE_MANAGE'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const { reason } = z.object({ reason: z.string().min(2) }).parse(req.body);
      const result = await reverseReconciliation(req.user!, String(req.params.id), reason);
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

export default router;

