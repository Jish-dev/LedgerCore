import { Router } from 'express';
import { AuthenticatedRequest, requireAuth, requirePermission } from '../middleware/auth';
import { generateCsvString, generateExcelBuffer, generatePdfBuffer } from '../services/exportService';
import {
  getAgingReport,
  getBalanceSheetReport,
  getCashFlowReport,
  getDayBookAndCashBook,
  getGeneralLedgerReport,
  getProfitAndLossReport,
  getTrialBalanceReport,
} from '../services/reportsService';
import { BadRequestError } from '../utils/errors';
import { fromMinorUnits } from '../utils/money';

const router = Router();
router.use(requireAuth);

function parseReportFilter(req: AuthenticatedRequest) {
  return {
    companyId: req.user!.companyId,
    fromDate: req.query.fromDate ? new Date(String(req.query.fromDate)) : undefined,
    toDate: req.query.toDate ? new Date(String(req.query.toDate)) : undefined,
    asOfDate: req.query.asOfDate ? new Date(String(req.query.asOfDate)) : undefined,
    branchId: req.query.branchId ? String(req.query.branchId) : undefined,
    accountId: req.query.accountId ? String(req.query.accountId) : undefined,
    compareFromDate: req.query.compareFromDate
      ? new Date(String(req.query.compareFromDate))
      : undefined,
    compareToDate: req.query.compareToDate
      ? new Date(String(req.query.compareToDate))
      : undefined,
  };
}

router.get('/reports/trial-balance', requirePermission('REPORT_VIEW'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const filter = parseReportFilter(req);
    const data = await getTrialBalanceReport(filter);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.get('/reports/profit-and-loss', requirePermission('REPORT_VIEW'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const filter = parseReportFilter(req);
    const current = await getProfitAndLossReport(filter);
    let comparative = null;
    if (filter.compareFromDate && filter.compareToDate) {
      comparative = await getProfitAndLossReport({
        ...filter,
        fromDate: filter.compareFromDate,
        toDate: filter.compareToDate,
      });
    }
    res.json({ success: true, data: { current, comparative } });
  } catch (err) {
    next(err);
  }
});

router.get('/reports/balance-sheet', requirePermission('REPORT_VIEW'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const filter = parseReportFilter(req);
    const data = await getBalanceSheetReport(filter);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.get('/reports/cash-flow', requirePermission('REPORT_VIEW'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const filter = parseReportFilter(req);
    const data = await getCashFlowReport(filter);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.get('/reports/general-ledger', requirePermission('REPORT_VIEW'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const filter = parseReportFilter(req);
    const data = await getGeneralLedgerReport(filter);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.get('/reports/aging', requirePermission('REPORT_VIEW'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const type = String(req.query.type || 'AR').toUpperCase() === 'AP' ? 'AP' : 'AR';
    const asOfDate = req.query.asOfDate ? new Date(String(req.query.asOfDate)) : new Date();
    const data = await getAgingReport(req.user!.companyId, type, asOfDate);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.get('/reports/books', requirePermission('REPORT_VIEW'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const modeRaw = String(req.query.mode || 'DAY_BOOK').toUpperCase();
    const mode = (['DAY_BOOK', 'CASH_BOOK', 'BANK_BOOK', 'JOURNAL_REGISTER'].includes(modeRaw)
      ? modeRaw
      : 'DAY_BOOK') as 'DAY_BOOK' | 'CASH_BOOK' | 'BANK_BOOK' | 'JOURNAL_REGISTER';
    const data = await getDayBookAndCashBook(parseReportFilter(req), mode);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.get('/reports/export', requirePermission('REPORT_EXPORT'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const reportType = String(req.query.type || 'trial-balance');
    const format = String(req.query.format || 'xlsx').toLowerCase();
    const filter = parseReportFilter(req);

    let title = 'Financial Report';
    let headers: string[] = [];
    let rows: Array<Array<string | number>> = [];

    if (reportType === 'trial-balance') {
      const tb = await getTrialBalanceReport(filter);
      title = 'Trial Balance';
      headers = ['Code', 'Account', 'Class', 'Opening Dr', 'Opening Cr', 'Period Dr', 'Period Cr', 'Closing Dr', 'Closing Cr'];
      rows = tb.rows.map((r) => [
        r.code,
        r.name,
        r.classification,
        fromMinorUnits(r.openingDebitMinor, tb.currencyPrecision),
        fromMinorUnits(r.openingCreditMinor, tb.currencyPrecision),
        fromMinorUnits(r.periodDebitMinor, tb.currencyPrecision),
        fromMinorUnits(r.periodCreditMinor, tb.currencyPrecision),
        fromMinorUnits(r.closingDebitMinor, tb.currencyPrecision),
        fromMinorUnits(r.closingCreditMinor, tb.currencyPrecision),
      ]);
      rows.push([
        'TOTAL',
        '',
        '',
        fromMinorUnits(tb.totals.openingDebitMinor, tb.currencyPrecision),
        fromMinorUnits(tb.totals.openingCreditMinor, tb.currencyPrecision),
        fromMinorUnits(tb.totals.periodDebitMinor, tb.currencyPrecision),
        fromMinorUnits(tb.totals.periodCreditMinor, tb.currencyPrecision),
        fromMinorUnits(tb.totals.closingDebitMinor, tb.currencyPrecision),
        fromMinorUnits(tb.totals.closingCreditMinor, tb.currencyPrecision),
      ]);
    } else if (reportType === 'profit-and-loss') {
      const pnl = await getProfitAndLossReport(filter);
      title = 'Profit and Loss Statement';
      headers = ['Section', 'Code', 'Account', 'Amount'];
      const pushSec = (secName: string, arr: Array<{ code: string; name: string; amountMinor: number }>) => {
        for (const item of arr) {
          rows.push([secName, item.code, item.name, fromMinorUnits(item.amountMinor, pnl.currencyPrecision)]);
        }
      };
      pushSec('Revenue', pnl.sections.revenue);
      pushSec('Other Income', pnl.sections.otherIncome);
      pushSec('Cost of Goods Sold', pnl.sections.cogs);
      pushSec('Operating Expenses', pnl.sections.operatingExpenses);
      pushSec('Administrative Expenses', pnl.sections.adminExpenses);
      pushSec('Finance Expenses', pnl.sections.financeExpenses);
      rows.push(['NET PROFIT / LOSS', '', '', fromMinorUnits(pnl.netProfitMinor, pnl.currencyPrecision)]);
    } else if (reportType === 'balance-sheet') {
      const bs = await getBalanceSheetReport(filter);
      title = 'Balance Sheet';
      headers = ['Category', 'Code', 'Account', 'Amount'];
      const pushSec = (secName: string, arr: Array<{ code: string; name: string; amountMinor: number }>) => {
        for (const item of arr) {
          rows.push([secName, item.code, item.name, fromMinorUnits(item.amountMinor, bs.currencyPrecision)]);
        }
      };
      pushSec('Current Assets', bs.sections.currentAssets);
      pushSec('Non-Current Assets', bs.sections.nonCurrentAssets);
      pushSec('Current Liabilities', bs.sections.currentLiabilities);
      pushSec('Non-Current Liabilities', bs.sections.nonCurrentLiabilities);
      pushSec('Equity', bs.sections.equity);
      rows.push(['Current Period Earnings', '', '', fromMinorUnits(bs.currentPeriodEarningsMinor, bs.currencyPrecision)]);
      rows.push(['TOTAL ASSETS', '', '', fromMinorUnits(bs.totalAssetsMinor, bs.currencyPrecision)]);
      rows.push(['TOTAL LIABILITIES + EQUITY', '', '', fromMinorUnits(bs.totalLiabilitiesMinor + bs.totalEquityWithEarningsMinor, bs.currencyPrecision)]);
    } else if (reportType === 'cash-flow') {
      const cf = await getCashFlowReport(filter);
      title = 'Cash Flow Statement';
      headers = ['Activity', 'Description', 'Amount'];
      for (const item of cf.activities.operating) rows.push(['Operating', item.label, fromMinorUnits(item.amountMinor, cf.currencyPrecision)]);
      for (const item of cf.activities.investing) rows.push(['Investing', item.label, fromMinorUnits(item.amountMinor, cf.currencyPrecision)]);
      for (const item of cf.activities.financing) rows.push(['Financing', item.label, fromMinorUnits(item.amountMinor, cf.currencyPrecision)]);
      rows.push(['SUMMARY', 'Opening Cash', fromMinorUnits(cf.openingCashMinor, cf.currencyPrecision)]);
      rows.push(['SUMMARY', 'Net Cash Movement', fromMinorUnits(cf.netCashMovementMinor, cf.currencyPrecision)]);
      rows.push(['SUMMARY', 'Closing Cash', fromMinorUnits(cf.closingCashMinor, cf.currencyPrecision)]);
    } else {
      throw new BadRequestError(`Unsupported export report type "${reportType}"`);
    }

    if (format === 'csv') {
      const csv = generateCsvString(headers, rows);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="${reportType}.csv"`);
      res.send(csv);
    } else if (format === 'pdf') {
      const pdf = await generatePdfBuffer(title, `Generated ${new Date().toISOString().slice(0, 10)}`, headers, rows);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${reportType}.pdf"`);
      res.send(pdf);
    } else {
      const xlsx = await generateExcelBuffer(title, headers, rows);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${reportType}.xlsx"`);
      res.send(xlsx);
    }
  } catch (err) {
    next(err);
  }
});

export default router;

