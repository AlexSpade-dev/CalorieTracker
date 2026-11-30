import { buildCsv, buildXlsx } from '../src/lib/xlsxWriter';

// ---- tiny independent ZIP reader so we can check the file the writer produced ----
const crcTable = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = crcTable[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const u16 = (b, o) => b[o] | (b[o + 1] << 8);
const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;

function readZip(bytes) {
  const files = {};
  let o = 0, entries = 0;
  while (u32(bytes, o) === 0x04034b50) {
    const method = u16(bytes, o + 8), crc = u32(bytes, o + 14), size = u32(bytes, o + 18), nameLen = u16(bytes, o + 26), extraLen = u16(bytes, o + 28);
    const name = Buffer.from(bytes.slice(o + 30, o + 30 + nameLen)).toString('utf8');
    const data = bytes.slice(o + 30 + nameLen + extraLen, o + 30 + nameLen + extraLen + size);
    files[name] = { method, crc, size, data, text: Buffer.from(data).toString('utf8') };
    o += 30 + nameLen + extraLen + size;
    entries += 1;
  }
  const cdStart = o;
  const eocd = bytes.length - 22;
  return { files, entries, cdStart, eocdSig: u32(bytes, eocd), eocdEntries: u16(bytes, eocd + 10), eocdCdOffset: u32(bytes, eocd + 16) };
}

const sample = () => buildXlsx([
  { name: 'Summary', widths: [30, 20], rows: [['Metric', 'Value'], ['Days logged', '3 / 7'], ['Total intake (kcal)', 4210.5], ['Empty', null]] },
  { name: 'Meals', rows: [['Date', 'Food'], ['2026-11-23', 'Café & <b> "quotes" 🍳']] },
]);

describe('buildXlsx (Excel export)', () => {
  test('returns a ZIP (starts with PK) as bytes', () => {
    const x = sample();
    expect(x instanceof Uint8Array).toBe(true);
    expect(x[0]).toBe(0x50);
    expect(x[1]).toBe(0x4b);
  });

  test('contains every part an .xlsx needs', () => {
    const z = readZip(sample());
    ['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml']
      .forEach((n) => expect(Object.keys(z.files)).toContain(n));
  });

  test('ZIP structure is consistent (entry count, directory offset, stored, CRC and size)', () => {
    const z = readZip(sample());
    expect(z.eocdSig).toBe(0x06054b50);
    expect(z.eocdEntries).toBe(z.entries);
    expect(z.eocdCdOffset).toBe(z.cdStart);
    Object.keys(z.files).forEach((n) => {
      const f = z.files[n];
      expect(f.method).toBe(0);
      expect(f.size).toBe(f.data.length);
      expect(f.crc).toBe(crc32(f.data));
    });
  });

  test('workbook lists both sheets in order', () => {
    const wb = readZip(sample()).files['xl/workbook.xml'].text;
    expect(wb.indexOf('name="Summary"')).toBeLessThan(wb.indexOf('name="Meals"'));
  });

  test('sheet names drop illegal characters and are cut to 31 characters', () => {
    const wb = readZip(buildXlsx([{ name: 'A/B?*[x]:y', rows: [['h']] }, { name: 'X'.repeat(40), rows: [['h']] }])).files['xl/workbook.xml'].text;
    expect(wb).toContain('name="A B   x  y"');
    expect(wb).toContain(`name="${'X'.repeat(31)}"`);
    expect(wb).not.toContain('X'.repeat(32));
  });

  test('numbers are stored as numbers and text as text', () => {
    const s1 = readZip(sample()).files['xl/worksheets/sheet1.xml'].text;
    expect(s1).toContain('<c r="B3"><v>4210.5</v></c>');
    expect(s1).toContain('t="inlineStr"><is><t xml:space="preserve">3 / 7</t>');
  });

  test('header row is styled and the first row is frozen', () => {
    const s1 = readZip(sample()).files['xl/worksheets/sheet1.xml'].text;
    expect(s1).toContain('<c r="A1" s="1"');
    expect(s1).toContain('state="frozen"');
    expect(s1).not.toContain('<c r="A2" s="1"');
  });

  test('empty cells stay empty', () => {
    expect(readZip(sample()).files['xl/worksheets/sheet1.xml'].text).toContain('<c r="B4"/>');
  });

  test('special characters are escaped so the file cannot break', () => {
    const s2 = readZip(sample()).files['xl/worksheets/sheet2.xml'].text;
    expect(s2).toContain('&amp;');
    expect(s2).toContain('&lt;b&gt;');
    expect(s2).toContain('&quot;quotes&quot;');
    expect(s2).not.toContain('<b>');
  });

  test('accents and emoji survive', () => {
    const s2 = readZip(sample()).files['xl/worksheets/sheet2.xml'].text;
    expect(s2).toContain('Café');
    expect(s2).toContain('🍳');
  });

  test('control characters are removed', () => {
    const s = readZip(buildXlsx([{ name: 'S', rows: [['h'], ['a\u0001b\u0008c']] }])).files['xl/worksheets/sheet1.xml'].text;
    expect(s).toContain('>abc<');
  });

  test('columns past Z are named AA, AB ...', () => {
    const row = Array.from({ length: 28 }, (_, i) => `c${i}`);
    const s = readZip(buildXlsx([{ name: 'S', rows: [row] }])).files['xl/worksheets/sheet1.xml'].text;
    expect(s).toContain('r="Z1"');
    expect(s).toContain('r="AA1"');
    expect(s).toContain('r="AB1"');
  });

  test('column widths are written', () => {
    expect(readZip(sample()).files['xl/worksheets/sheet1.xml'].text).toContain('<col min="1" max="1" width="30" customWidth="1"/>');
  });
});

describe('buildCsv (CSV export)', () => {
  test('starts with a byte-order mark so Excel reads UTF-8', () => {
    expect(buildCsv([['a']]).charCodeAt(0)).toBe(0xfeff);
  });
  test('uses Windows line endings and ends with one', () => {
    expect(buildCsv([['a'], ['b']])).toBe('\ufeffa\r\nb\r\n');
  });
  test('quotes cells that contain commas, quotes or line breaks', () => {
    const out = buildCsv([['x, y', 'say "hi"', 'two\nlines']]);
    expect(out).toContain('"x, y"');
    expect(out).toContain('"say ""hi"""');
    expect(out).toContain('"two\nlines"');
  });
  test('defuses spreadsheet formulas typed as food names', () => {
    const out = buildCsv([['=SUM(1+1)', '+1', '-2x', '@cmd']]);
    expect(out).toContain("'=SUM(1+1)");
    expect(out).toContain("'+1");
    expect(out).toContain("'-2x");
    expect(out).toContain("'@cmd");
  });
  test('real negative numbers are not altered', () => {
    expect(buildCsv([[-150, 0, 2.5]])).toBe('\ufeff-150,0,2.5\r\n');
  });
  test('empty values become empty cells', () => {
    expect(buildCsv([['a', null, undefined, 'b']])).toBe('\ufeffa,,,b\r\n');
  });
});
