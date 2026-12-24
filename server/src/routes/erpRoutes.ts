import { Router } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest, requireAuth, requirePermission } from '../middleware/auth';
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
import {
  createAndPostPurchaseBill,
  createAndPostSalesInvoice,
  cancelSalesInvoice,
  processSalesReturn,
  recordCustomerReceipt,
  recordExpenseVoucher,
  recordSupplierPayment,
  runAssetDepreciation,
} from '../services/erpIntegrationService';

const router = Router();
router.use(requireAuth);

// Master Data
router.get('/customers', async (req: AuthenticatedRequest, res, next) => {
  try {
    const items = await Customer.find({ companyId: req.user!.companyId }).sort({ name: 1 }).lean();
    res.json({ success: true, data: items });
  } catch (err) {
    next(err);
  }
});

router.post('/customers', requirePermission('ERP_TX_MANAGE'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = z.object({ code: z.string().min(2), name: z.string().min(2), email: z.string().optional(), phone: z.string().optional() }).parse(req.body);
    const created = await Customer.create({ ...parsed, companyId: req.user!.companyId });
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
});

router.get('/suppliers', async (req: AuthenticatedRequest, res, next) => {
  try {
    const items = await Supplier.find({ companyId: req.user!.companyId }).sort({ name: 1 }).lean();
    res.json({ success: true, data: items });
  } catch (err) {
    next(err);
  }
});

router.post('/suppliers', requirePermission('ERP_TX_MANAGE'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = z.object({ code: z.string().min(2), name: z.string().min(2), email: z.string().optional(), phone: z.string().optional() }).parse(req.body);
    const created = await Supplier.create({ ...parsed, companyId: req.user!.companyId });
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
});

router.get('/items', async (req: AuthenticatedRequest, res, next) => {
  try {
    const items = await InventoryItem.find({ companyId: req.user!.companyId }).sort({ name: 1 }).lean();
    res.json({ success: true, data: items });
  } catch (err) {
    next(err);
  }
});

router.post('/items', requirePermission('ERP_TX_MANAGE'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = z
      .object({
        sku: z.string().min(2),
        name: z.string().min(2),
        unitCostMinor: z.number().int().min(0),
        unitPriceMinor: z.number().int().min(0),
        quantityOnHand: z.number().int().min(0).default(0),
      })
      .parse(req.body);
    const created = await InventoryItem.create({ ...parsed, companyId: req.user!.companyId });
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
});

// Sales Invoices & Receipts
router.get('/sales-invoices', async (req: AuthenticatedRequest, res, next) => {
  try {
    const invoices = await SalesInvoice.find({ companyId: req.user!.companyId })
      .sort({ invoiceDate: -1, createdAt: -1 })
      .lean();
    const receipts = await CustomerReceipt.find({ companyId: req.user!.companyId })
      .sort({ receiptDate: -1 })
      .lean();
    res.json({ success: true, data: { invoices, receipts } });
  } catch (err) {
    next(err);
  }
});

router.post('/sales-invoices', requirePermission('ERP_TX_MANAGE'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = z
      .object({
        branchId: z.string().min(1),
        invoiceNumber: z.string().min(2),
        customerId: z.string().min(1),
        invoiceDate: z.string(),
        dueDate: z.string(),
        lines: z
          .array(
            z.object({
              itemId: z.string().optional(),
              description: z.string().min(1),
              qty: z.number().int().positive(),
              unitPriceMinor: z.number().int().nonnegative(),
              taxRatePercent: z.number().min(0).max(100).optional(),
            })
          )
          .min(1),
      })
      .parse(req.body);
    const invoice = await createAndPostSalesInvoice(req.user!, {
      ...parsed,
      invoiceDate: new Date(parsed.invoiceDate),
      dueDate: new Date(parsed.dueDate),
    });
    res.status(201).json({ success: true, data: invoice });
  } catch (err) {
    next(err);
  }
});

router.post('/sales-invoices/:id/receipt', requirePermission('ERP_TX_MANAGE'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = z
      .object({
        branchId: z.string().min(1),
        receiptNumber: z.string().min(2),
        receiptDate: z.string(),
        paymentMethod: z.enum(['CASH', 'BANK']),
        depositAccountId: z.string().optional(),
        amountMinor: z.number().int().positive(),
      })
      .parse(req.body);
    const data = await recordCustomerReceipt(req.user!, {
      ...parsed,
      invoiceId: String(req.params.id),
      receiptDate: new Date(parsed.receiptDate),
    });
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.post('/sales-invoices/:id/return', requirePermission('ERP_TX_MANAGE'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const { reason } = z.object({ reason: z.string().min(2) }).parse(req.body);
    const data = await processSalesReturn(req.user!, String(req.params.id), reason);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.post('/sales-invoices/:id/cancel', requirePermission('ERP_TX_MANAGE', 'JOURNAL_REVERSE'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const { reason } = z.object({ reason: z.string().min(2) }).parse(req.body);
    const invoice = await cancelSalesInvoice(req.user!, String(req.params.id), reason);
    res.json({ success: true, data: invoice });
  } catch (err) {
    next(err);
  }
});

// Purchase Bills & Payments
router.get('/purchase-bills', async (req: AuthenticatedRequest, res, next) => {
  try {
    const bills = await PurchaseBill.find({ companyId: req.user!.companyId })
      .sort({ billDate: -1, createdAt: -1 })
      .lean();
    const payments = await SupplierPayment.find({ companyId: req.user!.companyId })
      .sort({ paymentDate: -1 })
      .lean();
    res.json({ success: true, data: { bills, payments } });
  } catch (err) {
    next(err);
  }
});

router.post('/purchase-bills', requirePermission('ERP_TX_MANAGE'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = z
      .object({
        branchId: z.string().min(1),
        billNumber: z.string().min(2),
        supplierId: z.string().min(1),
        billDate: z.string(),
        dueDate: z.string(),
        lines: z
          .array(
            z.object({
              itemId: z.string().optional(),
              description: z.string().min(1),
              qty: z.number().int().positive(),
              unitCostMinor: z.number().int().nonnegative(),
              taxRatePercent: z.number().min(0).max(100).optional(),
              postToInventory: z.boolean().optional(),
            })
          )
          .min(1),
      })
      .parse(req.body);
    const bill = await createAndPostPurchaseBill(req.user!, {
      ...parsed,
      billDate: new Date(parsed.billDate),
      dueDate: new Date(parsed.dueDate),
    });
    res.status(201).json({ success: true, data: bill });
  } catch (err) {
    next(err);
  }
});

router.post('/purchase-bills/:id/payment', requirePermission('ERP_TX_MANAGE'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = z
      .object({
        branchId: z.string().min(1),
        paymentNumber: z.string().min(2),
        paymentDate: z.string(),
        paymentMethod: z.enum(['CASH', 'BANK']),
        paymentAccountId: z.string().optional(),
        amountMinor: z.number().int().positive(),
      })
      .parse(req.body);
    const data = await recordSupplierPayment(req.user!, {
      ...parsed,
      billId: String(req.params.id),
      paymentDate: new Date(parsed.paymentDate),
    });
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// Expenses & Fixed Assets
router.get('/expenses', async (req: AuthenticatedRequest, res, next) => {
  try {
    const expenses = await ExpenseVoucher.find({ companyId: req.user!.companyId })
      .sort({ expenseDate: -1 })
      .lean();
    res.json({ success: true, data: expenses });
  } catch (err) {
    next(err);
  }
});

router.post('/expenses', requirePermission('ERP_TX_MANAGE'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = z
      .object({
        branchId: z.string().min(1),
        voucherNumber: z.string().min(2),
        expenseDate: z.string(),
        payee: z.string().min(2),
        description: z.string().min(2),
        expenseAccountId: z.string().optional(),
        paymentMethod: z.enum(['CASH', 'BANK']),
        paymentAccountId: z.string().optional(),
        amountMinor: z.number().int().positive(),
      })
      .parse(req.body);
    const voucher = await recordExpenseVoucher(req.user!, {
      ...parsed,
      expenseDate: new Date(parsed.expenseDate),
    });
    res.status(201).json({ success: true, data: voucher });
  } catch (err) {
    next(err);
  }
});

router.get('/assets', async (req: AuthenticatedRequest, res, next) => {
  try {
    const assets = await FixedAsset.find({ companyId: req.user!.companyId }).sort({ assetCode: 1 }).lean();
    res.json({ success: true, data: assets });
  } catch (err) {
    next(err);
  }
});

router.post('/assets', requirePermission('ERP_TX_MANAGE'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = z
      .object({
        branchId: z.string().min(1),
        assetCode: z.string().min(2),
        name: z.string().min(2),
        purchaseDate: z.string(),
        costMinor: z.number().int().positive(),
        salvageValueMinor: z.number().int().min(0).default(0),
        usefulLifeMonths: z.number().int().positive(),
      })
      .parse(req.body);
    const asset = await FixedAsset.create({
      ...parsed,
      purchaseDate: new Date(parsed.purchaseDate),
      companyId: req.user!.companyId,
      createdBy: req.user!.id,
    });
    res.status(201).json({ success: true, data: asset });
  } catch (err) {
    next(err);
  }
});

router.post('/assets/:id/depreciate', requirePermission('ERP_TX_MANAGE'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = z
      .object({
        depreciationDate: z.string(),
        amountMinor: z.number().int().positive().optional(),
      })
      .parse(req.body);
    const data = await runAssetDepreciation(
      req.user!,
      String(req.params.id),
      new Date(parsed.depreciationDate),
      parsed.amountMinor
    );
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

export default router;

