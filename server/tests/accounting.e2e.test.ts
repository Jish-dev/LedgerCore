import fs from 'fs';
import bcrypt from 'bcryptjs';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../src/app';
import { connectDB, disconnectDB } from '../src/config/db';
import { Branch } from '../src/models/Branch';
import { Company } from '../src/models/Company';
import { Currency } from '../src/models/Currency';
import { Customer, InventoryItem, Supplier } from '../src/models/ErpEntities';
import { JournalEntry } from '../src/models/JournalEntry';
import { User } from '../src/models/User';
import { createJournal } from '../src/services/accountingEngine';
import { initializeAccountingBook } from '../src/services/bookInitService';

let replSet: MongoMemoryReplSet;
const app = createApp();

let adminToken = '';
let creatorToken = '';
let approverToken = '';
let readOnlyToken = '';
let companyBAdminToken = '';
let branchRestrictedToken = '';

let companyAId = '';
let branchHqId = '';
let branchWestId = '';
let adminUserId = '';
let customerId = '';
let supplierId = '';
let itemId = '';

async function setupFixtures() {
  await Currency.create({ code: 'USD', name: 'US Dollar', symbol: '$', precision: 2, exchangeRateToBase: 1 });

  const companyA = await Company.create({
    code: 'COMPA',
    name: 'Company Alpha Corp',
    baseCurrency: 'USD',
    fiscalYearStartMonth: 1,
  });
  companyAId = String(companyA._id);

  const branchHq = await Branch.create({
    companyId: companyA._id,
    code: 'HQ',
    name: 'Alpha HQ',
    isHeadOffice: true,
  });
  branchHqId = String(branchHq._id);

  const branchWest = await Branch.create({
    companyId: companyA._id,
    code: 'WEST',
    name: 'Alpha West',
    isHeadOffice: false,
  });
  branchWestId = String(branchWest._id);

  const companyB = await Company.create({
    code: 'COMPB',
    name: 'Company Beta Corp',
    baseCurrency: 'USD',
    fiscalYearStartMonth: 1,
  });
  await Branch.create({ companyId: companyB._id, code: 'BHQ', name: 'Beta HQ', isHeadOffice: true });

  const pwHash = await bcrypt.hash('TestPass123!', 10);

  const admin = await User.create({
    name: 'Admin A',
    email: 'admin.a@test.local',
    passwordHash: pwHash,
    role: 'ACCOUNTING_ADMIN',
    companyId: companyA._id,
  });
  adminUserId = String(admin._id);

  await User.create({
    name: 'Creator A',
    email: 'creator.a@test.local',
    passwordHash: pwHash,
    role: 'JOURNAL_CREATOR',
    companyId: companyA._id,
  });

  await User.create({
    name: 'Approver A',
    email: 'approver.a@test.local',
    passwordHash: pwHash,
    role: 'JOURNAL_APPROVER',
    companyId: companyA._id,
  });

  await User.create({
    name: 'Reader A',
    email: 'reader.a@test.local',
    passwordHash: pwHash,
    role: 'READ_ONLY',
    companyId: companyA._id,
  });

  await User.create({
    name: 'West Restricted Creator',
    email: 'west.creator@test.local',
    passwordHash: pwHash,
    role: 'JOURNAL_CREATOR',
    companyId: companyA._id,
    allowedBranchIds: [branchWest._id],
  });

  await User.create({
    name: 'Admin B',
    email: 'admin.b@test.local',
    passwordHash: pwHash,
    role: 'ACCOUNTING_ADMIN',
    companyId: companyB._id,
  });

  const login = async (email: string) => {
    const res = await request(app).post('/api/auth/login').send({ email, password: 'TestPass123!' });
    return res.body.data.token as string;
  };

  adminToken = await login('admin.a@test.local');
  creatorToken = await login('creator.a@test.local');
  approverToken = await login('approver.a@test.local');
  readOnlyToken = await login('reader.a@test.local');
  branchRestrictedToken = await login('west.creator@test.local');
  companyBAdminToken = await login('admin.b@test.local');

  const cust = await Customer.create({ companyId: companyA._id, code: 'C1', name: 'Test Customer' });
  customerId = String(cust._id);

  const sup = await Supplier.create({ companyId: companyA._id, code: 'S1', name: 'Test Supplier' });
  supplierId = String(sup._id);

  const item = await InventoryItem.create({
    companyId: companyA._id,
    sku: 'ITEM-1',
    name: 'Server Rack',
    unitCostMinor: 50000, // $500.00
    unitPriceMinor: 100000, // $1,000.00
    quantityOnHand: 10,
  });
  itemId = String(item._id);
}

beforeAll(async () => {
  const localMongod = 'C:\\Program Files\\MongoDB\\Server\\8.3\\bin\\mongod.exe';
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1 },
    ...(fs.existsSync(localMongod) ? { binary: { systemBinary: localMongod } } : {}),
  });
  await connectDB(replSet.getUri());
  await setupFixtures();
});

afterAll(async () => {
  await disconnectDB();
  if (replSet) await replSet.stop();
});

describe('ERP Double-Entry Accounting End-to-End Suite', () => {
  let accountsByCode: Record<string, any> = {};
  let currentPeriodId = '';

  test('1. Uninitialized overview & Accounting Book Initialization + Duplicate Book Prevention', async () => {
    const preOverview = await request(app)
      .get('/api/accounting/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(preOverview.status).toBe(200);
    expect(preOverview.body.data.initialized).toBe(false);

    // Unauthorized role cannot initialize book
    const unauthInit = await request(app)
      .post('/api/accounting/books/initialize')
      .set('Authorization', `Bearer ${readOnlyToken}`)
      .send({ bookName: 'Unauthorized Book' });
    expect(unauthInit.status).toBe(403);

    // Authorized admin initializes book
    const initRes = await request(app)
      .post('/api/accounting/books/initialize')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        bookName: 'Alpha Main Book',
        baseCurrency: 'USD',
        financialYearStartMonth: 1,
        fyStartYear: new Date().getUTCFullYear(),
        accountingMethod: 'ACCRUAL',
      });
    expect(initRes.status).toBe(201);
    expect(initRes.body.data.created).toBe(true);
    expect(initRes.body.data.periodCount).toBe(12);

    // Duplicate book prevention
    const dupInit = await request(app)
      .post('/api/accounting/books/initialize')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ bookName: 'Second Book' });
    expect(dupInit.status).toBe(409);

    // Load COA map
    const coaRes = await request(app)
      .get('/api/accounting/accounts')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(coaRes.status).toBe(200);
    for (const acc of coaRes.body.data.flat) {
      accountsByCode[acc.code] = acc;
    }
    expect(accountsByCode['1120']).toBeDefined();
    expect(accountsByCode['4100']).toBeDefined();
  });

  test('2. Chart of Accounts hierarchy, duplicate prevention, circular check, and group posting protection', async () => {
    // Create valid sub-account under 5200 Operating Expenses
    const createRes = await request(app)
      .post('/api/accounting/accounts')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: '5290',
        name: 'Software Subscriptions',
        classification: 'EXPENSE',
        accountType: 'Operating Expense',
        parentId: accountsByCode['5200']._id,
        isPosting: true,
      });
    expect(createRes.status).toBe(201);
    accountsByCode['5290'] = createRes.body.data;

    // Duplicate account code rejection
    const dupRes = await request(app)
      .post('/api/accounting/accounts')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: '5290',
        name: 'Duplicate',
        classification: 'EXPENSE',
        accountType: 'Operating Expense',
        isPosting: true,
      });
    expect(dupRes.status).toBe(409);

    // Circular hierarchy rejection (parentId = own id)
    const selfParentRes = await request(app)
      .put(`/api/accounting/accounts/${accountsByCode['5200']._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ parentId: accountsByCode['5200']._id });
    expect(selfParentRes.status).toBe(400);

    // Inactive account creation & rejection when posting
    const inactiveAccRes = await request(app)
      .post('/api/accounting/accounts')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: '5295',
        name: 'Dormant Expense',
        classification: 'EXPENSE',
        accountType: 'Operating Expense',
        isPosting: true,
      });
    await request(app)
      .put(`/api/accounting/accounts/${inactiveAccRes.body.data._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });
    accountsByCode['5295'] = inactiveAccRes.body.data;

    const today = new Date().toISOString().slice(0, 10);
    const inactivePost = await request(app)
      .post('/api/accounting/journals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        branchId: branchHqId,
        journalDate: today,
        description: 'Should fail on inactive',
        lines: [
          { accountId: accountsByCode['5295']._id, debitMinor: 1000, creditMinor: 0 },
          { accountId: accountsByCode['1110']._id, debitMinor: 0, creditMinor: 1000 },
        ],
        action: 'POST',
      });
    expect(inactivePost.status).toBe(400);

    // Non-posting group account rejection
    const groupPost = await request(app)
      .post('/api/accounting/journals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        branchId: branchHqId,
        journalDate: today,
        description: 'Should fail on group',
        lines: [
          { accountId: accountsByCode['5200']._id, debitMinor: 1000, creditMinor: 0 },
          { accountId: accountsByCode['1110']._id, debitMinor: 0, creditMinor: 1000 },
        ],
        action: 'POST',
      });
    expect(groupPost.status).toBe(400);
  });

  test('3. Cutover migration: unbalanced rejected, balanced approved & posted atomically, duplicate prevented', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const prep = await request(app)
      .post('/api/accounting/cutover/sessions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ branchId: branchHqId, cutoverDate: today });
    expect(prep.status).toBe(201);
    const sessionId = prep.body.data._id;

    // Unbalanced upload
    await request(app)
      .post(`/api/accounting/cutover/sessions/${sessionId}/upload`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        rows: [
          {
            legacyCode: 'OLD-CASH',
            legacyName: 'Old Cash',
            category: 'CASH_BANK',
            targetAccountCode: '1120',
            debitMinor: 1000000, // $10,000
            creditMinor: 0,
          },
          {
            legacyCode: 'OLD-EQ',
            legacyName: 'Old Capital',
            category: 'CAPITAL_RETAINED',
            targetAccountCode: '3100',
            debitMinor: 0,
            creditMinor: 900000, // $9,000 -> unbalanced
          },
        ],
      });

    const badVal = await request(app)
      .post(`/api/accounting/cutover/sessions/${sessionId}/validate`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(badVal.body.data.status).toBe('FAILED');
    expect(badVal.body.data.isBalanced).toBe(false);

    // Fix balance: Bank $10,000 + Inventory $5,000 = Equity $15,000
    await request(app)
      .post(`/api/accounting/cutover/sessions/${sessionId}/upload`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        rows: [
          {
            legacyCode: 'OLD-BANK',
            legacyName: 'Opening Bank',
            category: 'CASH_BANK',
            targetAccountCode: '1120',
            debitMinor: 1000000,
            creditMinor: 0,
          },
          {
            legacyCode: 'OLD-INV',
            legacyName: 'Opening Inventory',
            category: 'INVENTORY',
            targetAccountCode: '1140',
            debitMinor: 500000,
            creditMinor: 0,
          },
          {
            legacyCode: 'OLD-CAP',
            legacyName: 'Share Capital',
            category: 'CAPITAL_RETAINED',
            targetAccountCode: '3100',
            debitMinor: 0,
            creditMinor: 1500000,
          },
        ],
      });

    const okVal = await request(app)
      .post(`/api/accounting/cutover/sessions/${sessionId}/validate`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(okVal.body.data.status).toBe('VALIDATED');
    expect(okVal.body.data.isBalanced).toBe(true);

    const approveCut = await request(app)
      .post(`/api/accounting/cutover/sessions/${sessionId}/approve`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(approveCut.body.data.status).toBe('APPROVED');

    const postCut = await request(app)
      .post(`/api/accounting/cutover/sessions/${sessionId}/post`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(postCut.status).toBe(200);
    expect(postCut.body.data.cutover.status).toBe('COMPLETED');

    // Duplicate cutover prevented
    const dupCut = await request(app)
      .post('/api/accounting/cutover/sessions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ branchId: branchHqId, cutoverDate: today });
    expect(dupCut.status).toBe(409);
  });

  test('4. Manual Journal workflow (Draft -> Submit -> Approve -> Post -> Reverse), RBAC, Immutability & Unbalanced Rejection', async () => {
    const today = new Date().toISOString().slice(0, 10);

    // Unbalanced journal rejection
    const unbalanced = await request(app)
      .post('/api/accounting/journals')
      .set('Authorization', `Bearer ${creatorToken}`)
      .send({
        branchId: branchHqId,
        journalDate: today,
        description: 'Unbalanced test',
        lines: [
          { accountId: accountsByCode['5290']._id, debitMinor: 5000, creditMinor: 0 },
          { accountId: accountsByCode['1120']._id, debitMinor: 0, creditMinor: 4000 },
        ],
        action: 'DRAFT',
      });
    expect(unbalanced.status).toBe(400);

    // Creator creates Draft
    const draftRes = await request(app)
      .post('/api/accounting/journals')
      .set('Authorization', `Bearer ${creatorToken}`)
      .send({
        branchId: branchHqId,
        journalDate: today,
        description: 'Cloud Hosting Accrual',
        lines: [
          { accountId: accountsByCode['5290']._id, debitMinor: 20000, creditMinor: 0 },
          { accountId: accountsByCode['2130']._id, debitMinor: 0, creditMinor: 20000 },
        ],
        action: 'DRAFT',
      });
    expect(draftRes.status).toBe(201);
    const jId = draftRes.body.data._id;

    // Submit
    const subRes = await request(app)
      .post(`/api/accounting/journals/${jId}/submit`)
      .set('Authorization', `Bearer ${creatorToken}`);
    expect(subRes.body.data.status).toBe('PENDING_APPROVAL');

    // Creator cannot approve
    const forbiddenApprove = await request(app)
      .post(`/api/accounting/journals/${jId}/approve`)
      .set('Authorization', `Bearer ${creatorToken}`);
    expect(forbiddenApprove.status).toBe(403);

    // Approver approves
    const appRes = await request(app)
      .post(`/api/accounting/journals/${jId}/approve`)
      .set('Authorization', `Bearer ${approverToken}`);
    expect(appRes.body.data.status).toBe('APPROVED');

    // Admin posts
    const postRes = await request(app)
      .post(`/api/accounting/journals/${jId}/post`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(postRes.body.data.status).toBe('POSTED');

    // Posted journal cannot be edited or deleted
    const editPosted = await request(app)
      .put(`/api/accounting/journals/${jId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ description: 'Tamper attempt' });
    expect(editPosted.status).toBe(400);

    const deletePosted = await request(app)
      .delete(`/api/accounting/journals/${jId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deletePosted.status).toBe(400);

    // Reverse posted journal
    const revRes = await request(app)
      .post(`/api/accounting/journals/${jId}/reverse`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Entered in wrong month' });
    expect(revRes.status).toBe(200);
    expect(revRes.body.data.original.status).toBe('REVERSED');
    expect(revRes.body.data.reversal.status).toBe('POSTED');
  });

  test('5. Concurrent journal creation, idempotency duplicate prevention, and closed period rejection', async () => {
    const today = new Date().toISOString().slice(0, 10);

    // Concurrent creation of 5 journals
    const promises = Array.from({ length: 5 }).map((_, idx) =>
      request(app)
        .post('/api/accounting/journals')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          branchId: branchHqId,
          journalDate: today,
          description: `Concurrent entry ${idx + 1}`,
          lines: [
            { accountId: accountsByCode['5210']._id, debitMinor: 1000, creditMinor: 0 },
            { accountId: accountsByCode['1120']._id, debitMinor: 0, creditMinor: 1000 },
          ],
          action: 'DRAFT',
        })
    );
    const results = await Promise.all(promises);
    const numbers = results.map((r) => {
      expect(r.status).toBe(201);
      return r.body.data.journalNumber;
    });
    expect(new Set(numbers).size).toBe(5);

    // Clean up draft journals so current period can be tested for closing later
    for (const r of results) {
      await request(app)
        .delete(`/api/accounting/journals/${r.body.data._id}`)
        .set('Authorization', `Bearer ${adminToken}`);
    }

    // Idempotency duplicate prevention
    const actorCtx = {
      id: adminUserId,
      name: 'Admin A',
      email: 'admin.a@test.local',
      role: 'ACCOUNTING_ADMIN' as const,
      companyId: companyAId,
      allowedBranchIds: [],
    };
    await createJournal(actorCtx, {
      branchId: branchHqId,
      journalDate: new Date(),
      sourceModule: 'EXPENSE',
      sourceTransactionId: 'TX-DUP-1',
      idempotencyKey: 'UNIQUE_TX_KEY_1',
      description: 'Idempotent expense',
      lines: [
        { accountId: accountsByCode['5210']._id, debitMinor: 5000, creditMinor: 0 },
        { accountId: accountsByCode['1120']._id, debitMinor: 0, creditMinor: 5000 },
      ],
      action: 'POST',
    });

    await expect(
      createJournal(actorCtx, {
        branchId: branchHqId,
        journalDate: new Date(),
        sourceModule: 'EXPENSE',
        sourceTransactionId: 'TX-DUP-1',
        idempotencyKey: 'UNIQUE_TX_KEY_1',
        description: 'Duplicate expense attempt',
        lines: [
          { accountId: accountsByCode['5210']._id, debitMinor: 5000, creditMinor: 0 },
          { accountId: accountsByCode['1120']._id, debitMinor: 0, creditMinor: 5000 },
        ],
        action: 'POST',
      })
    ).rejects.toThrow();

    // Test closed period rejection on Period 1 (if Period 1 is not the current month, or close Period 1)
    const periodsRes = await request(app)
      .get('/api/accounting/periods')
      .set('Authorization', `Bearer ${adminToken}`);
    const periods = periodsRes.body.data.periods;
    const p1 = periods[0];
    currentPeriodId = periods[periods.length - 1]._id;

    if (p1.status === 'OPEN') {
      const closeP1 = await request(app)
        .post(`/api/accounting/periods/${p1._id}/close`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(closeP1.status).toBe(200);
    }

    const closedPost = await request(app)
      .post('/api/accounting/journals')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        branchId: branchHqId,
        journalDate: p1.startDate,
        description: 'Closed period rejection test',
        lines: [
          { accountId: accountsByCode['5210']._id, debitMinor: 1000, creditMinor: 0 },
          { accountId: accountsByCode['1120']._id, debitMinor: 0, creditMinor: 1000 },
        ],
        action: 'POST',
      });
    expect(closedPost.status).toBe(400);
  });

  test('6. ERP Sales & Purchase integrations, Rollback on failure, and Financial Report accuracy', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const due = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

    // Failed invoice (insufficient stock: 999 > 10) must roll back completely without leaving partial journals
    const journalsBeforeFail = await JournalEntry.countDocuments({ companyId: companyAId });
    const failSale = await request(app)
      .post('/api/erp/sales-invoices')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        branchId: branchHqId,
        invoiceNumber: 'INV-FAIL-1',
        customerId,
        invoiceDate: today,
        dueDate: due,
        lines: [{ itemId, description: 'Server Rack', qty: 999, unitPriceMinor: 100000, taxRatePercent: 10 }],
      });
    expect(failSale.status).toBe(400);
    const journalsAfterFail = await JournalEntry.countDocuments({ companyId: companyAId });
    expect(journalsAfterFail).toBe(journalsBeforeFail);

    // Valid Credit Sale: 2 units @ $1,000 + 10% tax = $2,000 revenue + $200 tax = $2,200 AR; COGS = 2 * $500 = $1,000
    const saleRes = await request(app)
      .post('/api/erp/sales-invoices')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        branchId: branchHqId,
        invoiceNumber: 'INV-1001',
        customerId,
        invoiceDate: today,
        dueDate: due,
        lines: [{ itemId, description: 'Server Rack', qty: 2, unitPriceMinor: 100000, taxRatePercent: 10 }],
      });
    expect(saleRes.status).toBe(201);
    const invId = saleRes.body.data._id;

    // Partial Customer Receipt: $1,200 via Bank
    const recRes = await request(app)
      .post(`/api/erp/sales-invoices/${invId}/receipt`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        branchId: branchHqId,
        receiptNumber: 'RCP-1001',
        receiptDate: today,
        paymentMethod: 'BANK',
        amountMinor: 120000,
      });
    expect(recRes.status).toBe(201);
    expect(recRes.body.data.invoice.status).toBe('PARTIALLY_PAID');

    // Verify Trial Balance, P&L, Balance Sheet, Cash Flow
    // Expected P&L:
    // Revenue = $2,000.00 (200000)
    // COGS = $1,000.00 (100000) -> Gross Profit = $1,000.00 (100000)
    // Operating Expense = $50.00 (5000 from Test 5 idempotent expense)
    // Net Profit = $950.00 (95000)
    const tbRes = await request(app)
      .get('/api/accounting/reports/trial-balance')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(tbRes.status).toBe(200);
    expect(tbRes.body.data.isBalanced).toBe(true);

    const pnlRes = await request(app)
      .get('/api/accounting/reports/profit-and-loss')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(pnlRes.status).toBe(200);
    expect(pnlRes.body.data.current.operatingRevenueMinor).toBe(200000);
    expect(pnlRes.body.data.current.cogsMinor).toBe(100000);
    expect(pnlRes.body.data.current.grossProfitMinor).toBe(100000);
    expect(pnlRes.body.data.current.netProfitMinor).toBe(95000);

    const bsRes = await request(app)
      .get('/api/accounting/reports/balance-sheet')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(bsRes.status).toBe(200);
    expect(bsRes.body.data.equationBalanced).toBe(true);
    // Bank: $10,000 (cutover) - $50 (expense) + $1,200 (receipt) = $11,150 (1115000)
    // AR: $2,200 - $1,200 = $1,000 (100000)
    // Inventory: $5,000 (cutover) - $1,000 (COGS) = $4,000 (400000)
    // Total Assets = $16,150 (1615000)
    expect(bsRes.body.data.totalAssetsMinor).toBe(1615000);

    const cfRes = await request(app)
      .get('/api/accounting/reports/cash-flow')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(cfRes.status).toBe(200);
    expect(cfRes.body.data.reconciles).toBe(true);
    expect(cfRes.body.data.closingCashMinor).toBe(1115000);
  });

  test('7. Bank Reconciliation import, duplicate prevention, auto-match, adjustment journal, and finalize', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const bankAccId = accountsByCode['1120']._id;

    // Statement reflects opening 0, cutover 10000, expense -50, receipt +1200, plus a bank fee -10 => closing 11140
    const impRes = await request(app)
      .post('/api/accounting/reconciliation/statements/import')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        accountId: bankAccId,
        statementName: 'Dec Bank Statement',
        startDate: today,
        endDate: today,
        openingBalanceMinor: 0,
        closingBalanceMinor: 1114000,
        rows: [
          { txDate: today, reference: 'CUTOVER', description: 'Opening Bank', amountMinor: 1000000 },
          { txDate: today, reference: 'TX-DUP-1', description: 'Expense', amountMinor: -5000 },
          { txDate: today, reference: 'RCP-1001', description: 'Customer Receipt', amountMinor: 120000 },
          { txDate: today, reference: 'FEE-99', description: 'Wire Fee', amountMinor: -1000 },
        ],
      });
    expect(impRes.status).toBe(201);
    const stmtId = impRes.body.data.statement._id;
    const feeLine = impRes.body.data.lines.find((l: any) => l.reference === 'FEE-99');

    // Auto-match matches the 3 ERP lines
    const autoRes = await request(app)
      .post(`/api/accounting/reconciliation/statements/${stmtId}/auto-match`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(autoRes.body.data.matchedCount).toBe(3);

    // Post bank fee adjustment journal for FEE-99
    const adjRes = await request(app)
      .post(`/api/accounting/reconciliation/statements/${stmtId}/lines/${feeLine._id}/adjust`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        branchId: branchHqId,
        counterAccountId: accountsByCode['5300']._id,
        description: 'Monthly wire fee',
      });
    expect(adjRes.status).toBe(201);

    // Finalize reconciliation
    const finRes = await request(app)
      .post(`/api/accounting/reconciliation/statements/${stmtId}/finalize`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(finRes.status).toBe(200);
    expect(finRes.body.data.status).toBe('RECONCILED');
  });

  test('8. Company & Branch Data Isolation', async () => {
    // Company B has no book yet, must NOT see Company A's accounts or journals
    const compBOverview = await request(app)
      .get('/api/accounting/overview')
      .set('Authorization', `Bearer ${companyBAdminToken}`);
    expect(compBOverview.status).toBe(200);
    expect(compBOverview.body.data.initialized).toBe(false);

    const compBJournals = await request(app)
      .get('/api/accounting/journals')
      .set('Authorization', `Bearer ${companyBAdminToken}`);
    expect(compBJournals.status).toBe(404);

    // Branch-restricted creator (allowedBranchIds = [WEST]) cannot post to HQ branch
    const today = new Date().toISOString().slice(0, 10);
    const crossBranch = await request(app)
      .post('/api/accounting/journals')
      .set('Authorization', `Bearer ${branchRestrictedToken}`)
      .send({
        branchId: branchHqId,
        journalDate: today,
        description: 'Cross-branch unauthorized test',
        lines: [
          { accountId: accountsByCode['5210']._id, debitMinor: 1000, creditMinor: 0 },
          { accountId: accountsByCode['1120']._id, debitMinor: 0, creditMinor: 1000 },
        ],
        action: 'DRAFT',
      });
    expect(crossBranch.status).toBe(403);
  });
});
