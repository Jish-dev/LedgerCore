import { Router } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import {
  AuthenticatedRequest,
  requireAuth,
  requirePermission,
} from '../middleware/auth';
import { JournalEntry } from '../models/JournalEntry';
import {
  approveJournal,
  createJournal,
  deleteDraftJournal,
  postJournal,
  rejectJournal,
  reverseJournal,
  submitJournal,
  updateDraftJournal,
} from '../services/accountingEngine';
import { getBookOrThrow } from '../services/coaService';
import { generateCsvString } from '../services/exportService';
import { JOURNAL_STATUSES, MANUAL_JOURNAL_TYPES, SOURCE_MODULES } from '../types/accounting';
import { NotFoundError } from '../utils/errors';
import { fromMinorUnits } from '../utils/money';

const router = Router();
router.use(requireAuth);

router.get('/journals', requirePermission('JOURNAL_VIEW'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const book = await getBookOrThrow(req.user!.companyId);
    const query: Record<string, unknown> = { bookId: book._id };

    if (req.query.status) query.status = String(req.query.status);
    if (req.query.sourceModule) query.sourceModule = String(req.query.sourceModule);
    if (req.query.branchId) query.branchId = new Types.ObjectId(String(req.query.branchId));
    if (req.query.accountId) query['lines.accountId'] = new Types.ObjectId(String(req.query.accountId));
    if (req.query.fromDate || req.query.toDate) {
      const range: Record<string, Date> = {};
      if (req.query.fromDate) range.$gte = new Date(String(req.query.fromDate));
      if (req.query.toDate) range.$lte = new Date(String(req.query.toDate));
      query.journalDate = range;
    }
    if (req.query.search) {
      const s = String(req.query.search).trim();
      const regex = new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      query.$or = [
        { journalNumber: regex },
        { referenceNumber: regex },
        { description: regex },
      ];
    }

    if (req.user!.allowedBranchIds.length > 0 && !query.branchId) {
      query.branchId = { $in: req.user!.allowedBranchIds.map((id) => new Types.ObjectId(id)) };
    }

    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 25)));
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      JournalEntry.find(query)
        .sort({ journalDate: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('branchId', 'code name')
        .populate('periodId', 'name status')
        .lean(),
      JournalEntry.countDocuments(query),
    ]);

    res.json({
      success: true,
      data: { items, total, page, limit, pages: Math.ceil(total / limit) },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/journals/export', requirePermission('JOURNAL_VIEW'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const book = await getBookOrThrow(req.user!.companyId);
    const entries = await JournalEntry.find({ bookId: book._id }).sort({ journalDate: -1 }).limit(500).lean();
    const headers = ['JournalNumber', 'Date', 'Source', 'Reference', 'Description', 'Status', 'TotalDebit', 'TotalCredit'];
    const rows = entries.map((e) => [
      e.journalNumber,
      new Date(e.journalDate).toISOString().slice(0, 10),
      e.sourceModule,
      e.referenceNumber || '',
      e.description,
      e.status,
      fromMinorUnits(e.totalDebitMinor, book.currencyPrecision),
      fromMinorUnits(e.totalCreditMinor, book.currencyPrecision),
    ]);
    const csv = generateCsvString(headers, rows);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="journals.csv"');
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

router.get('/journals/:id', requirePermission('JOURNAL_VIEW'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const book = await getBookOrThrow(req.user!.companyId);
    const journal = await JournalEntry.findOne({ _id: req.params.id, bookId: book._id })
      .populate('branchId', 'code name')
      .populate('periodId', 'name status startDate endDate')
      .populate('createdBy', 'name email role')
      .populate('approvedBy', 'name email role')
      .populate('postedBy', 'name email role')
      .lean();
    if (!journal) throw new NotFoundError('Journal entry not found');
    res.json({ success: true, data: journal });
  } catch (err) {
    next(err);
  }
});

const journalLineSchema = z.object({
  accountId: z.string().min(1),
  narration: z.string().optional(),
  debitMinor: z.number().int(),
  creditMinor: z.number().int(),
  costCenter: z.string().optional(),
});

const createJournalSchema = z.object({
  branchId: z.string().min(1),
  journalDate: z.string().or(z.date()),
  periodId: z.string().optional(),
  sourceModule: z.enum(SOURCE_MODULES).optional(),
  referenceNumber: z.string().optional(),
  description: z.string().min(2),
  manualJournalType: z.enum(MANUAL_JOURNAL_TYPES).optional(),
  lines: z.array(journalLineSchema).min(2),
  action: z.enum(['DRAFT', 'SUBMIT', 'POST']).optional(),
  attachments: z.array(z.string()).optional(),
});

router.post('/journals', requirePermission('JOURNAL_CREATE'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = createJournalSchema.parse(req.body);
    const journal = await createJournal(req.user!, {
      ...parsed,
      journalDate: new Date(parsed.journalDate),
      sourceModule: parsed.sourceModule || 'MANUAL',
    });
    res.status(201).json({ success: true, data: journal });
  } catch (err) {
    next(err);
  }
});

router.put('/journals/:id', requirePermission('JOURNAL_CREATE'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = createJournalSchema.partial().parse(req.body);
    const journal = await updateDraftJournal(req.user!, String(req.params.id), {
      ...parsed,
      journalDate: parsed.journalDate ? new Date(parsed.journalDate) : undefined,
    });
    res.json({ success: true, data: journal });
  } catch (err) {
    next(err);
  }
});

router.delete('/journals/:id', requirePermission('JOURNAL_CREATE'), async (req: AuthenticatedRequest, res, next) => {
  try {
    await deleteDraftJournal(req.user!, String(req.params.id));
    res.json({ success: true, message: 'Draft journal deleted' });
  } catch (err) {
    next(err);
  }
});

router.post('/journals/:id/submit', requirePermission('JOURNAL_SUBMIT'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const journal = await submitJournal(req.user!, String(req.params.id));
    res.json({ success: true, data: journal });
  } catch (err) {
    next(err);
  }
});

router.post('/journals/:id/approve', requirePermission('JOURNAL_APPROVE'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const journal = await approveJournal(req.user!, String(req.params.id));
    res.json({ success: true, data: journal });
  } catch (err) {
    next(err);
  }
});

router.post('/journals/:id/reject', requirePermission('JOURNAL_APPROVE'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const { reason } = z.object({ reason: z.string().min(2) }).parse(req.body);
    const journal = await rejectJournal(req.user!, String(req.params.id), reason);
    res.json({ success: true, data: journal });
  } catch (err) {
    next(err);
  }
});

router.post('/journals/:id/post', requirePermission('JOURNAL_POST'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const journal = await postJournal(req.user!, String(req.params.id));
    res.json({ success: true, data: journal });
  } catch (err) {
    next(err);
  }
});

router.post('/journals/:id/reverse', requirePermission('JOURNAL_REVERSE'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = z
      .object({
        reason: z.string().min(2),
        reversalDate: z.string().optional(),
      })
      .parse(req.body);
    const result = await reverseJournal(req.user!, String(req.params.id), {
      reason: parsed.reason,
      reversalDate: parsed.reversalDate ? new Date(parsed.reversalDate) : undefined,
    });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

export default router;

