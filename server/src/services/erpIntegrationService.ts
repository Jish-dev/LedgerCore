import { ClientSession, Types } from 'mongoose';
import { runInTransaction } from '../config/db';
import { AuthUserContext } from '../middleware/auth';
import { AccountingBook } from '../models/AccountingBook';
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
import { BadRequestError, ConflictError, NotFoundError } from '../utils/errors';
import { percentMinor } from '../utils/money';
import { createJournalInSession, reverseJournalInSession } from './accountingEngine';

function requireMapping(
  mappings: Record<string, Types.ObjectId | undefined>,
  key: string,
  label: string
): string {
  const val = mappings[key];
  if (!val) {
    throw new BadRequestError(`Default account mapping for "${label}" (${key}) is not configured`);
  }
  return String(val);
}

export async function createAndPostSalesInvoice(
  actor: AuthUserContext,
  input: {
    branchId: string;
    invoiceNumber: string;
    customerId: string;
    invoiceDate: Date;
    dueDate: Date;
    lines: Array<{
      itemId?: string;
      description: string;
      qty: number;
      unitPriceMinor: number;
      taxRatePercent?: number;
    }>;
  }
) {
  return runInTransaction(async (session: ClientSession | null) => {
    const book = await AccountingBook.findOne({ companyId: actor.companyId, status: 'ACTIVE' }).session(
      session
    );
    if (!book) throw new NotFoundError('Accounting book not initialized');

    const customer = await Customer.findOne({
      _id: input.customerId,
      companyId: actor.companyId,
      isActive: true,
    }).session(session);
    if (!customer) throw new NotFoundError('Active customer not found');

    let subtotalMinor = 0;
    let taxMinor = 0;
    let totalCogsMinor = 0;
    const processedLines = [];

    for (const rawLine of input.lines) {
      let unitCostMinor = 0;
      if (rawLine.itemId) {
        const item = await InventoryItem.findOne({
          _id: rawLine.itemId,
          companyId: actor.companyId,
          isActive: true,
        }).session(session);
        if (!item) throw new NotFoundError(`Inventory item ${rawLine.itemId} not found`);
        if (item.quantityOnHand < rawLine.qty) {
          throw new BadRequestError(
            `Insufficient stock for "${item.name}": available ${item.quantityOnHand}, requested ${rawLine.qty}`
          );
        }
        unitCostMinor = item.unitCostMinor;
        item.quantityOnHand -= rawLine.qty;
        await item.save({ session: session || undefined });
        totalCogsMinor += unitCostMinor * rawLine.qty;
      }

      const lineNetMinor = rawLine.qty * rawLine.unitPriceMinor;
      const taxRate = rawLine.taxRatePercent || 0;
      const lineTaxMinor = taxRate > 0 ? percentMinor(lineNetMinor, taxRate) : 0;

      subtotalMinor += lineNetMinor;
      taxMinor += lineTaxMinor;
      processedLines.push({
        itemId: rawLine.itemId ? new Types.ObjectId(rawLine.itemId) : undefined,
        description: rawLine.description,
        qty: rawLine.qty,
        unitPriceMinor: rawLine.unitPriceMinor,
        unitCostMinor,
        taxRatePercent: taxRate,
        lineNetMinor,
        lineTaxMinor,
      });
    }

    const totalMinor = subtotalMinor + taxMinor;
    if (totalMinor <= 0) throw new BadRequestError('Sales invoice total must be greater than zero');

    const [invoice] = await SalesInvoice.create(
      [
        {
          companyId: actor.companyId,
          branchId: input.branchId,
          invoiceNumber: input.invoiceNumber.trim(),
          customerId: customer._id,
          customerName: customer.name,
          invoiceDate: new Date(input.invoiceDate),
          dueDate: new Date(input.dueDate),
          lines: processedLines,
          subtotalMinor,
          taxMinor,
          totalMinor,
          paidMinor: 0,
          status: 'POSTED',
          accountingStatus: 'NOT_POSTED',
          createdBy: actor.id,
        },
      ],
      session ? { session } : undefined
    );

    const mappings = book.defaultMappings as unknown as Record<string, Types.ObjectId | undefined>;
    const arAccId = requireMapping(mappings, 'accountsReceivableAccountId', 'Accounts Receivable');
    const revAccId = requireMapping(mappings, 'salesRevenueAccountId', 'Sales Revenue');

    const journalLines: Array<{
      accountId: string;
      narration: string;
      debitMinor: number;
      creditMinor: number;
    }> = [
      {
        accountId: arAccId,
        narration: `AR - ${customer.name} (${invoice.invoiceNumber})`,
        debitMinor: totalMinor,
        creditMinor: 0,
      },
      {
        accountId: revAccId,
        narration: `Sales Revenue - ${invoice.invoiceNumber}`,
        debitMinor: 0,
        creditMinor: subtotalMinor,
      },
    ];

    if (taxMinor > 0) {
      const taxPayableId = requireMapping(mappings, 'taxPayableAccountId', 'Output Tax Payable');
      journalLines.push({
        accountId: taxPayableId,
        narration: `Output Tax - ${invoice.invoiceNumber}`,
        debitMinor: 0,
        creditMinor: taxMinor,
      });
    }

    const salesJournal = await createJournalInSession(
      actor,
      {
        branchId: input.branchId,
        journalDate: new Date(input.invoiceDate),
        sourceModule: 'SALES_INVOICE',
        sourceTransactionId: String(invoice._id),
        idempotencyKey: `SALES_INVOICE:${String(invoice._id)}`,
        referenceNumber: invoice.invoiceNumber,
        description: `Credit Sale to ${customer.name} (${invoice.invoiceNumber})`,
        lines: journalLines,
        action: book.postingSettings.autoPostSystemJournals ? 'POST' : 'SUBMIT',
      },
      session
    );

    invoice.journalId = salesJournal._id as Types.ObjectId;

    if (totalCogsMinor > 0) {
      const cogsAccId = requireMapping(mappings, 'cogsAccountId', 'Cost of Goods Sold');
      const invAccId = requireMapping(mappings, 'inventoryAccountId', 'Inventory Asset');
      const cogsJournal = await createJournalInSession(
        actor,
        {
          branchId: input.branchId,
          journalDate: new Date(input.invoiceDate),
          sourceModule: 'INVENTORY_COGS',
          sourceTransactionId: String(invoice._id),
          idempotencyKey: `INVENTORY_COGS:${String(invoice._id)}`,
          referenceNumber: invoice.invoiceNumber,
          description: `Inventory COGS recognition for ${invoice.invoiceNumber}`,
          lines: [
            {
              accountId: cogsAccId,
              narration: `COGS - ${invoice.invoiceNumber}`,
              debitMinor: totalCogsMinor,
              creditMinor: 0,
            },
            {
              accountId: invAccId,
              narration: `Inventory reduction - ${invoice.invoiceNumber}`,
              debitMinor: 0,
              creditMinor: totalCogsMinor,
            },
          ],
          action: book.postingSettings.autoPostSystemJournals ? 'POST' : 'SUBMIT',
        },
        session
      );
      invoice.cogsJournalId = cogsJournal._id as Types.ObjectId;
    }

    invoice.accountingStatus = 'POSTED';
    await invoice.save({ session: session || undefined });
    return invoice;
  });
}

export async function recordCustomerReceipt(
  actor: AuthUserContext,
  input: {
    branchId: string;
    receiptNumber: string;
    invoiceId: string;
    receiptDate: Date;
    paymentMethod: 'CASH' | 'BANK';
    depositAccountId?: string;
    amountMinor: number;
  }
) {
  return runInTransaction(async (session) => {
    const book = await AccountingBook.findOne({ companyId: actor.companyId, status: 'ACTIVE' }).session(
      session
    );
    if (!book) throw new NotFoundError('Accounting book not initialized');

    const invoice = await SalesInvoice.findOne({
      _id: input.invoiceId,
      companyId: actor.companyId,
    }).session(session);
    if (!invoice) throw new NotFoundError('Sales invoice not found');
    if (invoice.status === 'RETURNED' || invoice.status === 'DRAFT') {
      throw new BadRequestError(`Cannot record receipt for invoice in status ${invoice.status}`);
    }

    const remainingMinor = invoice.totalMinor - invoice.paidMinor;
    if (input.amountMinor <= 0 || input.amountMinor > remainingMinor) {
      throw new BadRequestError(
        `Receipt amount (${input.amountMinor}) must be between 1 and remaining balance (${remainingMinor})`
      );
    }

    const mappings = book.defaultMappings as unknown as Record<string, Types.ObjectId | undefined>;
    const cashOrBankId =
      input.depositAccountId ||
      (input.paymentMethod === 'CASH'
        ? requireMapping(mappings, 'cashAccountId', 'Cash Account')
        : requireMapping(mappings, 'bankAccountId', 'Bank Account'));
    const arAccId = requireMapping(mappings, 'accountsReceivableAccountId', 'Accounts Receivable');

    const [receipt] = await CustomerReceipt.create(
      [
        {
          companyId: actor.companyId,
          branchId: input.branchId,
          receiptNumber: input.receiptNumber.trim(),
          customerId: invoice.customerId,
          invoiceId: invoice._id,
          receiptDate: new Date(input.receiptDate),
          paymentMethod: input.paymentMethod,
          depositAccountId: new Types.ObjectId(cashOrBankId),
          amountMinor: input.amountMinor,
          status: 'POSTED',
          accountingStatus: 'NOT_POSTED',
          createdBy: actor.id,
        },
      ],
      session ? { session } : undefined
    );

    const journal = await createJournalInSession(
      actor,
      {
        branchId: input.branchId,
        journalDate: new Date(input.receiptDate),
        sourceModule: 'CUSTOMER_RECEIPT',
        sourceTransactionId: String(receipt._id),
        idempotencyKey: `CUSTOMER_RECEIPT:${String(receipt._id)}`,
        referenceNumber: receipt.receiptNumber,
        description: `Customer Receipt ${receipt.receiptNumber} for Invoice ${invoice.invoiceNumber}`,
        lines: [
          {
            accountId: cashOrBankId,
            narration: `${input.paymentMethod} receipt - ${receipt.receiptNumber}`,
            debitMinor: input.amountMinor,
            creditMinor: 0,
          },
          {
            accountId: arAccId,
            narration: `AR settlement - ${invoice.invoiceNumber}`,
            debitMinor: 0,
            creditMinor: input.amountMinor,
          },
        ],
        action: book.postingSettings.autoPostSystemJournals ? 'POST' : 'SUBMIT',
      },
      session
    );

    receipt.journalId = journal._id as Types.ObjectId;
    receipt.accountingStatus = 'POSTED';
    await receipt.save({ session: session || undefined });

    invoice.paidMinor += input.amountMinor;
    invoice.status = invoice.paidMinor >= invoice.totalMinor ? 'PAID' : 'PARTIALLY_PAID';
    await invoice.save({ session: session || undefined });

    return { receipt, invoice };
  });
}

export async function processSalesReturn(
  actor: AuthUserContext,
  invoiceId: string,
  reason: string
) {
  return runInTransaction(async (session) => {
    const book = await AccountingBook.findOne({ companyId: actor.companyId, status: 'ACTIVE' }).session(
      session
    );
    if (!book) throw new NotFoundError('Accounting book not initialized');

    const invoice = await SalesInvoice.findOne({
      _id: invoiceId,
      companyId: actor.companyId,
    }).session(session);
    if (!invoice) throw new NotFoundError('Sales invoice not found');
    if (invoice.status === 'RETURNED') throw new ConflictError('Invoice already returned');
    if (invoice.paidMinor > 0) {
      throw new BadRequestError('Cannot full-return a partially/fully paid invoice; refund receipt first');
    }

    const mappings = book.defaultMappings as unknown as Record<string, Types.ObjectId | undefined>;
    const arAccId = requireMapping(mappings, 'accountsReceivableAccountId', 'Accounts Receivable');
    const returnAccId =
      mappings.salesReturnAccountId
        ? String(mappings.salesReturnAccountId)
        : requireMapping(mappings, 'salesRevenueAccountId', 'Sales Revenue');

    const lines = [
      {
        accountId: returnAccId,
        narration: `Sales Return - ${invoice.invoiceNumber}`,
        debitMinor: invoice.subtotalMinor,
        creditMinor: 0,
      },
      {
        accountId: arAccId,
        narration: `AR credit note - ${invoice.invoiceNumber}`,
        debitMinor: 0,
        creditMinor: invoice.totalMinor,
      },
    ];

    if (invoice.taxMinor > 0) {
      const taxPayableId = requireMapping(mappings, 'taxPayableAccountId', 'Output Tax Payable');
      lines.push({
        accountId: taxPayableId,
        narration: `Output Tax reversal - ${invoice.invoiceNumber}`,
        debitMinor: invoice.taxMinor,
        creditMinor: 0,
      });
    }

    const returnJournal = await createJournalInSession(
      actor,
      {
        branchId: String(invoice.branchId),
        journalDate: new Date(),
        sourceModule: 'SALES_RETURN',
        sourceTransactionId: String(invoice._id),
        idempotencyKey: `SALES_RETURN:${String(invoice._id)}`,
        referenceNumber: `CN-${invoice.invoiceNumber}`,
        description: `Sales Return / Credit Note for ${invoice.invoiceNumber}: ${reason}`,
        lines,
        action: 'POST',
      },
      session
    );

    // Restore inventory & reverse COGS if applicable
    let totalCogsMinor = 0;
    for (const line of invoice.lines) {
      if (line.itemId) {
        await InventoryItem.updateOne(
          { _id: line.itemId },
          { $inc: { quantityOnHand: line.qty } },
          session ? { session } : undefined
        );
        totalCogsMinor += line.unitCostMinor * line.qty;
      }
    }

    if (totalCogsMinor > 0 && invoice.cogsJournalId) {
      await reverseJournalInSession(
        actor,
        String(invoice.cogsJournalId),
        { reversalDate: new Date(), reason: `Sales Return ${invoice.invoiceNumber}` },
        session
      );
    }

    invoice.status = 'RETURNED';
    invoice.returnJournalId = returnJournal._id as Types.ObjectId;
    await invoice.save({ session: session || undefined });

    return invoice;
  });
}

export async function cancelSalesInvoice(
  actor: AuthUserContext,
  invoiceId: string,
  reason: string
) {
  return runInTransaction(async (session) => {
    const invoice = await SalesInvoice.findOne({
      _id: invoiceId,
      companyId: actor.companyId,
    }).session(session);
    if (!invoice) throw new NotFoundError('Sales invoice not found');
    if (invoice.status === 'CANCELLED') throw new ConflictError('Invoice is already cancelled');
    if (invoice.status !== 'POSTED') {
      throw new BadRequestError('Only unpaid POSTED invoices can be cancelled');
    }
    if (invoice.paidMinor > 0) {
      throw new BadRequestError('Invoices with recorded payments cannot be cancelled');
    }
    if (!reason?.trim()) throw new BadRequestError('Cancellation reason is required');

    if (invoice.journalId) {
      await reverseJournalInSession(
        actor,
        String(invoice.journalId),
        { reversalDate: new Date(), reason: `Cancel Invoice ${invoice.invoiceNumber}: ${reason.trim()}` },
        session
      );
    }

    if (invoice.cogsJournalId) {
      await reverseJournalInSession(
        actor,
        String(invoice.cogsJournalId),
        { reversalDate: new Date(), reason: `Cancel Invoice ${invoice.invoiceNumber}: ${reason.trim()}` },
        session
      );
    }

    for (const line of invoice.lines) {
      if (line.itemId) {
        await InventoryItem.updateOne(
          { _id: line.itemId },
          { $inc: { quantityOnHand: line.qty } },
          session ? { session } : undefined
        );
      }
    }

    invoice.status = 'CANCELLED';
    invoice.accountingStatus = 'REVERSED';
    invoice.cancelledBy = new Types.ObjectId(actor.id);
    invoice.cancelledAt = new Date();
    invoice.cancellationReason = reason.trim();
    await invoice.save({ session: session || undefined });

    return invoice;
  });
}

export async function createAndPostPurchaseBill(
  actor: AuthUserContext,
  input: {
    branchId: string;
    billNumber: string;
    supplierId: string;
    billDate: Date;
    dueDate: Date;
    lines: Array<{
      itemId?: string;
      description: string;
      qty: number;
      unitCostMinor: number;
      taxRatePercent?: number;
      postToInventory?: boolean;
    }>;
  }
) {
  return runInTransaction(async (session) => {
    const book = await AccountingBook.findOne({ companyId: actor.companyId, status: 'ACTIVE' }).session(
      session
    );
    if (!book) throw new NotFoundError('Accounting book not initialized');

    const supplier = await Supplier.findOne({
      _id: input.supplierId,
      companyId: actor.companyId,
      isActive: true,
    }).session(session);
    if (!supplier) throw new NotFoundError('Active supplier not found');

    let subtotalMinor = 0;
    let inventoryPortionMinor = 0;
    let expensePortionMinor = 0;
    let taxMinor = 0;
    const processedLines = [];

    for (const rawLine of input.lines) {
      const lineNetMinor = rawLine.qty * rawLine.unitCostMinor;
      const taxRate = rawLine.taxRatePercent || 0;
      const lineTaxMinor = taxRate > 0 ? percentMinor(lineNetMinor, taxRate) : 0;
      const postToInventory = rawLine.postToInventory ?? Boolean(rawLine.itemId);

      if (rawLine.itemId && postToInventory) {
        const item = await InventoryItem.findOne({
          _id: rawLine.itemId,
          companyId: actor.companyId,
          isActive: true,
        }).session(session);
        if (!item) throw new NotFoundError(`Inventory item ${rawLine.itemId} not found`);
        item.quantityOnHand += rawLine.qty;
        item.unitCostMinor = rawLine.unitCostMinor;
        await item.save({ session: session || undefined });
      }

      if (postToInventory) {
        inventoryPortionMinor += lineNetMinor;
      } else {
        expensePortionMinor += lineNetMinor;
      }

      subtotalMinor += lineNetMinor;
      taxMinor += lineTaxMinor;

      processedLines.push({
        itemId: rawLine.itemId ? new Types.ObjectId(rawLine.itemId) : undefined,
        description: rawLine.description,
        qty: rawLine.qty,
        unitCostMinor: rawLine.unitCostMinor,
        taxRatePercent: taxRate,
        lineNetMinor,
        lineTaxMinor,
        postToInventory,
      });
    }

    const totalMinor = subtotalMinor + taxMinor;
    if (totalMinor <= 0) throw new BadRequestError('Purchase bill total must be greater than zero');

    const [bill] = await PurchaseBill.create(
      [
        {
          companyId: actor.companyId,
          branchId: input.branchId,
          billNumber: input.billNumber.trim(),
          supplierId: supplier._id,
          supplierName: supplier.name,
          billDate: new Date(input.billDate),
          dueDate: new Date(input.dueDate),
          lines: processedLines,
          subtotalMinor,
          taxMinor,
          totalMinor,
          paidMinor: 0,
          status: 'POSTED',
          accountingStatus: 'NOT_POSTED',
          createdBy: actor.id,
        },
      ],
      session ? { session } : undefined
    );

    const mappings = book.defaultMappings as unknown as Record<string, Types.ObjectId | undefined>;
    const apAccId = requireMapping(mappings, 'accountsPayableAccountId', 'Accounts Payable');

    const journalLines: Array<{
      accountId: string;
      narration: string;
      debitMinor: number;
      creditMinor: number;
    }> = [];

    if (inventoryPortionMinor > 0) {
      const invAccId = requireMapping(mappings, 'inventoryAccountId', 'Inventory Asset');
      journalLines.push({
        accountId: invAccId,
        narration: `Inventory purchase - ${bill.billNumber}`,
        debitMinor: inventoryPortionMinor,
        creditMinor: 0,
      });
    }
    if (expensePortionMinor > 0) {
      const expAccId = requireMapping(mappings, 'expenseAccountId', 'Expense Account');
      journalLines.push({
        accountId: expAccId,
        narration: `Operating purchase - ${bill.billNumber}`,
        debitMinor: expensePortionMinor,
        creditMinor: 0,
      });
    }
    if (taxMinor > 0) {
      const taxRecId = requireMapping(mappings, 'taxReceivableAccountId', 'Recoverable Input Tax');
      journalLines.push({
        accountId: taxRecId,
        narration: `Recoverable Input Tax - ${bill.billNumber}`,
        debitMinor: taxMinor,
        creditMinor: 0,
      });
    }

    journalLines.push({
      accountId: apAccId,
      narration: `AP - ${supplier.name} (${bill.billNumber})`,
      debitMinor: 0,
      creditMinor: totalMinor,
    });

    const journal = await createJournalInSession(
      actor,
      {
        branchId: input.branchId,
        journalDate: new Date(input.billDate),
        sourceModule: 'PURCHASE_BILL',
        sourceTransactionId: String(bill._id),
        idempotencyKey: `PURCHASE_BILL:${String(bill._id)}`,
        referenceNumber: bill.billNumber,
        description: `Credit Purchase from ${supplier.name} (${bill.billNumber})`,
        lines: journalLines,
        action: book.postingSettings.autoPostSystemJournals ? 'POST' : 'SUBMIT',
      },
      session
    );

    bill.journalId = journal._id as Types.ObjectId;
    bill.accountingStatus = 'POSTED';
    await bill.save({ session: session || undefined });

    return bill;
  });
}

export async function recordSupplierPayment(
  actor: AuthUserContext,
  input: {
    branchId: string;
    paymentNumber: string;
    billId: string;
    paymentDate: Date;
    paymentMethod: 'CASH' | 'BANK';
    paymentAccountId?: string;
    amountMinor: number;
  }
) {
  return runInTransaction(async (session) => {
    const book = await AccountingBook.findOne({ companyId: actor.companyId, status: 'ACTIVE' }).session(
      session
    );
    if (!book) throw new NotFoundError('Accounting book not initialized');

    const bill = await PurchaseBill.findOne({
      _id: input.billId,
      companyId: actor.companyId,
    }).session(session);
    if (!bill) throw new NotFoundError('Purchase bill not found');

    const remainingMinor = bill.totalMinor - bill.paidMinor;
    if (input.amountMinor <= 0 || input.amountMinor > remainingMinor) {
      throw new BadRequestError(
        `Payment amount (${input.amountMinor}) must be between 1 and remaining balance (${remainingMinor})`
      );
    }

    const mappings = book.defaultMappings as unknown as Record<string, Types.ObjectId | undefined>;
    const cashOrBankId =
      input.paymentAccountId ||
      (input.paymentMethod === 'CASH'
        ? requireMapping(mappings, 'cashAccountId', 'Cash Account')
        : requireMapping(mappings, 'bankAccountId', 'Bank Account'));
    const apAccId = requireMapping(mappings, 'accountsPayableAccountId', 'Accounts Payable');

    const [payment] = await SupplierPayment.create(
      [
        {
          companyId: actor.companyId,
          branchId: input.branchId,
          paymentNumber: input.paymentNumber.trim(),
          supplierId: bill.supplierId,
          billId: bill._id,
          paymentDate: new Date(input.paymentDate),
          paymentMethod: input.paymentMethod,
          paymentAccountId: new Types.ObjectId(cashOrBankId),
          amountMinor: input.amountMinor,
          status: 'POSTED',
          accountingStatus: 'NOT_POSTED',
          createdBy: actor.id,
        },
      ],
      session ? { session } : undefined
    );

    const journal = await createJournalInSession(
      actor,
      {
        branchId: input.branchId,
        journalDate: new Date(input.paymentDate),
        sourceModule: 'SUPPLIER_PAYMENT',
        sourceTransactionId: String(payment._id),
        idempotencyKey: `SUPPLIER_PAYMENT:${String(payment._id)}`,
        referenceNumber: payment.paymentNumber,
        description: `Supplier Payment ${payment.paymentNumber} for Bill ${bill.billNumber}`,
        lines: [
          {
            accountId: apAccId,
            narration: `AP settlement - ${bill.billNumber}`,
            debitMinor: input.amountMinor,
            creditMinor: 0,
          },
          {
            accountId: cashOrBankId,
            narration: `${input.paymentMethod} payment - ${payment.paymentNumber}`,
            debitMinor: 0,
            creditMinor: input.amountMinor,
          },
        ],
        action: book.postingSettings.autoPostSystemJournals ? 'POST' : 'SUBMIT',
      },
      session
    );

    payment.journalId = journal._id as Types.ObjectId;
    payment.accountingStatus = 'POSTED';
    await payment.save({ session: session || undefined });

    bill.paidMinor += input.amountMinor;
    bill.status = bill.paidMinor >= bill.totalMinor ? 'PAID' : 'PARTIALLY_PAID';
    await bill.save({ session: session || undefined });

    return { payment, bill };
  });
}

export async function recordExpenseVoucher(
  actor: AuthUserContext,
  input: {
    branchId: string;
    voucherNumber: string;
    expenseDate: Date;
    payee: string;
    description: string;
    expenseAccountId?: string;
    paymentMethod: 'CASH' | 'BANK';
    paymentAccountId?: string;
    amountMinor: number;
  }
) {
  return runInTransaction(async (session) => {
    const book = await AccountingBook.findOne({ companyId: actor.companyId, status: 'ACTIVE' }).session(
      session
    );
    if (!book) throw new NotFoundError('Accounting book not initialized');

    const mappings = book.defaultMappings as unknown as Record<string, Types.ObjectId | undefined>;
    const expAccId =
      input.expenseAccountId || requireMapping(mappings, 'expenseAccountId', 'Expense Account');
    const payAccId =
      input.paymentAccountId ||
      (input.paymentMethod === 'CASH'
        ? requireMapping(mappings, 'cashAccountId', 'Cash Account')
        : requireMapping(mappings, 'bankAccountId', 'Bank Account'));

    const [voucher] = await ExpenseVoucher.create(
      [
        {
          companyId: actor.companyId,
          branchId: input.branchId,
          voucherNumber: input.voucherNumber.trim(),
          expenseDate: new Date(input.expenseDate),
          payee: input.payee.trim(),
          description: input.description.trim(),
          expenseAccountId: new Types.ObjectId(expAccId),
          paymentMethod: input.paymentMethod,
          paymentAccountId: new Types.ObjectId(payAccId),
          amountMinor: input.amountMinor,
          status: 'POSTED',
          accountingStatus: 'NOT_POSTED',
          createdBy: actor.id,
        },
      ],
      session ? { session } : undefined
    );

    const journal = await createJournalInSession(
      actor,
      {
        branchId: input.branchId,
        journalDate: new Date(input.expenseDate),
        sourceModule: 'EXPENSE',
        sourceTransactionId: String(voucher._id),
        idempotencyKey: `EXPENSE:${String(voucher._id)}`,
        referenceNumber: voucher.voucherNumber,
        description: `Expense Payment to ${voucher.payee}: ${voucher.description}`,
        lines: [
          {
            accountId: expAccId,
            narration: voucher.description,
            debitMinor: input.amountMinor,
            creditMinor: 0,
          },
          {
            accountId: payAccId,
            narration: `${input.paymentMethod} disbursement - ${voucher.voucherNumber}`,
            debitMinor: 0,
            creditMinor: input.amountMinor,
          },
        ],
        action: book.postingSettings.autoPostSystemJournals ? 'POST' : 'SUBMIT',
      },
      session
    );

    voucher.journalId = journal._id as Types.ObjectId;
    voucher.accountingStatus = 'POSTED';
    await voucher.save({ session: session || undefined });

    return voucher;
  });
}

export async function runAssetDepreciation(
  actor: AuthUserContext,
  assetId: string,
  depreciationDate: Date,
  amountMinor?: number
) {
  return runInTransaction(async (session) => {
    const book = await AccountingBook.findOne({ companyId: actor.companyId, status: 'ACTIVE' }).session(
      session
    );
    if (!book) throw new NotFoundError('Accounting book not initialized');

    const asset = await FixedAsset.findOne({ _id: assetId, companyId: actor.companyId }).session(
      session
    );
    if (!asset || asset.status !== 'ACTIVE') {
      throw new NotFoundError('Active fixed asset not found');
    }

    const depreciableBase = asset.costMinor - asset.salvageValueMinor;
    const remaining = depreciableBase - asset.accumulatedDepreciationMinor;
    if (remaining <= 0) {
      throw new BadRequestError('Asset is already fully depreciated');
    }

    const monthlyDefault = Math.max(1, Math.floor(depreciableBase / asset.usefulLifeMonths));
    const depAmount = Math.min(remaining, amountMinor ?? monthlyDefault);

    const mappings = book.defaultMappings as unknown as Record<string, Types.ObjectId | undefined>;
    const depExpId = requireMapping(
      mappings,
      'depreciationExpenseAccountId',
      'Depreciation Expense'
    );
    const accDepId = requireMapping(
      mappings,
      'accumulatedDepreciationAccountId',
      'Accumulated Depreciation'
    );

    const depMonthKey = `${depreciationDate.getUTCFullYear()}-${String(
      depreciationDate.getUTCMonth() + 1
    ).padStart(2, '0')}`;

    const journal = await createJournalInSession(
      actor,
      {
        branchId: String(asset.branchId),
        journalDate: depreciationDate,
        sourceModule: 'DEPRECIATION',
        sourceTransactionId: String(asset._id),
        idempotencyKey: `DEPRECIATION:${String(asset._id)}:${depMonthKey}`,
        referenceNumber: `DEP-${asset.assetCode}-${depMonthKey}`,
        description: `Monthly depreciation for ${asset.assetCode} - ${asset.name}`,
        lines: [
          {
            accountId: depExpId,
            narration: `Depreciation expense (${asset.assetCode})`,
            debitMinor: depAmount,
            creditMinor: 0,
          },
          {
            accountId: accDepId,
            narration: `Accumulated depreciation (${asset.assetCode})`,
            debitMinor: 0,
            creditMinor: depAmount,
          },
        ],
        action: 'POST',
      },
      session
    );

    asset.accumulatedDepreciationMinor += depAmount;
    await asset.save({ session: session || undefined });

    return { asset, journal, depreciationMinor: depAmount };
  });
}

