# Accounting Module Setup & Architecture Guide

## 1. Monetary Precision & Double-Entry Engine

- All amounts are persisted and aggregated in **integer minor units** (e.g., `125000` = `$1,250.00` at precision 2) to eliminate IEEE-754 floating-point rounding drift.
- Every financial posting (Manual Journal, Sales Invoice, Customer Receipt, Sales Return, Purchase Bill, Supplier Payment, Expense Voucher, Depreciation, Bank Adjustment, Cutover Opening Balance, Year-End Close, Reversal) flows through `createJournalInSession()` in `server/src/services/accountingEngine.ts`.
- Concurrency-safe sequential journal numbering (`JRN-YYYY-00001`) uses atomic `$inc` on `JournalSequence`.
- Duplicate posting prevention is enforced via unique partial index `{ bookId, idempotencyKey }` on `JournalEntry`.
- Posted journals are protected against direct modification or deletion at both the service layer and Mongoose pre-save/pre-delete hooks.

## 2. Accounting Book Initialization Workflow

1. Log in as an `ACCOUNTING_ADMIN` (e.g., `admin@erp.local`).
2. Open **Accounting Overview** — if no book exists, `"No accounting book yet"` is displayed alongside **Initialize Accounting Book**.
3. Submitting the setup form atomically:
   - Validates active Company & Currency.
   - Creates the `AccountingBook`.
   - Seeds the default hierarchical Chart of Accounts (`1000` Assets through `5900` Rounding Adjustment).
   - Links all `defaultMappings` (Cash, Bank, AR, AP, Inventory, COGS, Sales Revenue, Tax Payable/Receivable, Retained Earnings, Opening Balance Clearing, Depreciation).
   - Creates the initial `FinancialYear` and 12 monthly `AccountingPeriod` documents.

## 3. Role-Based Access Control (RBAC)

- `ACCOUNTING_ADMIN`: Full administrative control including book initialization, settings, period reopening, and cutover.
- `ACCOUNTANT`: COA, manual journals (create/submit/approve/post/reverse), period close, reconciliation, reports, cutover, ERP transactions.
- `JOURNAL_CREATOR`: Create & submit manual journals, create ERP transactions, view COA & reports.
- `JOURNAL_APPROVER`: Approve or reject `PENDING_APPROVAL` journals.
- `POSTING_USER`: Post `APPROVED` journals & manage ERP transactions.
- `AUDITOR`: Read-only access to COA, journals, periods, financial reports, exports, and audit logs.
- `READ_ONLY`: Read-only access to overview, COA, journals, periods, and reports.

## 4. Opening Balance Cutover Migration

1. Navigate to **Cutover** and download the CSV template.
2. Start a Cutover Session for the desired cutover date (must fall in an `OPEN` period).
3. Upload CSV or rows, map each legacy line to an active posting account, and run **Validate Migration**.
4. Once `Total Debit === Total Credit` and row-level checks pass, **Approve** and **Post Opening Journal & Finalize**.
5. Subledger `CUSTOMER_AR`, `SUPPLIER_AP`, and `INVENTORY` rows initialize corresponding open documents linked to the opening journal without double-counting in the general ledger.

