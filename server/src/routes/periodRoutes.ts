import { Router } from 'express';
import { z } from 'zod';
import {
  AuthenticatedRequest,
  requireAuth,
  requirePermission,
} from '../middleware/auth';
import {
  closeFinancialYear,
  closePeriod,
  createFinancialYearWithPeriods,
  listFinancialYearsAndPeriods,
  lockPeriod,
  openPeriod,
  reopenPeriod,
  runPeriodClosingChecks,
} from '../services/periodService';

const router = Router();
router.use(requireAuth);

router.get('/periods', requirePermission('PERIOD_VIEW'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const data = await listFinancialYearsAndPeriods(req.user!.companyId);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.post('/financial-years', requirePermission('PERIOD_MANAGE'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = z
      .object({
        startYear: z.number().int().min(2000).max(2100),
        startMonth: z.number().int().min(1).max(12).optional(),
      })
      .parse(req.body);
    const data = await createFinancialYearWithPeriods(req.user!, parsed);
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.get('/periods/:id/close-checks', requirePermission('PERIOD_VIEW'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const checklist = await runPeriodClosingChecks(req.user!.companyId, String(req.params.id));
    res.json({ success: true, data: checklist });
  } catch (err) {
    next(err);
  }
});

router.post('/periods/:id/open', requirePermission('PERIOD_MANAGE'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const period = await openPeriod(req.user!, String(req.params.id));
    res.json({ success: true, data: period });
  } catch (err) {
    next(err);
  }
});

router.post('/periods/:id/close', requirePermission('PERIOD_MANAGE'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const data = await closePeriod(req.user!, String(req.params.id));
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.post('/periods/:id/lock', requirePermission('PERIOD_MANAGE'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const period = await lockPeriod(req.user!, String(req.params.id));
    res.json({ success: true, data: period });
  } catch (err) {
    next(err);
  }
});

router.post('/periods/:id/reopen', requirePermission('PERIOD_REOPEN'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const { reason } = z.object({ reason: z.string().min(3) }).parse(req.body);
    const period = await reopenPeriod(req.user!, String(req.params.id), reason);
    res.json({ success: true, data: period });
  } catch (err) {
    next(err);
  }
});

router.post('/financial-years/:id/close', requirePermission('PERIOD_MANAGE'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const data = await closeFinancialYear(req.user!, String(req.params.id));
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

export default router;

