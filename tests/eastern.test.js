const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const XLSX = require('../assets/vendor/sheetjs-0.20.3/xlsx.full.min.js');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const context = vm.createContext({ TextDecoder, XLSX });
const entry = read('index.html');
const scripts = [...entry.matchAll(/<script defer src="(src\/(?:core|platforms)\/[^"]+)"/g)];
for (const [, file] of scripts) {
  vm.runInContext(read(file), context, { filename: file });
}

const { csv, convertReport, convertWorkbook, exporters, platforms } = context.PlatformOrders;
const template = platforms.get('eastern');
const fixture = read('tests/fixtures/eastern/orders.csv');
const expectedHeaders = [
  '', '訂單編號', '出貨商品編號', '顏色', '款式', '商品名稱', '數量', '單價', '提貨人姓名',
  '提貨人郵遞區號', '提貨人地址', '提貨人日間電話', '提貨人夜間電話', '提貨人行動電話',
  '出貨客戶(平台)名稱', '出貨客戶(平台)網址', '出貨客戶(平台)客服電話', '備註', '付款方式',
  '代收總金額', '送達日', '1:早,2:午,3:晚', '件數', '末五碼', '付款方式', '發票編號',
  '訂單金額', '對帳金額', '成本', '利潤', '額外運費', '對帳用品編號', '', '訂單日期',
];

test('CSV preserves quoted commas, escaped quotes, line breaks and leading zeros', () => {
  const input = '\uFEFF編號,品名\r\n0003,"名稱,含""引號""\r\n下一行"\r\n';
  assert.deepEqual(structuredClone(csv.parseCsv(input)), [
    ['編號', '品名'], ['0003', '名稱,含"引號"\n下一行'],
  ]);
  assert.throws(() => csv.parseCsv('a,"unclosed'), /未關閉的引號/);
});

test('Eastern accepts Chinese, bilingual and legacy English headers', () => {
  const [headers, ...details] = fixture.trimEnd().split('\n');
  const english = csv.parseCsv(headers)[0].map(header => template.headerAliases[header]).join(',');
  const quote = cell => `"${cell.replaceAll('"', '""')}"`;
  const reordered = csv.parseCsv(fixture).map(row => row.slice().reverse().map(quote).join(',')).join('\n');
  const expected = structuredClone(convertReport(fixture, template));
  assert.equal(expected.length, 2);
  for (const report of [[headers, english, ...details].join('\n'), [english, ...details].join('\n'), reordered]) {
    assert.deepEqual(structuredClone(convertReport(report, template)), expected);
  }
  assert.throws(() => convertReport('order_date,order_sn,item_no\n2026-12-18,1,1', template), /缺少欄位/);
});

test('Eastern preserves distinct items and identifies fields for manual review', () => {
  const [product, gift] = convertReport(fixture, template);
  assert.equal(product.values.order, gift.values.order);
  assert.equal(product.hints.order[0], '項次 1');
  assert.equal(gift.hints.order[0], '項次 2');
  assert.equal(product.values.sku, '0000123');
  assert.equal(product.values.mobile, '0900000001');
  assert.equal(product.values.amount, '1,499.00');
  assert.ok(product.hints.product.some(hint => hint && hint.tone === 'warning' && hint.text.includes('組合包')));
  assert.ok(gift.hints.product.some(hint => hint && hint.tone === 'error' && hint.text.includes('贈品')));
  assert.equal(gift.values.amount, '');
});

test('XLS import finds the shipping sheet and preserves formatted identifiers', () => {
  const [headers, ...details] = structuredClone(csv.parseCsv(fixture));
  const english = headers.map(header => template.headerAliases[header]);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['說明']]), '封面');
  const sheet = XLSX.utils.aoa_to_sheet([['東森出貨報表'], [], headers, english, ...details]);
  sheet.E5 = { t: 'n', v: 123, z: '0000000' };
  sheet.E6 = { t: 'n', v: 4712345678901, z: '0.00E+00' };
  XLSX.utils.book_append_sheet(workbook, sheet, '出貨明細');

  const data = XLSX.write(workbook, { bookType: 'biff8', type: 'array' });
  const imported = structuredClone(convertWorkbook(data, template));
  const expected = structuredClone(convertReport(fixture, template));
  expected[1].values.sku = '4712345678901';
  assert.deepEqual(imported, expected);
});

test('XLS import rejects workbooks without a shipping report header', () => {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['order_date', 'order_sn', 'item_no']]), '銷售報表');
  assert.throws(() => convertWorkbook(XLSX.write(workbook, { bookType: 'biff8', type: 'array' }), template), /找不到.*表頭/);
});

test('TSV and XLSX use all 34 columns and include manual edits', () => {
  const rows = convertReport(fixture, template);
  rows[0].values.date = '2026/12/18';
  rows[0].values.sku = '0000124';
  rows[0].values.note = '=待核對';
  const tsv = exporters.toTsv(template.columns, rows).split('\n').map(row => row.split('\t'));
  assert.ok(tsv.every(row => row.length === 34));
  assert.equal(tsv[0][17], "'=待核對");

  const workbook = XLSX.read(exporters.toXlsx(template, rows), { type: 'array', cellNF: true });
  assert.deepEqual(workbook.SheetNames, ['東森']);
  const sheet = workbook.Sheets.東森;
  assert.equal(sheet['!ref'], 'A1:AH3');
  assert.deepEqual(XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' })[0], expectedHeaders);
  assert.equal(sheet.B2.v, '000081');
  assert.equal(sheet.C2.t, 's');
  assert.equal(sheet.C2.v, '0000124');
  assert.equal(sheet.N2.v, '0900000001');
  assert.equal(sheet.R2.v, '=待核對');
  assert.equal(sheet.R2.f, undefined);
  assert.equal(sheet.G2.t, 'n');
  assert.equal(sheet.AA2.v, 1499);
  assert.equal(sheet.AA2.z, '#,##0.00');
  assert.equal(sheet.AF2.v, '000990');
  assert.equal(sheet.AH2.v, '2026/12/18');
  assert.equal(sheet.AH3.v, '');
});
