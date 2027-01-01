import { unzipSync, strFromU8 } from 'fflate';
import { toPdf, toXlsx } from '../src/modules/reports/export-files';

const table = { title: 'T', subtitle: 'S', headers: ['A', 'B'], rows: [['=1+1 <x>', 5]] };

describe('Report files', () => {
  it('writes text as text and numbers as numbers in Excel', () => {
    const sheet = strFromU8(unzipSync(toXlsx(table))['xl/worksheets/sheet1.xml']!);
    expect(sheet).toContain('=1+1 &lt;x&gt;</t>');
    expect(sheet).toContain('<c><v>5</v></c>');
    expect(sheet).not.toContain('<f>');
  });

  it('produces a PDF', async () => {
    expect((await toPdf(table)).subarray(0, 5).toString()).toBe('%PDF-');
  });
});
