import bcrypt from 'bcryptjs';
import { connectDB, disconnectDB } from '../config/db';
import { env } from '../config/env';
import { Branch } from '../models/Branch';
import { Company } from '../models/Company';
import { Currency } from '../models/Currency';
import { AccountingBook } from '../models/AccountingBook';
import { AccountingPeriod } from '../models/AccountingPeriod';
import { JournalEntry } from '../models/JournalEntry';
import { Account } from '../models/Account';
import {
  Customer,
  ExpenseVoucher,
  FixedAsset,
  InventoryItem,
  PurchaseBill,
  SalesInvoice,
  Supplier,
} from '../models/ErpEntities';
import { User } from '../models/User';
import { initializeAccountingBook } from '../services/bookInitService';

export async function seedBaseErpData() {
  // Currencies
  const currencies = [
    { code: 'USD', name: 'US Dollar', symbol: '$', precision: 2, exchangeRateToBase: 1 },
    { code: 'INR', name: 'Indian Rupee', symbol: '₹', precision: 2, exchangeRateToBase: 84 },
    { code: 'EUR', name: 'Euro', symbol: '€', precision: 2, exchangeRateToBase: 0.92 },
    { code: 'GBP', name: 'British Pound', symbol: '£', precision: 2, exchangeRateToBase: 0.79 },
    { code: 'JPY', name: 'Japanese Yen', symbol: '¥', precision: 0, exchangeRateToBase: 156 },
    { code: 'CNY', name: 'Chinese Yuan', symbol: '¥', precision: 2, exchangeRateToBase: 7.25 },
    { code: 'AED', name: 'United Arab Emirates Dirham', symbol: 'د.إ', precision: 2, exchangeRateToBase: 3.67 },
    { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', precision: 2, exchangeRateToBase: 1.52 },
    { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$', precision: 2, exchangeRateToBase: 1.36 },
    { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF', precision: 2, exchangeRateToBase: 0.89 },
    { code: 'HKD', name: 'Hong Kong Dollar', symbol: 'HK$', precision: 2, exchangeRateToBase: 7.82 },
    { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', precision: 2, exchangeRateToBase: 1.35 },
    { code: 'NZD', name: 'New Zealand Dollar', symbol: 'NZ$', precision: 2, exchangeRateToBase: 1.67 },
    { code: 'SAR', name: 'Saudi Riyal', symbol: 'ر.س', precision: 2, exchangeRateToBase: 3.75 },
    { code: 'KWD', name: 'Kuwaiti Dinar', symbol: 'د.ك', precision: 3, exchangeRateToBase: 0.31 },
    { code: 'BDT', name: 'Bangladeshi Taka', symbol: '৳', precision: 2, exchangeRateToBase: 110 },
    { code: 'PKR', name: 'Pakistani Rupee', symbol: '₨', precision: 2, exchangeRateToBase: 278 },
    { code: 'LKR', name: 'Sri Lankan Rupee', symbol: 'Rs', precision: 2, exchangeRateToBase: 300 },
    { code: 'MYR', name: 'Malaysian Ringgit', symbol: 'RM', precision: 2, exchangeRateToBase: 4.45 },
    { code: 'THB', name: 'Thai Baht', symbol: '฿', precision: 2, exchangeRateToBase: 35 },
    { code: 'IDR', name: 'Indonesian Rupiah', symbol: 'Rp', precision: 2, exchangeRateToBase: 16300 },
    { code: 'PHP', name: 'Philippine Peso', symbol: '₱', precision: 2, exchangeRateToBase: 58 },
    { code: 'KRW', name: 'South Korean Won', symbol: '₩', precision: 0, exchangeRateToBase: 1430 },
    { code: 'TWD', name: 'New Taiwan Dollar', symbol: 'NT$', precision: 2, exchangeRateToBase: 32 },
    { code: 'TRY', name: 'Turkish Lira', symbol: '₺', precision: 2, exchangeRateToBase: 34 },
    { code: 'RUB', name: 'Russian Ruble', symbol: '₽', precision: 2, exchangeRateToBase: 95 },
    { code: 'PLN', name: 'Polish Zloty', symbol: 'zł', precision: 2, exchangeRateToBase: 4 },
    { code: 'CZK', name: 'Czech Koruna', symbol: 'Kč', precision: 2, exchangeRateToBase: 23 },
    { code: 'HUF', name: 'Hungarian Forint', symbol: 'Ft', precision: 2, exchangeRateToBase: 390 },
    { code: 'RON', name: 'Romanian Leu', symbol: 'lei', precision: 2, exchangeRateToBase: 4.57 },
    { code: 'DKK', name: 'Danish Krone', symbol: 'kr', precision: 2, exchangeRateToBase: 6.87 },
    { code: 'NOK', name: 'Norwegian Krone', symbol: 'kr', precision: 2, exchangeRateToBase: 10.8 },
    { code: 'SEK', name: 'Swedish Krona', symbol: 'kr', precision: 2, exchangeRateToBase: 10.5 },
    { code: 'ZAR', name: 'South African Rand', symbol: 'R', precision: 2, exchangeRateToBase: 18.2 },
    { code: 'EGP', name: 'Egyptian Pound', symbol: 'E£', precision: 2, exchangeRateToBase: 49 },
    { code: 'MAD', name: 'Moroccan Dirham', symbol: 'د.م.', precision: 2, exchangeRateToBase: 9.8 },
    { code: 'NGN', name: 'Nigerian Naira', symbol: '₦', precision: 2, exchangeRateToBase: 1550 },
    { code: 'GHS', name: 'Ghanaian Cedi', symbol: 'GH₵', precision: 2, exchangeRateToBase: 15.5 },
    { code: 'KES', name: 'Kenyan Shilling', symbol: 'KSh', precision: 2, exchangeRateToBase: 129 },
    { code: 'BRL', name: 'Brazilian Real', symbol: 'R$', precision: 2, exchangeRateToBase: 5.5 },
    { code: 'MXN', name: 'Mexican Peso', symbol: 'Mex$', precision: 2, exchangeRateToBase: 17 },
    { code: 'ARS', name: 'Argentine Peso', symbol: '$', precision: 2, exchangeRateToBase: 1050 },
    { code: 'CLP', name: 'Chilean Peso', symbol: '$', precision: 0, exchangeRateToBase: 950 },
    { code: 'COP', name: 'Colombian Peso', symbol: '$', precision: 2, exchangeRateToBase: 4100 },
    { code: 'PEN', name: 'Peruvian Sol', symbol: 'S/', precision: 2, exchangeRateToBase: 3.75 },
    { code: 'UYU', name: 'Uruguayan Peso', symbol: '$U', precision: 2, exchangeRateToBase: 41 },
    { code: 'ILS', name: 'Israeli New Shekel', symbol: '₪', precision: 2, exchangeRateToBase: 3.7 },
    { code: 'XOF', name: 'West African CFA Franc', symbol: 'CFA', precision: 0, exchangeRateToBase: 603 },
    { code: 'XAF', name: 'Central African CFA Franc', symbol: 'FCFA', precision: 0, exchangeRateToBase: 603 },
  ];
  for (const c of currencies) {
    await Currency.updateOne({ code: c.code }, { $setOnInsert: c }, { upsert: true });
  }

  // Primary Company
  let company = await Company.findOne({ code: 'ACME' });
  if (!company) {
    company = await Company.create({
      code: 'ACME',
      name: 'Acme Global Industries Ltd',
      taxId: 'TAX-US-99281',
      email: 'finance@acmeglobal.example',
      phone: '+1-555-0190',
      address: '100 Enterprise Plaza, New York, NY',
      baseCurrency: 'INR',
      fiscalYearStartMonth: 1,
      isActive: true,
    });
  } else if (company.baseCurrency !== 'INR') {
    company.baseCurrency = 'INR';
    await company.save();
  }

  // Branches
  let hq = await Branch.findOne({ companyId: company._id, code: 'HQ' });
  if (!hq) {
    hq = await Branch.create({
      companyId: company._id,
      code: 'HQ',
      name: 'Head Office',
      address: '100 Enterprise Plaza, NY',
      isHeadOffice: true,
      isActive: true,
    });
  }
  let west = await Branch.findOne({ companyId: company._id, code: 'WEST' });
  if (!west) {
    west = await Branch.create({
      companyId: company._id,
      code: 'WEST',
      name: 'West Coast Branch',
      address: '450 Market St, San Francisco, CA',
      isHeadOffice: false,
      isActive: true,
    });
  }

  // Users across RBAC roles
  const passwordHash = await bcrypt.hash('Password123!', 10);
  const demoUsers = [
    { name: 'Alice Admin', email: 'admin@erp.local', role: 'ACCOUNTING_ADMIN' as const },
    { name: 'Bob Accountant', email: 'accountant@erp.local', role: 'ACCOUNTANT' as const },
    { name: 'Carol Creator', email: 'creator@erp.local', role: 'JOURNAL_CREATOR' as const },
    { name: 'Dave Approver', email: 'approver@erp.local', role: 'JOURNAL_APPROVER' as const },
    { name: 'Eve Auditor', email: 'auditor@erp.local', role: 'AUDITOR' as const },
  ];

  for (const u of demoUsers) {
    await User.updateOne(
      { email: u.email },
      {
        $set: {
          name: u.name,
          email: u.email,
          passwordHash,
          role: u.role,
          companyId: company._id,
          allowedBranchIds: [],
          isActive: true,
        },
      },
      { upsert: true }
    );
  }

  // Customers
  const customers = [
    { code: 'CUST-001', name: 'Northstar Retail Corp', email: 'ap@northstar.example' },
    { code: 'CUST-002', name: 'Horizon Logistics LLC', email: 'billing@horizon.example' },
    { code: 'CUST-003', name: 'BlueWave Technologies', email: 'accounts@bluewave.example', phone: '+1-555-0142' },
    { code: 'CUST-004', name: 'Summit Office Supplies', email: 'finance@summit.example', creditLimitMinor: 500000 },
    { code: 'CUST-005', name: 'GreenLeaf Hospitality', email: 'payables@greenleaf.example', creditLimitMinor: 750000 },
    { code: 'CUST-006', name: 'Atlas Research Partners', email: 'billing@atlasresearch.example', creditLimitMinor: 900000 },
    { code: 'CUST-007', name: 'Cedar Medical Clinic', email: 'accounts@cedarclinic.example', creditLimitMinor: 600000 },
  ];
  for (const cust of customers) {
    await Customer.updateOne(
      { companyId: company._id, code: cust.code },
      { $setOnInsert: { ...cust, companyId: company._id, isActive: true } },
      { upsert: true }
    );
  }

  // Suppliers
  const suppliers = [
    { code: 'SUP-001', name: 'Apex Hardware Manufacturing', email: 'ar@apexhw.example' },
    { code: 'SUP-002', name: 'CloudCore Infrastructure Inc', email: 'billing@cloudcore.example' },
    { code: 'SUP-003', name: 'Metro Office Systems', email: 'sales@metrooffice.example', phone: '+1-555-0188' },
    { code: 'SUP-004', name: 'Pacific Utilities', email: 'billing@pacificutilities.example' },
    { code: 'SUP-005', name: 'Northwind Logistics', email: 'dispatch@northwind.example' },
    { code: 'SUP-006', name: 'Global Telecom Services', email: 'billing@globaltelecom.example' },
    { code: 'SUP-007', name: 'Prime Safety Equipment', email: 'orders@primesafety.example' },
  ];
  for (const sup of suppliers) {
    await Supplier.updateOne(
      { companyId: company._id, code: sup.code },
      { $setOnInsert: { ...sup, companyId: company._id, isActive: true } },
      { upsert: true }
    );
  }

  // Inventory items (amounts in minor units: cents)
  const items = [
    {
      sku: 'SKU-LAPTOP-15',
      name: 'Enterprise Workstation Pro 15',
      unitCostMinor: 80000,
      unitPriceMinor: 125000,
      quantityOnHand: 40,
    },
    {
      sku: 'SKU-ROUTER-X1',
      name: 'Managed SD-WAN Gateway X1',
      unitCostMinor: 25000,
      unitPriceMinor: 45000,
      quantityOnHand: 75,
    },
    { sku: 'SKU-MONITOR-27', name: '27-inch Business Monitor', unitCostMinor: 18000, unitPriceMinor: 32000, quantityOnHand: 60 },
    { sku: 'SKU-DOCK-DUAL', name: 'Dual-Display USB-C Dock', unitCostMinor: 9500, unitPriceMinor: 17000, quantityOnHand: 120 },
    { sku: 'SKU-PRINTER-LASER', name: 'Office Laser Printer', unitCostMinor: 22000, unitPriceMinor: 39000, quantityOnHand: 28 },
    { sku: 'SKU-CHAIR-EXEC', name: 'Executive Ergonomic Chair', unitCostMinor: 32000, unitPriceMinor: 56000, quantityOnHand: 18 },
    { sku: 'SKU-HEADSET-PRO', name: 'Professional Wireless Headset', unitCostMinor: 7500, unitPriceMinor: 14500, quantityOnHand: 95 },
    { sku: 'SKU-WEBCAM-4K', name: '4K Conference Webcam', unitCostMinor: 12000, unitPriceMinor: 22000, quantityOnHand: 48 },
  ];
  for (const item of items) {
    await InventoryItem.updateOne(
      { companyId: company._id, sku: item.sku },
      { $setOnInsert: { ...item, companyId: company._id, isActive: true } },
      { upsert: true }
    );
  }

  // Fixed Asset
  const adminUser = await User.findOne({ email: 'admin@erp.local' });
  if (adminUser) {
    let accountingBook = await AccountingBook.findOne({ companyId: company._id, status: 'ACTIVE' });
    if (!accountingBook) {
      await initializeAccountingBook(
        {
          id: String(adminUser._id),
          name: adminUser.name,
          email: adminUser.email,
          role: adminUser.role,
          companyId: String(company._id),
          allowedBranchIds: [],
        },
        {
          bookName: 'Primary General Ledger',
          baseCurrency: 'INR',
          financialYearStartMonth: 1,
          accountingMethod: 'ACCRUAL',
          journalNumberPrefix: 'JRN',
          autoPostSystemJournals: true,
          requireManualJournalApproval: false,
          failIfExists: false,
        }
      );
      accountingBook = await AccountingBook.findOne({ companyId: company._id, status: 'ACTIVE' });
    }

    if (accountingBook) {
      const period = await AccountingPeriod.findOne({
        companyId: company._id,
        bookId: accountingBook._id,
        status: 'OPEN',
      }).sort({ startDate: 1 });

      if (period) {
        const mappings = accountingBook.defaultMappings || {};
        const mapAccount = async (accountId: unknown) =>
          accountId ? Account.findById(accountId).lean() : null;

        const cash = await mapAccount(mappings.cashAccountId);
        const ar = await mapAccount(mappings.accountsReceivableAccountId);
        const sales = await mapAccount(mappings.salesRevenueAccountId);
        const expense = await mapAccount(mappings.expenseAccountId);
        const bank = await mapAccount(mappings.bankAccountId);
        const ap = await mapAccount(mappings.accountsPayableAccountId);

        const addPostedJournal = async (
          journalNumber: string,
          description: string,
          debitAccount: Awaited<ReturnType<typeof mapAccount>>,
          creditAccount: Awaited<ReturnType<typeof mapAccount>>,
          amountMinor: number,
          sourceModule: 'MANUAL' | 'SALES_INVOICE' | 'PURCHASE_BILL' | 'EXPENSE'
        ) => {
          if (!debitAccount || !creditAccount) return;
          await JournalEntry.updateOne(
            { bookId: accountingBook!._id, journalNumber },
            {
              $setOnInsert: {
                companyId: company._id,
                branchId: hq._id,
                bookId: accountingBook!._id,
                periodId: period._id,
                journalNumber,
                journalDate: new Date(),
                sourceModule,
                referenceNumber: journalNumber,
                description,
                lines: [
                  {
                    lineNumber: 1,
                    accountId: debitAccount._id,
                    accountCode: debitAccount.code,
                    accountName: debitAccount.name,
                    debitMinor: amountMinor,
                    creditMinor: 0,
                  },
                  {
                    lineNumber: 2,
                    accountId: creditAccount._id,
                    accountCode: creditAccount.code,
                    accountName: creditAccount.name,
                    debitMinor: 0,
                    creditMinor: amountMinor,
                  },
                ],
                totalDebitMinor: amountMinor,
                totalCreditMinor: amountMinor,
                status: 'POSTED',
                createdBy: adminUser._id,
                postedBy: adminUser._id,
                postedAt: new Date(),
                attachments: [],
                auditHistory: [{
                  action: 'POSTED',
                  actorId: adminUser._id,
                  actorName: adminUser.name,
                  actorRole: adminUser.role,
                  notes: 'Created by demo data seed',
                  timestamp: new Date(),
                }],
              },
            },
            { upsert: true }
          );
        };

        await addPostedJournal('JRN-2026-001', 'Demo sales revenue entry', ar, sales, 393750, 'SALES_INVOICE');
        await addPostedJournal('JRN-2026-002', 'Demo operating expense entry', expense, bank, 125000, 'EXPENSE');
        await addPostedJournal('JRN-2026-003', 'Demo inventory purchase entry', mappings.inventoryAccountId ? await mapAccount(mappings.inventoryAccountId) : null, ap, 840000, 'PURCHASE_BILL');
      }
    }

    const fixedAssets = [
      { assetCode: 'FA-001', name: 'Automated Warehouse Conveyor System', costMinor: 6000000, salvageValueMinor: 600000, usefulLifeMonths: 60, branchId: hq._id },
      { assetCode: 'FA-002', name: 'Data Center Server Rack', costMinor: 2400000, salvageValueMinor: 240000, usefulLifeMonths: 48, branchId: west._id },
      { assetCode: 'FA-003', name: 'Executive Conference Room System', costMinor: 950000, salvageValueMinor: 95000, usefulLifeMonths: 36, branchId: hq._id },
    ];
    for (const asset of fixedAssets) {
      await FixedAsset.updateOne(
        { companyId: company._id, assetCode: asset.assetCode },
        {
          $setOnInsert: {
            companyId: company._id,
            branchId: asset.branchId,
            assetCode: asset.assetCode,
            name: asset.name,
            purchaseDate: new Date(Date.UTC(new Date().getUTCFullYear(), 0, 15)),
            costMinor: asset.costMinor,
            salvageValueMinor: asset.salvageValueMinor,
            usefulLifeMonths: asset.usefulLifeMonths,
            accumulatedDepreciationMinor: 0,
            status: 'ACTIVE',
            createdBy: adminUser._id,
          },
        },
        { upsert: true }
      );
    }

    const northstar = await Customer.findOne({ companyId: company._id, code: 'CUST-001' });
    const horizon = await Customer.findOne({ companyId: company._id, code: 'CUST-002' });
    const laptop = await InventoryItem.findOne({ companyId: company._id, sku: 'SKU-LAPTOP-15' });
    const monitor = await InventoryItem.findOne({ companyId: company._id, sku: 'SKU-MONITOR-27' });

    if (northstar && laptop) {
      await SalesInvoice.updateOne(
        { companyId: company._id, invoiceNumber: 'INV-2026-001' },
        {
          $setOnInsert: {
            companyId: company._id, branchId: hq._id, invoiceNumber: 'INV-2026-001',
            customerId: northstar._id, customerName: northstar.name,
            invoiceDate: new Date(), dueDate: new Date(Date.now() + 30 * 86400000),
            lines: [{ itemId: laptop._id, description: laptop.name, qty: 3, unitPriceMinor: 125000, unitCostMinor: 80000, taxRatePercent: 5, lineNetMinor: 375000, lineTaxMinor: 18750 }],
            subtotalMinor: 375000, taxMinor: 18750, totalMinor: 393750, paidMinor: 393750,
            status: 'PAID', accountingStatus: 'NOT_POSTED', createdBy: adminUser._id,
          },
        },
        { upsert: true }
      );
    }

    if (horizon && monitor) {
      await SalesInvoice.updateOne(
        { companyId: company._id, invoiceNumber: 'INV-2026-002' },
        {
          $setOnInsert: {
            companyId: company._id, branchId: west._id, invoiceNumber: 'INV-2026-002',
            customerId: horizon._id, customerName: horizon.name,
            invoiceDate: new Date(), dueDate: new Date(Date.now() + 15 * 86400000),
            lines: [{ itemId: monitor._id, description: monitor.name, qty: 5, unitPriceMinor: 32000, unitCostMinor: 18000, taxRatePercent: 5, lineNetMinor: 160000, lineTaxMinor: 8000 }],
            subtotalMinor: 160000, taxMinor: 8000, totalMinor: 168000, paidMinor: 50000,
            status: 'PARTIALLY_PAID', accountingStatus: 'NOT_POSTED', createdBy: adminUser._id,
          },
        },
        { upsert: true }
      );
    }

    const apex = await Supplier.findOne({ companyId: company._id, code: 'SUP-001' });
    if (apex && laptop) {
      await PurchaseBill.updateOne(
        { companyId: company._id, billNumber: 'BILL-2026-001' },
        {
          $setOnInsert: {
            companyId: company._id, branchId: hq._id, billNumber: 'BILL-2026-001',
            supplierId: apex._id, supplierName: apex.name,
            billDate: new Date(), dueDate: new Date(Date.now() + 20 * 86400000),
            lines: [{ itemId: laptop._id, description: laptop.name, qty: 10, unitCostMinor: 80000, taxRatePercent: 5, lineNetMinor: 800000, lineTaxMinor: 40000, postToInventory: true }],
            subtotalMinor: 800000, taxMinor: 40000, totalMinor: 840000, paidMinor: 840000,
            status: 'PAID', accountingStatus: 'NOT_POSTED', createdBy: adminUser._id,
          },
        },
        { upsert: true }
      );
    }

    await ExpenseVoucher.updateOne(
      { companyId: company._id, voucherNumber: 'EXP-2026-001' },
      {
        $setOnInsert: {
          companyId: company._id, branchId: hq._id, voucherNumber: 'EXP-2026-001',
          expenseDate: new Date(), payee: 'Metro Office Systems',
          description: 'Monthly office supplies and maintenance',
          paymentMethod: 'BANK', amountMinor: 125000,
          status: 'POSTED', accountingStatus: 'NOT_POSTED', createdBy: adminUser._id,
        },
      },
      { upsert: true }
    );

    const bluewave = await Customer.findOne({ companyId: company._id, code: 'CUST-003' });
    const greenleaf = await Customer.findOne({ companyId: company._id, code: 'CUST-005' });
    const atlas = await Customer.findOne({ companyId: company._id, code: 'CUST-006' });
    const headset = await InventoryItem.findOne({ companyId: company._id, sku: 'SKU-HEADSET-PRO' });
    const printer = await InventoryItem.findOne({ companyId: company._id, sku: 'SKU-PRINTER-LASER' });
    const dock = await InventoryItem.findOne({ companyId: company._id, sku: 'SKU-DOCK-DUAL' });

    const extraInvoices = [
      bluewave && headset ? {
        invoiceNumber: 'INV-2026-003', branchId: hq._id, customer: bluewave,
        item: headset, qty: 8, unitPriceMinor: 14500, unitCostMinor: 7500,
        status: 'DRAFT' as const, paidMinor: 0,
      } : null,
      greenleaf && printer ? {
        invoiceNumber: 'INV-2026-004', branchId: west._id, customer: greenleaf,
        item: printer, qty: 4, unitPriceMinor: 39000, unitCostMinor: 22000,
        status: 'POSTED' as const, paidMinor: 163800,
      } : null,
      atlas && dock ? {
        invoiceNumber: 'INV-2026-005', branchId: hq._id, customer: atlas,
        item: dock, qty: 12, unitPriceMinor: 17000, unitCostMinor: 9500,
        status: 'PARTIALLY_PAID' as const, paidMinor: 100000,
      } : null,
    ];

    for (const invoice of extraInvoices) {
      if (!invoice) continue;
      const subtotalMinor = invoice.qty * invoice.unitPriceMinor;
      const taxMinor = Math.round(subtotalMinor * 0.05);
      await SalesInvoice.updateOne(
        { companyId: company._id, invoiceNumber: invoice.invoiceNumber },
        {
          $setOnInsert: {
            companyId: company._id,
            branchId: invoice.branchId,
            invoiceNumber: invoice.invoiceNumber,
            customerId: invoice.customer._id,
            customerName: invoice.customer.name,
            invoiceDate: new Date(),
            dueDate: new Date(Date.now() + 30 * 86400000),
            lines: [{
              itemId: invoice.item._id,
              description: invoice.item.name,
              qty: invoice.qty,
              unitPriceMinor: invoice.unitPriceMinor,
              unitCostMinor: invoice.unitCostMinor,
              taxRatePercent: 5,
              lineNetMinor: subtotalMinor,
              lineTaxMinor: taxMinor,
            }],
            subtotalMinor,
            taxMinor,
            totalMinor: subtotalMinor + taxMinor,
            paidMinor: invoice.paidMinor,
            status: invoice.status,
            accountingStatus: 'NOT_POSTED',
            createdBy: adminUser._id,
          },
        },
        { upsert: true }
      );
    }

    const telecom = await Supplier.findOne({ companyId: company._id, code: 'SUP-006' });
    const safety = await Supplier.findOne({ companyId: company._id, code: 'SUP-007' });
    const extraBills = [
      telecom ? {
        billNumber: 'BILL-2026-002', supplier: telecom, branchId: hq._id,
        description: 'Monthly internet and telephone services', qty: 1, unitCostMinor: 220000,
      } : null,
      safety ? {
        billNumber: 'BILL-2026-003', supplier: safety, branchId: west._id,
        description: 'Warehouse safety equipment and signage', qty: 1, unitCostMinor: 375000,
      } : null,
    ];
    for (const bill of extraBills) {
      if (!bill) continue;
      const taxMinor = Math.round(bill.unitCostMinor * 0.05);
      await PurchaseBill.updateOne(
        { companyId: company._id, billNumber: bill.billNumber },
        {
          $setOnInsert: {
            companyId: company._id,
            branchId: bill.branchId,
            billNumber: bill.billNumber,
            supplierId: bill.supplier._id,
            supplierName: bill.supplier.name,
            billDate: new Date(),
            dueDate: new Date(Date.now() + 25 * 86400000),
            lines: [{
              description: bill.description,
              qty: bill.qty,
              unitCostMinor: bill.unitCostMinor,
              taxRatePercent: 5,
              lineNetMinor: bill.unitCostMinor,
              lineTaxMinor: taxMinor,
              postToInventory: false,
            }],
            subtotalMinor: bill.unitCostMinor,
            taxMinor,
            totalMinor: bill.unitCostMinor + taxMinor,
            paidMinor: 0,
            status: 'POSTED',
            accountingStatus: 'NOT_POSTED',
            createdBy: adminUser._id,
          },
        },
        { upsert: true }
      );
    }

    const expenses = [
      { voucherNumber: 'EXP-2026-002', payee: 'Pacific Utilities', description: 'Office electricity and water', amountMinor: 85000 },
      { voucherNumber: 'EXP-2026-003', payee: 'Northwind Logistics', description: 'Domestic freight and shipping', amountMinor: 145000 },
      { voucherNumber: 'EXP-2026-004', payee: 'Global Telecom Services', description: 'Mobile plans and data service', amountMinor: 62000 },
    ];
    for (const expense of expenses) {
      await ExpenseVoucher.updateOne(
        { companyId: company._id, voucherNumber: expense.voucherNumber },
        {
          $setOnInsert: {
            companyId: company._id,
            branchId: hq._id,
            ...expense,
            expenseDate: new Date(),
            paymentMethod: 'BANK',
            status: 'POSTED',
            accountingStatus: 'NOT_POSTED',
            createdBy: adminUser._id,
          },
        },
        { upsert: true }
      );
    }
  }

  return { company, hq, west };
}

if (require.main === module) {
  connectDB(env.MONGO_URI)
    .then(seedBaseErpData)
    .then((res) => {
      console.log('Seeded ERP master data for company:', res.company.name);
      return disconnectDB();
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}

