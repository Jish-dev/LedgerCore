# LedgerCore ERP — Enterprise Double-Entry Accounting & Operations

Full-stack TypeScript MERN ERP application featuring a centralized, transactional double-entry accounting engine, hierarchical Chart of Accounts, manual journal approval workflows, accounting period controls, real-time financial statements, bank reconciliation, opening balance cutover migration, and automated ERP transaction postings.

## Tech Stack

- **Backend**: Node.js, Express, TypeScript, Mongoose (MongoDB), Zod, JWT, bcryptjs, ExcelJS, PDFKit
- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, React Router DOM v7, Axios, Lucide React
- **Testing**: Jest, ts-jest, Supertest, `mongodb-memory-server` (Replica Set for real ACID transactions)

## Directory Layout

- `erp/server/` — Express API, Mongoose models, double-entry engine, financial reports, ERP integrations, Jest test suite
- `erp/client/` — React frontend with all 9 accounting modules + integrated Sales, Purchases, and Expenses/Assets pages
- `erp/docs/API.md` — Complete API endpoint reference
- `erp/docs/ACCOUNTING_SETUP.md` — Book initialization, COA, RBAC, and cutover guide

## Quick Start

1. **Install dependencies** (already installed if built from repo):
   ```bash
   npm install --prefix server
   npm install --prefix client
   ```
2. **Configure environment** (`server/.env`):
   Ensure MongoDB is running (replica set recommended for multi-document ACID transactions).
3. **Seed ERP master data** (Companies, Branches, Currencies, RBAC Users, Customers, Suppliers, Items, Fixed Assets):
   ```bash
   npm --prefix server run seed
   ```
4. **Run Backend & Frontend**:
   ```bash
   npm --prefix server run dev   # http://127.0.0.1:5001
   npm --prefix client run dev   # http://localhost:5174
   ```
5. **Run Automated Tests**:
   ```bash
   npm --prefix server test
   ```

## Seeded Demo Accounts (Password: `Password123!`)

- `admin@erp.local` — `ACCOUNTING_ADMIN`
- `accountant@erp.local` — `ACCOUNTANT`
- `creator@erp.local` — `JOURNAL_CREATOR`
- `approver@erp.local` — `JOURNAL_APPROVER`
- `auditor@erp.local` — `AUDITOR`

