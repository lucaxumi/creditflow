import { strToU8, zipSync } from 'fflate';
import PDFDocument from 'pdfkit';

export type Table = {
  title: string;
  subtitle: string;
  headers: string[];
  rows: (string | number)[][];
};

const escape = (value: string) =>
  value
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

// Text is written as inline strings, so it can never be evaluated as a formula.
const cell = (value: string | number) =>
  typeof value === 'number'
    ? `<c><v>${value}</v></c>`
    : `<c t="inlineStr"><is><t xml:space="preserve">${escape(value)}</t></is></c>`;

export function toXlsx({ title, subtitle, headers, rows }: Table): Buffer {
  const data = [[title], [subtitle], [], headers, ...rows]
    .map((row) => `<row>${row.map(cell).join('')}</row>`)
    .join('');
  const xml = (body: string) => strToU8('<?xml version="1.0" encoding="UTF-8"?>' + body);
  const pkg = 'http://schemas.openxmlformats.org/package/2006';
  const doc = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  return Buffer.from(
    zipSync({
      '[Content_Types].xml': xml(
        `<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${type}.worksheet+xml"/></Types>`,
      ),
      '_rels/.rels': xml(
        `<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${doc}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      ),
      'xl/workbook.xml': xml(
        `<workbook xmlns="${main}" xmlns:r="${doc}"><sheets><sheet name="Solicitudes" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      ),
      'xl/_rels/workbook.xml.rels': xml(
        `<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${doc}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
      ),
      'xl/worksheets/sheet1.xml': xml(
        `<worksheet xmlns="${main}"><sheetData>${data}</sheetData></worksheet>`,
      ),
    }),
  );
}

export function toPdf({ title, subtitle, headers, rows }: Table): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.fontSize(14).text(title);
    doc.fontSize(9).text(subtitle).moveDown();
    const width = (doc.page.width - 80) / headers.length;
    const line = (values: (string | number)[]) => {
      if (doc.y > doc.page.height - 60) doc.addPage();
      const y = doc.y;
      values.forEach((value, index) =>
        doc.text(String(value), 40 + index * width, y, { width: width - 4, lineBreak: false }),
      );
      doc.x = 40;
      doc.y = y + 14;
    };
    line(headers);
    rows.forEach(line);
    doc.end();
  });
}
