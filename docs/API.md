# ERP Accounting API Reference

All protected endpoints require `Authorization: Bearer <token>`. Responses use `{ success: true, data }` or `{ success: false, error: { code, message, details } }`.

## Authentication & ERP Context

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/auth/login` | Authenticate user and issue JWT |
| `POST` | `/api/auth/register` | Register a user within an active company |
| `GET` | `/api/auth/me` | Current user profile & effective permissions |
| `GET` | `/api/erp/context` | Active company, accessible branches, currencies |

## Accounting Book & Overview

| Method | Endpoint | Permission | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/accounting/overview` | `REPORT_VIEW` | Dashboard KPIs, integrity checks, period & queue summary |
| `POST` | `/api/accounting/books/initialize` | `BOOK_INIT` | Initialize Book, default COA, mappings, FY & 12 monthly periods |
| `GET` | `/api/accounting/books/settings` | `COA_VIEW` | Fetch book settings, lock status & config audit logs |
| `PUT` | `/api/accounting/books/settings` | `BOOK_SETTINGS_EDIT` | Update general, mapping & posting settings |
| `GET` | `/api/accounting/audit-logs` | `AUDIT_VIEW` | Query immutable accounting audit logs |

## Chart of Accounts

| Method | Endpoint | Permission | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/accounting/accounts` | `COA_VIEW` | List flat & hierarchical COA with live posted balances |
| `POST` | `/api/accounting/accounts` | `COA_MANAGE` | Create group or posting account |
| `PUT` | `/api/accounting/accounts/:id` | `COA_MANAGE` | Update account / toggle active status |
| `DELETE` | `/api/accounting/accounts/:id` | `COA_MANAGE` | Delete unused non-system account |
| `GET` | `/api/accounting/accounts/:id/ledger` | `COA_VIEW` | Account ledger history with running balance |
| `POST` | `/api/accounting/accounts/import` | `COA_MANAGE` | Bulk import accounts |
| `GET` | `/api/accounting/accounts/export` | `COA_VIEW` | Export COA as CSV |

## Journals & Manual Journals

| Method | Endpoint | Permission | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/accounting/journals` | `JOURNAL_VIEW` | Paginated, filtered journal register |
| `GET` | `/api/accounting/journals/:id` | `JOURNAL_VIEW` | Full journal lines & audit history |
| `POST` | `/api/accounting/journals` | `JOURNAL_CREATE` | Create Draft, Submit, or Post manual journal |
| `PUT` | `/api/accounting/journals/:id` | `JOURNAL_CREATE` | Update Draft/Rejected journal |
| `DELETE` | `/api/accounting/journals/:id` | `JOURNAL_CREATE` | Delete Draft journal |
| `POST` | `/api/accounting/journals/:id/submit` | `JOURNAL_SUBMIT` | Submit Draft for approval |
| `POST` | `/api/accounting/journals/:id/approve` | `JOURNAL_APPROVE` | Approve pending journal |
| `POST` | `/api/accounting/journals/:id/reject` | `JOURNAL_APPROVE` | Reject pending journal with reason |
| `POST` | `/api/accounting/journals/:id/post` | `JOURNAL_POST` | Post approved journal atomically |
| `POST` | `/api/accounting/journals/:id/reverse` | `JOURNAL_REVERSE` | Post equal & opposite reversal journal |
| `GET` | `/api/accounting/journals/export` | `JOURNAL_VIEW` | Export journal register CSV |

## Accounting Periods & Financial Years

| Method | Endpoint | Permission | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/accounting/periods` | `PERIOD_VIEW` | List financial years and monthly periods |
| `POST` | `/api/accounting/financial-years` | `PERIOD_MANAGE` | Generate new FY with 12 non-overlapping periods |
| `GET` | `/api/accounting/periods/:id/close-checks` | `PERIOD_VIEW` | Blocking errors & warnings checklist |
| `POST` | `/api/accounting/periods/:id/open` | `PERIOD_MANAGE` | Open an `UPCOMING` period |
| `POST` | `/api/accounting/periods/:id/close` | `PERIOD_MANAGE` | Close period after passing checks |
| `POST` | `/api/accounting/periods/:id/lock` | `PERIOD_MANAGE` | Permanently lock closed period |
| `POST` | `/api/accounting/periods/:id/reopen` | `PERIOD_REOPEN` | Reopen closed period with reason |
| `POST` | `/api/accounting/financial-years/:id/close` | `PERIOD_MANAGE` | Year-end closing journal to Retained Earnings |

## Financial Reports

| Method | Endpoint | Permission | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/accounting/reports/trial-balance` | `REPORT_VIEW` | Opening, period movement & closing Dr/Cr |
| `GET` | `/api/accounting/reports/profit-and-loss` | `REPORT_VIEW` | Revenue, COGS, Gross Profit, Operating/Admin/Finance Expenses, Net Profit |
| `GET` | `/api/accounting/reports/balance-sheet` | `REPORT_VIEW` | Assets, Liabilities, Equity + Current Earnings & `A = L + E` verification |
| `GET` | `/api/accounting/reports/cash-flow` | `REPORT_VIEW` | Operating, Investing, Financing cash flows & cash reconciliation |
| `GET` | `/api/accounting/reports/general-ledger` | `REPORT_VIEW` | Detailed account-by-account ledger with running balances |
| `GET` | `/api/accounting/reports/aging` | `REPORT_VIEW` | AR or AP invoice/bill aging (`type=AR|AP`) |
| `GET` | `/api/accounting/reports/books` | `REPORT_VIEW` | Day Book, Cash Book, Bank Book, Journal Register |
| `GET` | `/api/accounting/reports/export` | `REPORT_EXPORT` | Export `xlsx`, `pdf`, or `csv` |

## Bank Reconciliation & Cutover

| Method | Endpoint | Permission | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/accounting/reconciliation/statements` | `REPORT_VIEW` | List imported bank statements |
| `POST` | `/api/accounting/reconciliation/statements/import` | `RECONCILE_MANAGE` | Import CSV/JSON statement with deduplication |
| `GET` | `/api/accounting/reconciliation/statements/:id` | `REPORT_VIEW` | Reconciliation workspace & summary |
| `POST` | `/api/accounting/reconciliation/statements/:id/auto-match` | `RECONCILE_MANAGE` | Auto-match by amount, date tolerance & reference |
| `POST` | `/api/accounting/reconciliation/statements/:id/manual-match` | `RECONCILE_MANAGE` | Manual 1:1 / 1:N / N:1 / partial match |
| `POST` | `/api/accounting/reconciliation/statements/:id/lines/:lineId/adjust` | `RECONCILE_MANAGE` | Post bank fee/interest journal entry |
| `POST` | `/api/accounting/reconciliation/statements/:id/finalize` | `RECONCILE_MANAGE` | Finalize when difference = 0 |
| `POST` | `/api/accounting/reconciliation/statements/:id/reverse` | `RECONCILE_MANAGE` | Reverse finalized reconciliation |
| `GET` | `/api/accounting/cutover/template` | `COA_VIEW` | Download opening balance CSV template |
| `POST` | `/api/accounting/cutover/sessions` | `CUTOVER_MANAGE` | Prepare cutover session |
| `POST` | `/api/accounting/cutover/sessions/:id/upload` | `CUTOVER_MANAGE` | Upload opening balance rows/CSV |
| `POST` | `/api/accounting/cutover/sessions/:id/map` | `CUTOVER_MANAGE` | Map legacy accounts to COA |
| `POST` | `/api/accounting/cutover/sessions/:id/validate` | `CUTOVER_MANAGE` | Validate mappings, duplicates & Dr=Cr |
| `POST` | `/api/accounting/cutover/sessions/:id/approve` | `CUTOVER_MANAGE` | Approve validated migration |
| `POST` | `/api/accounting/cutover/sessions/:id/post` | `CUTOVER_MANAGE` | Post atomic opening journal & subledgers |

## Integrated ERP Business Modules

- `GET/POST /api/erp/customers`, `/api/erp/suppliers`, `/api/erp/items`, `/api/erp/assets`
- `GET/POST /api/erp/sales-invoices`, `POST /api/erp/sales-invoices/:id/receipt`, `POST /api/erp/sales-invoices/:id/return`
- `GET/POST /api/erp/purchase-bills`, `POST /api/erp/purchase-bills/:id/payment`
- `GET/POST /api/erp/expenses`, `POST /api/erp/assets/:id/depreciate`

