import { Router } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest, requireAuth, requirePermission } from '../middleware/auth';
import { CutoverSession } from '../models/CutoverSession';
import { getBookOrThrow } from '../services/coaService';
import {
  approveCutoverSession,
  getCutoverTemplateCsv,
  mapCutoverAccounts,
  postAndCompleteCutover,
  prepareCutoverSession,
  uploadCutoverRows,
  validateCutoverSession,
} from '../services/cutoverService';

const router = Router();
router.use(requireAuth);

router.get('/cutover/template', requirePermission('COA_VIEW'), (_req, res) => {
  const csv = getCutoverTemplateCsv();
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="cutover-opening-balances-template.csv"');
  res.send(csv);
});

router.get('/cutover/sessions', requirePermission('COA_VIEW'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const book = await getBookOrThrow(req.user!.companyId);
    const sessions = await CutoverSession.find({ bookId: book._id }).sort({ createdAt: -1 }).lean();
    res.json({ success: true, data: { cutoverCompleted: book.cutoverCompleted, sessions } });
  } catch (err) {
    next(err);
  }
});

router.post('/cutover/sessions', requirePermission('CUTOVER_MANAGE'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = z.object({ branchId: z.string().min(1), cutoverDate: z.string() }).parse(req.body);
    const session = await prepareCutoverSession(req.user!, {
      branchId: parsed.branchId,
      cutoverDate: new Date(parsed.cutoverDate),
    });
    res.status(201).json({ success: true, data: session });
  } catch (err) {
    next(err);
  }
});

router.post('/cutover/sessions/:id/upload', requirePermission('CUTOVER_MANAGE'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const session = await uploadCutoverRows(req.user!, String(req.params.id), req.body);
    res.json({ success: true, data: session });
  } catch (err) {
    next(err);
  }
});

router.post('/cutover/sessions/:id/map', requirePermission('CUTOVER_MANAGE'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = z
      .object({
        mappings: z.array(z.object({ rowIndex: z.number().int(), targetAccountId: z.string().min(1) })),
      })
      .parse(req.body);
    const session = await mapCutoverAccounts(req.user!, String(req.params.id), parsed.mappings);
    res.json({ success: true, data: session });
  } catch (err) {
    next(err);
  }
});

router.post('/cutover/sessions/:id/validate', requirePermission('CUTOVER_MANAGE'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const session = await validateCutoverSession(req.user!, String(req.params.id));
    res.json({ success: true, data: session });
  } catch (err) {
    next(err);
  }
});

router.post('/cutover/sessions/:id/approve', requirePermission('CUTOVER_MANAGE'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const session = await approveCutoverSession(req.user!, String(req.params.id));
    res.json({ success: true, data: session });
  } catch (err) {
    next(err);
  }
});

router.post('/cutover/sessions/:id/post', requirePermission('CUTOVER_MANAGE'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const data = await postAndCompleteCutover(req.user!, String(req.params.id));
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

export default router;

