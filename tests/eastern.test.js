const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const context = vm.createContext({ TextDecoder });
const entry = read('index.html');
const scripts = [...entry.matchAll(/<script defer src="(src\/(?:core|platforms)\/[^"]+)"/g)];
for (const [, file] of scripts) {
  vm.runInContext(read(file), context, { filename: file });
}

const { csv, convertReport, exporters, platforms } = context.PlatformOrders;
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
  const reordered = csv.parseCsv(fixture).map(row => row.slice().reverse().map(csv.csvField).join(',')).join('\n');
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

test('TSV and CSV use all 34 columns and include manual edits', () => {
  const rows = convertReport(fixture, template);
  rows[0].values.date = '2026/12/18';
  rows[0].values.sku = '0000124';
  const tsv = exporters.toTsv(template.columns, rows).split('\n').map(row => row.split('\t'));
  const exported = exporters.toCsv(template.columns, rows);
  assert.ok(exported.startsWith('\uFEFF'));
  const [headers, ...details] = structuredClone(csv.parseCsv(exported));
  assert.deepEqual(headers, expectedHeaders);
  assert.deepEqual(tsv, details);
  assert.ok(tsv.every(row => row.length === 34));
  assert.equal(tsv[0][2], '0000124');
  assert.equal(tsv[0][31], '000990');
  assert.equal(tsv[0][33], '2026/12/18');
  assert.equal(tsv[1][33], '');
});
