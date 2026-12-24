import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';

export async function generateExcelBuffer(
  sheetName: string,
  headers: string[],
  rows: Array<Array<string | number>>
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sheetName.slice(0, 31));
  sheet.addRow(headers);
  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true };
  for (const r of rows) {
    sheet.addRow(r);
  }
  sheet.columns.forEach((col) => {
    col.width = 20;
  });
  const arrBuf = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrBuf);
}

export async function generatePdfBuffer(
  title: string,
  subtitle: string,
  headers: string[],
  rows: Array<Array<string | number>>
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: 'A4', layout: 'landscape' });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(16).text(title, { bold: true } as never);
    doc.fontSize(10).fillColor('#555555').text(subtitle);
    doc.moveDown(1);

    doc.fillColor('#000000').fontSize(9);
    doc.text(headers.join('  |  '));
    doc.moveTo(40, doc.y + 2).lineTo(780, doc.y + 2).stroke();
    doc.moveDown(0.5);

    for (const r of rows) {
      doc.text(r.map((cell) => String(cell)).join('  |  '));
      if (doc.y > 530) {
        doc.addPage();
      }
    }
    doc.end();
  });
}

export function generateCsvString(headers: string[], rows: Array<Array<string | number>>): string {
  const escape = (val: string | number) => {
    const s = String(val ?? '');
    if (/[",\n\r]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  return [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
}

