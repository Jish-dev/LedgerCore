import bcrypt from 'bcryptjs';
import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { AuthenticatedRequest, requireAuth, signToken } from '../middleware/auth';
import { Branch } from '../models/Branch';
import { Company } from '../models/Company';
import { Currency } from '../models/Currency';
import { IUser, IUserPreferences, User } from '../models/User';
import { JournalEntry } from '../models/JournalEntry';
import {
  Customer,
  CustomerReceipt,
  ExpenseVoucher,
  FixedAsset,
  InventoryItem,
  PurchaseBill,
  SalesInvoice,
  Supplier,
  SupplierPayment,
} from '../models/ErpEntities';
import { ROLE_PERMISSIONS, USER_ROLES } from '../types/accounting';
import { seedBaseErpData } from '../scripts/seed';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError, UnauthorizedError } from '../utils/errors';

const router = Router();

const DEFAULT_PREFERENCES: IUserPreferences = {
  theme: 'light',
  accentColor: '#4f46e5',
  compactSidebar: false,
  sidebarStyle: 'match',
  density: 'comfortable',
  borderRadius: 'rounded',
  fontFamily: 'inter',
  cardStyle: 'bordered',
  brandTitle: 'LedgerCore ERP',
  brandSubtitle: 'Double-Entry Accounting',
  brandMark: 'LC',
  hiddenNavPaths: [],
  overviewWidgets: {
    showPrimaryKpis: true,
    showLiquidBalances: true,
    showStatusAndQueues: true,
    showIntegrity: true,
    showRecentJournals: true,
  },
};

function mergePreferences(pref?: Partial<IUserPreferences>): IUserPreferences {
  return {
    theme: pref?.theme || DEFAULT_PREFERENCES.theme,
    accentColor: pref?.accentColor || DEFAULT_PREFERENCES.accentColor,
    compactSidebar: pref?.compactSidebar ?? DEFAULT_PREFERENCES.compactSidebar,
    sidebarStyle: pref?.sidebarStyle || DEFAULT_PREFERENCES.sidebarStyle,
    density: pref?.density || DEFAULT_PREFERENCES.density,
    borderRadius: pref?.borderRadius || DEFAULT_PREFERENCES.borderRadius,
    fontFamily: pref?.fontFamily || DEFAULT_PREFERENCES.fontFamily,
    cardStyle: pref?.cardStyle || DEFAULT_PREFERENCES.cardStyle,
    brandTitle: pref?.brandTitle || DEFAULT_PREFERENCES.brandTitle,
    brandSubtitle: pref?.brandSubtitle || DEFAULT_PREFERENCES.brandSubtitle,
    brandMark: pref?.brandMark || DEFAULT_PREFERENCES.brandMark,
    hiddenNavPaths: Array.isArray(pref?.hiddenNavPaths) ? pref!.hiddenNavPaths : [],
    overviewWidgets: {
      ...DEFAULT_PREFERENCES.overviewWidgets,
      ...(pref?.overviewWidgets || {}),
    },
  };
}

function serializeUser(user: IUser) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    phone: user.phone || '',
    jobTitle: user.jobTitle || '',
    role: user.role,
    companyId: String(user.companyId),
    allowedBranchIds: (user.allowedBranchIds || []).map(String),
    preferences: mergePreferences(user.preferences),
    permissions: Array.from(ROLE_PERMISSIONS[user.role]),
  };
}

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4),
});

router.post('/auth/login', async (req, res, next) => {
  try {
    const parsed = loginSchema.parse(req.body);
    const user = await User.findOne({ email: parsed.email.toLowerCase(), isActive: true });
    if (!user) {
      throw new UnauthorizedError('Invalid email or password');
    }
    const valid = await bcrypt.compare(parsed.password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedError('Invalid email or password');
    }
    const token = signToken(user);
    res.json({
      success: true,
      data: {
        token,
        user: serializeUser(user),
      },
    });
  } catch (err) {
    next(err);
  }
});

const registerSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(6),
  companyCode: z.string().optional(),
  role: z.enum(USER_ROLES).optional(),
});

router.post('/auth/register', async (req, res, next) => {
  try {
    const parsed = registerSchema.parse(req.body);
    const exists = await User.exists({ email: parsed.email.toLowerCase() });
    if (exists) {
      throw new ConflictError('User with this email already exists');
    }

    const company = parsed.companyCode
      ? await Company.findOne({ code: parsed.companyCode.toUpperCase(), isActive: true })
      : await Company.findOne({ isActive: true });

    if (!company) {
      throw new BadRequestError('No active company found');
    }

    const passwordHash = await bcrypt.hash(parsed.password, 10);
    const user = await User.create({
      name: parsed.name.trim(),
      email: parsed.email.toLowerCase(),
      passwordHash,
      role: parsed.role || 'READ_ONLY',
      companyId: company._id,
      allowedBranchIds: [],
      isActive: true,
    });

    const token = signToken(user);
    res.status(201).json({
      success: true,
      data: {
        token,
        user: serializeUser(user),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/auth/me', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const user = await User.findById(req.user!.id);
    if (!user) throw new NotFoundError('User not found');
    res.json({
      success: true,
      data: serializeUser(user),
    });
  } catch (err) {
    next(err);
  }
});

const updateProfileSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  email: z.string().email().optional(),
  phone: z.string().max(40).optional(),
  jobTitle: z.string().max(80).optional(),
  preferences: z
    .object({
      theme: z.enum(['light', 'dark']).optional(),
      accentColor: z.string().max(30).optional(),
      compactSidebar: z.boolean().optional(),
      sidebarStyle: z.enum(['match', 'dark', 'light']).optional(),
      density: z.enum(['compact', 'comfortable', 'spacious']).optional(),
      borderRadius: z.enum(['sharp', 'rounded', 'pill']).optional(),
      fontFamily: z.enum(['inter', 'system', 'mono']).optional(),
      cardStyle: z.enum(['bordered', 'elevated', 'flat']).optional(),
      brandTitle: z.string().min(1).max(40).optional(),
      brandSubtitle: z.string().max(60).optional(),
      brandMark: z.string().min(1).max(4).optional(),
      hiddenNavPaths: z.array(z.string()).optional(),
      overviewWidgets: z
        .object({
          showPrimaryKpis: z.boolean().optional(),
          showLiquidBalances: z.boolean().optional(),
          showStatusAndQueues: z.boolean().optional(),
          showIntegrity: z.boolean().optional(),
          showRecentJournals: z.boolean().optional(),
        })
        .optional(),
    })
    .optional(),
});

router.put('/auth/profile', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = updateProfileSchema.parse(req.body);
    const user = await User.findById(req.user!.id);
    if (!user) throw new NotFoundError('User not found');

    if (parsed.email && parsed.email.toLowerCase() !== user.email) {
      const taken = await User.exists({ email: parsed.email.toLowerCase(), _id: { $ne: user._id } });
      if (taken) throw new ConflictError('Another account already uses this email');
      user.email = parsed.email.toLowerCase();
    }

    if (parsed.name !== undefined) user.name = parsed.name.trim();
    if (parsed.phone !== undefined) user.phone = parsed.phone.trim();
    if (parsed.jobTitle !== undefined) user.jobTitle = parsed.jobTitle.trim();
    if (parsed.preferences) {
      const current = mergePreferences(user.preferences);
      user.preferences = {
        ...current,
        ...parsed.preferences,
        hiddenNavPaths: (parsed.preferences.hiddenNavPaths ?? current.hiddenNavPaths).filter(
          (p) => p !== '/settings'
        ),
        overviewWidgets: {
          ...current.overviewWidgets,
          ...(parsed.preferences.overviewWidgets || {}),
        },
      };
    }

    await user.save();
    res.json({ success: true, data: serializeUser(user) });
  } catch (err) {
    next(err);
  }
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(6),
});

router.put('/auth/password', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = changePasswordSchema.parse(req.body);
    const user = await User.findById(req.user!.id);
    if (!user) throw new NotFoundError('User not found');

    const matches = await bcrypt.compare(parsed.currentPassword, user.passwordHash);
    if (!matches) {
      throw new BadRequestError('Current password is incorrect');
    }

    user.passwordHash = await bcrypt.hash(parsed.newPassword, 10);
    await user.save();

    res.json({ success: true, message: 'Password updated successfully' });
  } catch (err) {
    next(err);
  }
});

router.post('/auth/reset-all-data', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (req.user?.role !== 'ACCOUNTING_ADMIN') {
      throw new ForbiddenError('Only accounting administrators can reset all data');
    }

    if (!mongoose.connection.db) {
      throw new BadRequestError('Database is not connected');
    }

    await mongoose.connection.db.dropDatabase();
    await seedBaseErpData();

    res.json({
      success: true,
      message: 'All ERP data has been reset and the default records restored',
    });
  } catch (err) {
    next(err);
  }
});

router.get('/auth/demo-data/status', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (req.user?.role !== 'ACCOUNTING_ADMIN') {
      throw new ForbiddenError('Only accounting administrators can manage demo data');
    }

    const companyId = req.user.companyId;
    const [customerCount, supplierCount, itemCount, invoiceCount, billCount, expenseCount, assetCount, journalCount] =
      await Promise.all([
        Customer.countDocuments({ companyId, code: { $in: [
          'CUST-001', 'CUST-002', 'CUST-003', 'CUST-004', 'CUST-005', 'CUST-006', 'CUST-007',
        ] } }),
        Supplier.countDocuments({ companyId, code: { $in: [
          'SUP-001', 'SUP-002', 'SUP-003', 'SUP-004', 'SUP-005', 'SUP-006', 'SUP-007',
        ] } }),
        InventoryItem.countDocuments({ companyId, sku: { $regex: /^SKU-/ } }),
        SalesInvoice.countDocuments({ companyId, invoiceNumber: { $regex: /^INV-2026-/ } }),
        PurchaseBill.countDocuments({ companyId, billNumber: { $regex: /^BILL-2026-/ } }),
        ExpenseVoucher.countDocuments({ companyId, voucherNumber: { $regex: /^EXP-2026-/ } }),
        FixedAsset.countDocuments({ companyId, assetCode: { $regex: /^FA-/ } }),
        JournalEntry.countDocuments({ companyId, journalNumber: { $regex: /^JRN-2026-/ } }),
      ]);

    const recordCount = customerCount + supplierCount + itemCount + invoiceCount + billCount +
      expenseCount + assetCount + journalCount;
    res.json({ success: true, data: { isPresent: recordCount > 0, recordCount } });
  } catch (err) {
    next(err);
  }
});

router.post('/auth/demo-data/add', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (req.user?.role !== 'ACCOUNTING_ADMIN') {
      throw new ForbiddenError('Only accounting administrators can add demo data');
    }

    await seedBaseErpData();
    res.json({ success: true, message: 'Demo data added successfully' });
  } catch (err) {
    next(err);
  }
});

router.delete('/auth/demo-data/remove', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (req.user?.role !== 'ACCOUNTING_ADMIN') {
      throw new ForbiddenError('Only accounting administrators can remove demo data');
    }

    const companyId = req.user.companyId;
    const demoInvoices = await SalesInvoice.find({
      companyId,
      invoiceNumber: { $regex: /^INV-2026-/ },
    }).select('_id').lean();
    const demoBills = await PurchaseBill.find({
      companyId,
      billNumber: { $regex: /^BILL-2026-/ },
    }).select('_id').lean();
    const invoiceIds = demoInvoices.map((item) => item._id);
    const billIds = demoBills.map((item) => item._id);

    await Promise.all([
      invoiceIds.length
        ? CustomerReceipt.deleteMany({ companyId, invoiceId: { $in: invoiceIds } })
        : Promise.resolve(),
      billIds.length
        ? SupplierPayment.deleteMany({ companyId, billId: { $in: billIds } })
        : Promise.resolve(),
      SalesInvoice.deleteMany({ companyId, invoiceNumber: { $regex: /^INV-2026-/ } }),
      PurchaseBill.deleteMany({ companyId, billNumber: { $regex: /^BILL-2026-/ } }),
      ExpenseVoucher.deleteMany({ companyId, voucherNumber: { $regex: /^EXP-2026-/ } }),
      FixedAsset.deleteMany({ companyId, assetCode: { $regex: /^FA-/ } }),
      JournalEntry.deleteMany({ companyId, journalNumber: { $regex: /^JRN-2026-/ } }),
      Customer.deleteMany({
        companyId,
        code: { $in: [
          'CUST-001', 'CUST-002', 'CUST-003', 'CUST-004', 'CUST-005', 'CUST-006', 'CUST-007',
        ] },
      }),
      Supplier.deleteMany({
        companyId,
        code: { $in: [
          'SUP-001', 'SUP-002', 'SUP-003', 'SUP-004', 'SUP-005', 'SUP-006', 'SUP-007',
        ] },
      }),
      InventoryItem.deleteMany({ companyId, sku: { $regex: /^SKU-/ } }),
      User.deleteMany({
        companyId,
        _id: { $ne: req.user.id },
        email: { $in: [
          'admin@erp.local',
          'accountant@erp.local',
          'creator@erp.local',
          'approver@erp.local',
          'auditor@erp.local',
        ] },
      }),
    ]);

    res.json({ success: true, message: 'Demo data removed successfully' });
  } catch (err) {
    next(err);
  }
});

router.get('/erp/context', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const [company, branches, currencies] = await Promise.all([
      Company.findById(req.user!.companyId).lean(),
      Branch.find({ companyId: req.user!.companyId, isActive: true })
        .sort({ isHeadOffice: -1, code: 1 })
        .lean(),
      Currency.find({ isActive: true }).sort({ code: 1 }).lean(),
    ]);

    const visibleBranches =
      req.user!.allowedBranchIds.length > 0
        ? branches.filter((b) => req.user!.allowedBranchIds.includes(String(b._id)))
        : branches;

    res.json({
      success: true,
      data: {
        company,
        branches: visibleBranches,
        currencies,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
