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

test('Eastern identifies the default and unlockable preview fields', () => {
  assert.deepEqual(Array.from(template.columns.filter(column => column.editable), column => column.key), [
    'quantity', 'note', 'packages', 'date',
  ]);
  assert.deepEqual(Array.from(template.columns.filter(column => column.lockable), column => column.key), [
    'sku', 'color', 'style', 'product', 'name', 'address', 'dayPhone', 'nightPhone', 'mobile', 'amount', 'settlement',
  ]);
});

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
  assert.equal(product.values.amount, '1499');
  assert.equal(product.values.date, '2026/12/21');
  assert.equal(product.hints.date[0], '預計入庫日 2026/12/21');
  assert.equal(gift.values.date, '2026/12/18');
  assert.equal(gift.hints.date[0], '出貨指示日 2026/12/18');
  assert.ok(product.hints.product.some(hint => hint && hint.tone === 'warning' && hint.text === '可能是組合包，請核對出貨單位'));
  assert.ok(gift.hints.product.some(hint => hint && hint.tone === 'error' && hint.text.includes('贈品')));
  assert.equal(gift.values.amount, '');
});

test('Eastern bundle detection affects hints only', () => {
  const report = structuredClone(csv.parseCsv(fixture));
  const productColumn = report[0].indexOf('商品名稱');
  const productName = report[1][productColumn].replace(' x 3包', '');
  report[1][productColumn] = productName;
  const [single] = context.PlatformOrders.orderConverter.convertRows(report, template);
  assert.ok(!single.hints.product.some(hint => hint?.tone === 'warning'));

  for (const pack of ['x 3包', '× 20入', 'X 24罐', '*50入']) {
    const description = `${productName} ${pack}`;
    report[1][productColumn] = description;
    const [bundle] = context.PlatformOrders.orderConverter.convertRows(report, template);
    assert.equal(bundle.values.product, description);
    assert.equal(bundle.values.quantity, '1');
    assert.deepEqual(structuredClone(bundle.values), structuredClone({ ...single.values, product: description }));
    assert.ok(bundle.hints.product.some(hint => hint?.text === '可能是組合包，請核對出貨單位'));
  }
});

test('Eastern recognizes alternate labels without accepting reports missing delivery details', () => {
  const { convertRows } = context.PlatformOrders.orderConverter;
  const [headers, product] = structuredClone(csv.parseCsv(fixture));
  headers[headers.indexOf('訂單號碼')] = '訂單編號';
  headers[headers.indexOf('廠商商品號碼')] = '廠商料號';
  headers.push('顏色款式');
  product.push('共同/男用M(42片)');
  product[headers.indexOf('商品名稱')] = '測試禮貌帶 X 4包(男用 / 女用)';
  const [order] = convertRows([headers, product], template);
  assert.equal(order.values.order, '000081');
  assert.equal(order.values.sku, '0000123');
  assert.equal(order.values.quantity, '1');
  assert.equal(order.values.product, '測試禮貌帶 X 4包(男用 / 女用) 男用M(42片)');
  assert.ok(order.hints.product.includes('來源規格：男用M(42片)'));
  assert.equal(order.hints.quantity[2].value, '4 包');
  product[headers.indexOf('顏色款式')] = '藍／共同';
  const [commonStyle] = convertRows([headers, product], template);
  assert.equal(commonStyle.values.product, '測試禮貌帶 X 4包(男用 / 女用)');

  const omitted = new Set(['訂單項次', '客戶名稱', '客戶電話', '配送地址']);
  const shippingSummary = headers.filter(header => !omitted.has(header));
  assert.throws(() => convertRows([shippingSummary], template), /缺少欄位：訂單項次、客戶名稱、客戶電話、配送地址。$/);
});

test('Eastern removes a trailing -網 before adding the style to F and keeps D and E editable', () => {
  const [headers, product, gift] = structuredClone(csv.parseCsv(fixture));
  const nameColumn = headers.indexOf('商品名稱');
  product[nameColumn] += ' -網';
  gift[nameColumn] = '測試贈品-網版-網';
  headers.push('顏色', '款式');
  product.push('藍', '高齡犬羊肉／雞肉');
  gift.push('粗', ' 共同 ');
  const rows = context.PlatformOrders.orderConverter.convertRows([headers, product, gift], template);
  const productName = '測試品 "特規", 罐頭 x 3包 高齡犬羊肉／雞肉';
  const copied = () => exporters.toTsv(template.columns, rows).split('\n').map(row => row.split('\t').slice(3, 6));
  assert.deepEqual(copied(), [['', '', productName], ['', '', '測試贈品-網版']]);
  assert.deepEqual(Array.from(template.columns.slice(3, 5), column => column.display || column.label), ['顏色', '款式']);

  rows[0].values.color = 'C41-4';
  rows[0].values.style = '補運費';
  assert.deepEqual(copied(), [['C41-4', '補運費', productName], ['', '', '測試贈品-網版']]);

  const output = XLSX.read(exporters.toXlsx(template, rows), { type: 'array' }).Sheets.東森;
  assert.deepEqual([output.D1.v, output.E1.v, output.D2.v, output.E2.v, output.D3.v, output.E3.v], [
    '顏色', '款式', 'C41-4', '補運費', '', '',
  ]);
  assert.equal(output.F2.v, productName);
  assert.equal(output.F3.v, '測試贈品-網版');
  assert.ok(rows[0].hints.product.includes('來源規格：藍／高齡犬羊肉／雞肉'));
  assert.ok(rows[1].hints.product.includes('來源規格：粗'));
});

test('Eastern shows distinct pack and loose-unit counts only for a single clear bundle size', () => {
  const report = structuredClone(csv.parseCsv(fixture));
  const product = report[0].indexOf('商品名稱');
  const quantity = report[0].indexOf('數量');
  report[1][product] = '測試罐頭 X 24罐';
  report[1][quantity] = '2';
  let [order] = context.PlatformOrders.orderConverter.convertRows(report, template);
  assert.equal(order.values.quantity, '2');
  assert.deepEqual(structuredClone(order.hints.quantity), [
    '依原訂購量核對',
    { text: '整組撿貨', value: '2 組', tone: 'warning' },
    { text: '拆開撿貨', value: '48 罐', tone: 'warning' },
  ]);
  order.values.quantity = '48';
  assert.equal(exporters.toTsv(template.columns, [order]).split('\t')[6], '48');
  const exported = XLSX.read(exporters.toXlsx(template, [order]), { type: 'array' });
  assert.equal(exported.Sheets.東森.G2.v, 48);

  report[1][product] = '測試桶裝肉泥14g*50入';
  report[1][quantity] = '1';
  [order] = context.PlatformOrders.orderConverter.convertRows(report, template);
  assert.equal(order.values.quantity, '1');
  assert.equal(order.hints.quantity[2].value, '50 入');

  report[1][product] += ' + 罐頭 x 1罐';
  [order] = context.PlatformOrders.orderConverter.convertRows(report, template);
  assert.equal(order.values.quantity, '1');
  assert.equal(order.hints.quantity.length, 0);
  assert.ok(order.hints.product.some(hint => hint?.text === '可能是組合包，請核對出貨單位'));
});

test('Nested bundle hints count boxes per order group and preserve the stock-in date', () => {
  const report = structuredClone(csv.parseCsv(fixture));
  const product = report[0].indexOf('商品名稱');
  const quantity = report[0].indexOf('數量');
  report[1][product] = '法國皇家 犬專用濕糧85g*12包/盒 (3盒組) (LWW/DMW/UW)-網';

  for (const [ordered, boxes] of [['1', '3'], ['2', '6']]) {
    report[1][quantity] = ordered;
    const [order] = context.PlatformOrders.orderConverter.convertRows(report, template);
    assert.equal(order.values.quantity, ordered);
    assert.equal(order.values.date, '2026/12/21');
    assert.deepEqual(structuredClone(order.hints.quantity), [
      '每盒 12 包，每組 3 盒',
      { text: '撿貨數量', value: `${boxes} 盒`, tone: 'warning' },
    ]);
  }

  report[1][product] = report[1][product].replace(' (3盒組)', '');
  const [orderWithoutGroupSize] = context.PlatformOrders.orderConverter.convertRows(report, template);
  assert.equal(orderWithoutGroupSize.hints.quantity.length, 0);
  assert.ok(orderWithoutGroupSize.hints.product.some(hint => hint?.text === '可能是組合包，請核對出貨單位'));
});

test('Eastern takes stock-in dates and only prefills whole order amounts', () => {
  const report = structuredClone(csv.parseCsv(fixture));
  const amount = report[0].indexOf('售價');
  const stockin = report[0].indexOf('預計入庫日');
  const shipping = report[0].indexOf('出貨指示日');
  const quantity = report[0].indexOf('數量');
  report[1][amount] = '1499.25';
  report[1][stockin] = '20261221';
  report[2][quantity] = '1';
  report[2][shipping] = '';
  const [product, gift] = context.PlatformOrders.orderConverter.convertRows(report, template);
  assert.equal(product.values.amount, '');
  assert.equal(product.values.date, '2026/12/21');
  assert.equal(gift.values.amount, '0');
  assert.equal(gift.values.date, '');
  assert.ok(!gift.hints.date.some(Boolean));
});

test('XLS import finds the shipping sheet and preserves formatted identifiers', () => {
  const [headers, ...details] = structuredClone(csv.parseCsv(fixture));
  const english = headers.map(header => template.headerAliases[header]);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['說明']]), '封面');
  const sheet = XLSX.utils.aoa_to_sheet([['東森出貨報表'], [], headers, english, ...details]);
  sheet.E5 = { t: 'n', v: 123, z: '0000000' };
  sheet.E6 = { t: 'n', v: 4712345678901, z: '0.00E+00' };
  const serial = (Date.UTC(2026, 11, 21) - Date.UTC(1899, 11, 30)) / 86400000;
  sheet.P5 = { t: 'n', v: serial, z: 'mmm d, yyyy' };
  sheet.N6 = { t: 'n', v: serial - 3, z: 'mmm d, yyyy' };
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
  rows[0].values.dayPhone = '0212345678';
  rows[0].values.nightPhone = '031234567';
  rows[0].values.note = '=待核對';
  rows[0].values.amount = '1,499.00';
  const tsv = exporters.toTsv(template.columns, rows).split('\n').map(row => row.split('\t'));
  assert.ok(tsv.every(row => row.length === 34));
  assert.equal(tsv[0][6], '1');
  assert.deepEqual(tsv[0].slice(11, 14), ['0212345678', '031234567', '0900000001']);
  assert.equal(tsv[0][17], "'=待核對");
  assert.equal(tsv[0][26], '1499');
  assert.equal(tsv[0][33], '2026/12/18');

  const workbook = XLSX.read(exporters.toXlsx(template, rows), { type: 'array', cellNF: true });
  assert.deepEqual(workbook.SheetNames, ['東森']);
  const sheet = workbook.Sheets.東森;
  assert.equal(sheet['!ref'], 'A1:AH3');
  assert.deepEqual(XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' })[0], expectedHeaders);
  assert.equal(sheet.B2.v, '000081');
  assert.equal(sheet.C2.t, 's');
  assert.equal(sheet.C2.v, '0000124');
  assert.equal(sheet.L2.t, 's');
  assert.equal(sheet.L2.v, '0212345678');
  assert.equal(sheet.M2.t, 's');
  assert.equal(sheet.M2.v, '031234567');
  assert.equal(sheet.N2.v, '0900000001');
  assert.equal(sheet.R2.v, '=待核對');
  assert.equal(sheet.R2.f, undefined);
  assert.equal(sheet.G2.t, 'n');
  assert.equal(sheet.G2.v, 1);
  assert.equal(sheet.AA2.v, 1499);
  assert.equal(sheet.AA2.z, '0');
  assert.equal(sheet.AF2.v, '000990');
  assert.equal(sheet.AH2.v, '2026/12/18');
  assert.equal(sheet.AH3.v, '2026/12/18');
});

test('TSV and XLSX reject fractional, negative and non-gift zero order amounts', () => {
  const rows = convertReport(fixture, template);
  for (const value of ['1499.25', '-1', '0']) {
    rows[0].values.amount = value;
    assert.throws(() => exporters.toTsv(template.columns, rows), /第 1 筆「訂單金額」請填正整數/);
    assert.throws(() => exporters.toXlsx(template, rows), /第 1 筆「訂單金額」請填正整數/);
  }
});
