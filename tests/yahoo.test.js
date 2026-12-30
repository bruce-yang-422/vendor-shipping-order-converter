const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const XLSX = require('../assets/vendor/sheetjs-0.20.3/xlsx.full.min.js');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const context = vm.createContext({ TextDecoder, XLSX });
for (const [, file] of read('index.html').matchAll(/<script defer src="(src\/(?:core|platforms)\/[^\"]+)"/g)) {
  vm.runInContext(read(file), context, { filename: file });
}

const { convertReport, convertWorkbook, exporters, platforms, yahooPrices } = context.PlatformOrders;
const template = platforms.get('yahoo');
const headers = [
  '活動序號', '訂單編號', '供應商料號', '最晚出貨日', '商品屬性', '商品名稱', '數量', '成本小計',
  '收件人姓名', '收件人郵遞區號', '收件人地址', '收件人電話(日)', '收件人電話(夜)', '收件人行動電話',
  '轉單日', '應出貨日', '商品編號', '購物車備註', '合併序號', '代收總金額', '送達日', '1:早,2:午,3:晚', '件數',
];
const expectedHeaders = [
  '', '訂單編號', '出貨商品編號', '平台代碼', '平台商品編號', '商品名稱', '數量', '單價', '提貨人姓名',
  '提貨人郵遞區號', '提貨人地址', '提貨人日間電話', '提貨人夜間電話', '提貨人行動電話', '出貨客戶(平台)名稱',
  '出貨客戶(平台)網址', '出貨客戶(平台)客服電話', '備註', '付款方式', '代收總金額', '送達日', '1:早,2:午,3:晚',
  '件數', '末五碼', '付款方式', '發票編號', '訂單金額', '對帳金額', '成本', '利潤', '額外運費', '抽%', '', '訂單日期',
];
const productRow = [
  '活動001', 'RM0000000000001', '0000123456789', '2026/12/23 23:59', '規格甲', '測試商品', '2', '1,600',
  '測試使用者', '012', '測試地址', '02-00000000#001', '03-0000000', '0900-000001',
  '2026/12/21 9:05', '2026/12/22 23:59', '00123456', '放管理室', '001', '150', '2026/12/24', '2', '',
];
const giftRow = [
  '2', 'RM0000000000002', '0000123456790', '2026/12/23 23:59', '', '【好禮贈】測試商品', '2', '0',
  ...productRow.slice(8, 14), '0', '2026/12/21 09:05', '規格乙', '活動002', '未結案', '0', '00123457',
  '【好禮贈】測試商品', '2',
];
const toCsv = records => records.map(row => row.map(cell => `"${cell.replaceAll('"', '""')}"`).join(',')).join('\n');

test('Yahoo maps standard and alternate rows without changing their order', () => {
  const rows = convertReport(toCsv([headers, productRow, headers.map(() => ''), giftRow]), template);
  const [product, gift] = rows;
  assert.equal(rows.length, 2);
  assert.equal(product.values.order, 'RM0000000000001');
  assert.equal(product.groupKey, '001');
  assert.equal(product.sourceProductId, '00123456');
  assert.deepEqual(structuredClone(product.values), {
    carrier: '', order: 'RM0000000000001', sku: '0000123456789', product: '測試商品', quantity: '2',
    price: '', name: '測試使用者', postalCode: '012', address: '測試地址', dayPhone: '02-00000000#001',
    nightPhone: '03-0000000', mobile: '0900-000001', platformName: 'Yahoo購物中心', platformUrl: 'https://tw.buy.yahoo.com/',
    platformPhone: '(02)7723-8587', note: '配送前請先電聯，謝謝！', collectionAmount: '150', deliveryDate: '2026/12/24',
    deliverySlot: '2', packages: '1', payment: 'Yahoo購物中心', invoice: '免開', settlement: '1600', date: '2026/12/21',
  });
  assert.ok(product.hints.note.includes('購物車備註：放管理室'));
  assert.equal(gift.values.order, 'RM0000000000002');
  assert.equal(gift.groupKey, '');
  assert.equal(gift.sourceProductId, '00123457');
  assert.equal(gift.values.date, '2026/12/21');
  assert.equal(gift.values.collectionAmount, '');
  assert.equal(gift.values.deliveryDate, '');
  assert.equal(gift.values.deliverySlot, '');
  assert.equal(gift.values.packages, '2');
  assert.equal(gift.values.price, '0');
  assert.ok(gift.hints.date.some(hint => hint?.tone === 'warning'));
  assert.ok(gift.hints.product.includes('來源規格：規格乙'));
  assert.ok(gift.hints.product.includes('活動序號：活動002'));
});

test('Yahoo uses header names and reports an unrecognized row layout with its row number', () => {
  const reordered = [headers, productRow, giftRow].map(row => row.slice().reverse());
  assert.deepEqual(convertReport(toCsv(reordered), template), convertReport(toCsv([headers, productRow, giftRow]), template));
  const malformed = giftRow.slice();
  malformed[20] = '非商品編號';
  assert.throws(() => convertReport(toCsv([headers, productRow, malformed]), template), /第 3 列的轉單日或欄位排列有誤/);
  const invalidDate = productRow.slice();
  invalidDate[20] = '2026/02/30';
  invalidDate[21] = '4';
  const [details] = convertReport(toCsv([headers, invalidDate]), template);
  assert.equal(details.values.deliveryDate, '');
  assert.equal(details.values.deliverySlot, '');
  assert.equal(details.hints.note.filter(hint => hint?.tone === 'warning').length, 2);
});

test('Yahoo preview groups consecutive order numbers for the same recipient and address', () => {
  const withOrder = (row, order, edits = {}) => row.map((value, index) => index === 1 ? order : edits[index] ?? value);
  const rows = convertReport(toCsv([
    headers,
    withOrder(productRow, 'RM2612210001336', { 18: '' }),
    withOrder(giftRow, 'RM2612210001337'),
    withOrder(productRow, 'RM2612210001338', { 8: '另一位提貨人', 18: '' }),
    withOrder(productRow, 'RM2612210001339', { 18: '' }),
    withOrder(productRow, 'RM2612210001340', { 10: '另一個地址', 18: '' }),
    withOrder(productRow, 'RM2612220001340', { 18: '' }),
    withOrder(productRow, 'RM2612210001335', { 18: '' }),
    withOrder(productRow, 'RM2612210001341', { 8: '', 18: '' }),
    withOrder(productRow, 'RM2612210001342', { 8: '', 18: '' }),
    withOrder(productRow, 'RM2612210001350'),
    withOrder(productRow, 'RM2612210001352'),
  ]), template);
  const keys = rows.map(row => row.groupKey ? `group:${row.groupKey}` : `order:${row.values.order}`);
  const grouped = template.groupPreviewKeys(rows, keys);
  assert.equal(grouped[0], grouped[1]);
  assert.equal(grouped[0], grouped[6]);
  assert.equal(grouped[9], grouped[10]);
  assert.equal(new Set(grouped).size, 8);
  assert.deepEqual(exporters.toTsv(template.columns, rows).split('\n').map(row => row.split('\t')[1]),
    Array.from(rows, row => row.values.order));
});

test('Yahoo preview keeps orders from different carriers in separate groups', () => {
  const row = (carrier, order) => ({ values: { carrier, order, name: '測試收件人', address: '測試地址' } });
  const rows = [
    row('第三方物流', 'RM2612300000001'),
    row('7-11(物流交寄)', 'RM2612300000001'),
    row('', 'RM2612300000002'),
    row('第三方物流', 'RM2612300000002'),
  ];
  const groups = template.groupPreviewKeys(rows, ['group:001', 'group:001', 'order:2', 'order:2']);
  assert.equal(groups[0], groups[3]);
  assert.equal(new Set(groups).size, 3);
});

test('Yahoo third-party shipping reports can omit the four delivery columns', () => {
  const rows = convertReport(toCsv([headers.slice(0, 19), productRow.slice(0, 19)]), template);
  const [details] = rows;
  assert.equal(details.values.date, '2026/12/21');
  const output = exporters.toTsv(template.columns, rows).split('\t');
  assert.equal(output.length, 34);
  assert.equal(output[0], '第三方物流');
  assert.deepEqual(output.slice(19, 23), ['', '', '', '1']);
  assert.equal(output[27], '1600');
});

test('Yahoo imports the third-party HTML XLS with text before its metadata', () => {
  const source = [headers.slice(0, 19), productRow.slice(0, 19)];
  const htmlRows = source.map(row => `<tr>${row.map(cell => `<td><pre>${cell}</pre></td>`).join('')}</tr>`).join('');
  const html = `匯出報表<meta http-equiv='Content-Type' content='text/html; charset=utf-8'><table>${htmlRows}</table>`;
  const imported = convertWorkbook(new TextEncoder().encode(html), template, 'XLS');
  assert.deepEqual(imported, convertReport(toCsv(source), template));
  assert.equal(imported[0].values.carrier, '第三方物流');
});

test('Yahoo imports the convenience-store XLS and exports the source carrier in column A', () => {
  const pickupHeaders = [
    '超商類型', '訂單編號', '供應商料號', '應出貨日', '轉單日', '商品名稱', '數量', '金額小計',
    '收件人姓名', '活動序號', '取貨門市', '收件人電話', '收件人行動電話', '訂購人行動電話',
    '訂單狀態', '商品屬性', '商品類型', '最晚出貨日', '商品編號', '購物車備註', '訂購人姓名', '合併序號',
  ];
  const pickupRow = [
    '7-11(物流交寄)', 'RM2612300000001', '0000123456789', '2026/12/31 12:00', '2026/12/30 09:00',
    '測試商品', '2', '550', '測試收件人', '', '測試門市', '02-00000000', '0900-000001', '',
    '未出貨', '規格甲', '', '2026/12/31 23:59', '00123456', '', '', '',
  ];
  const source = [pickupHeaders, pickupRow];
  const htmlRows = source.map(row => `<tr>${row.map(cell => `<td><pre>${cell}</pre></td>`).join('')}</tr>`).join('');
  const html = `<meta http-equiv='Content-Type' content='text/html; charset=utf-8'><table>${htmlRows}</table>`;
  const imported = convertWorkbook(new TextEncoder().encode(html), template, 'XLS');
  assert.deepEqual(imported, convertReport(toCsv(source), template));
  const [pickup] = imported;
  assert.equal(pickup.sourceProductId, '00123456');
  assert.equal(pickup.values.carrier, '7-11(物流交寄)');
  assert.equal(pickup.values.address, '測試門市');
  assert.equal(pickup.values.dayPhone, '02-00000000');
  assert.equal(pickup.values.mobile, '0900-000001');
  assert.equal(pickup.values.date, '2026/12/30');
  assert.equal(pickup.values.settlement, '');
  assert.ok(pickup.hints.settlement.includes('來源金額小計：550'));
  const tsv = exporters.toTsv(template.columns, imported).split('\t');
  assert.equal(tsv.length, 34);
  assert.equal(tsv[0], '7-11(物流交寄)');
  const sheet = XLSX.read(exporters.toXlsx(template, imported), { type: 'array' }).Sheets.雅虎;
  assert.equal(sheet.A2.v, '7-11(物流交寄)');
  const nextPickup = { ...pickup, values: { ...pickup.values, order: 'RM2612300000002' } };
  const [firstGroup, secondGroup] = template.groupPreviewKeys([pickup, nextPickup], ['first', 'second']);
  assert.notEqual(firstGroup, secondGroup);
});

test('Yahoo catalog matches text identifiers and keeps all distinct prices for conflicts', () => {
  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([
    ['上架清單'], ['配件售價', '廠商料號', '賣場售價'],
    [1234.5, 123456789, 1000], ['1,234.50', '0000123456789', '1'],
    ['499', '222', '1'], ['599', '222', '1'], ['999', giftRow[2], '1'], ['20', '', '1'],
  ]);
  sheet.A3.z = '"NT$"#,##0.00';
  sheet.B3.z = '0000000000000';
  XLSX.utils.book_append_sheet(workbook, sheet, '清單');
  const catalog = yahooPrices.readCatalog(XLSX.write(workbook, { bookType: 'xlsx', type: 'array' }), '上架清單.xlsx');
  assert.deepEqual(Array.from(catalog.entries.get(productRow[2]).prices), ['1234.5']);
  assert.deepEqual(Array.from(catalog.entries.get('222').prices), ['499', '599']);
  assert.equal(catalog.conflicts, 1);
  assert.equal(catalog.skipped, 1);

  const alternateSku = sku => productRow.map((value, column) => column === 2 ? sku : value);
  const rows = convertReport(toCsv([headers, productRow, alternateSku('222'), alternateSku('missing'), giftRow]), template);
  yahooPrices.applyCatalog(rows, catalog);
  assert.deepEqual(Array.from(rows, row => row.values.price), ['1234.5', '', '', '0']);
  assert.match(rows[1].hints.price[0].text, /499、599/);
  assert.match(rows[2].hints.price[0].text, /找不到/);
  const orderAmounts = exporters.toTsv(template.columns, rows).split('\n').map(row => row.split('\t')[26]);
  assert.deepEqual(orderAmounts, ['1234.5', '', '', '0']);
  assert.equal(rows[0].values.settlement, '1600');

  rows[0].values.price = '1350';
  rows[0].priceEdited = true;
  const replacement = { entries: new Map([[productRow[2], ['1200']], ['222', { prices: ['499'], costs: ['400'] }]]) };
  yahooPrices.applyCatalog(rows, replacement);
  assert.deepEqual(Array.from(rows, row => row.values.price), ['1350', '499', '', '0']);
  yahooPrices.applyCatalog(rows);
  assert.deepEqual(Array.from(rows, row => row.values.price), ['1350', '', '', '0']);
});

test('Yahoo order product IDs select the catalog price when the supplier SKU also matches', () => {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
    ['賣場編號', '商品序號', '供應商料號', '配件售價', '商品成本'],
    ['100001', '00123456', productRow[2], 450, 800],
    ['100002', '00543210', productRow[2], 499, 850],
    ['100003', '00123456', 'other-sku', 520, 350],
    ['100004', '00900000', 'only-one-price', 600, 800],
    ['100005', '00400000', 'price-conflict', 700, 800],
    ['100006', '00400000', 'price-conflict', 750, 810],
    ['100007', '00123457', giftRow[2], 0, 55],
    ['100008', '00800000', productRow[2], '', 800],
  ]), '上架清單');
  const catalog = yahooPrices.readCatalog(XLSX.write(workbook, { bookType: 'xlsx', type: 'array' }), '上架清單.xlsx');
  assert.equal(catalog.productConflicts, 1);
  assert.equal(catalog.skipped, 1);
  assert.deepEqual(structuredClone(catalog.productEntries.get(JSON.stringify(['00543210', productRow[2]]))), {
    prices: ['499'],
  });
  const item = (id, sku) => productRow.map((value, column) => column === 16 ? id : column === 2 ? sku : value);
  const rows = convertReport(toCsv([
    headers, productRow, item('00543210', productRow[2]), item('00123456', 'only-one-price'),
    item('', 'only-one-price'), item('00400000', 'price-conflict'), giftRow, item('00800000', productRow[2]),
  ]), template);
  yahooPrices.applyCatalog(rows, catalog);
  assert.deepEqual(Array.from(rows, row => row.values.price), ['450', '499', '', '600', '', '0', '']);
  assert.match(rows[2].hints.price[0].text, /找不到商品序號與料號皆相符/);
  assert.match(rows[4].hints.price[0].text, /700、750/);
  assert.match(rows[6].hints.price[0].text, /缺少配件售價/);
  assert.ok(rows.every(row => !Object.hasOwn(row.hints, 'cost')));
});

test('Yahoo zero-cost gift markers allow product-name edits', () => {
  const item = (product, subtotal, quantity = '2') => productRow.map((value, index) => {
    if (index === 5) return product;
    if (index === 6) return quantity;
    if (index === 7) return subtotal;
    return value;
  });
  const rows = convertReport(toCsv([
    headers,
    item('測試商品【贈】', '0'),
    item('【好禮贈】測試商品', '0'),
    item('【贈】測試商品', '100'),
    item('贈品測試商品', '0'),
    item('【好禮贈】測試商品', '0', '0'),
  ]), template);
  const productColumn = template.columns.find(column => column.key === 'product');
  assert.deepEqual(Array.from(rows, row => productColumn.editableWhen(row)), [true, true, false, false, false]);
});

test('Yahoo exports keep E and AC blank and copy the edited unit price to AA', () => {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([headers, productRow, giftRow]), '原訂單');
  const rows = convertWorkbook(XLSX.write(workbook, { bookType: 'biff8', type: 'array' }), template);
  const xlsxRows = convertWorkbook(XLSX.write(workbook, { bookType: 'xlsx', type: 'array' }), template, 'XLSX');
  assert.deepEqual(xlsxRows, rows);
  rows[0].values.price = '1,025.25';
  const tsv = exporters.toTsv(template.columns, rows).split('\n').map(line => line.split('\t'));
  assert.equal(template.columns[4].label, '平台商品編號');
  assert.ok(!template.columns[4].editable && !template.columns[4].lockable);
  assert.equal(template.columns[28].label, '成本');
  assert.ok(!template.columns[28].compact);
  assert.ok(!template.columns[28].editable);
  assert.ok(!template.columns[28].lockable);
  assert.ok(tsv.every(row => row.length === 34));
  assert.ok(tsv.every(row => row[4] === '' && row[28] === ''));
  assert.deepEqual(tsv[0].slice(0, 8), ['', 'RM0000000000001', '0000123456789', '', '', '測試商品', '2', '1025.25']);
  assert.deepEqual(tsv[0].slice(24), ['Yahoo購物中心', '免開', '1025.25', '1600', '', '', '', '', '', '2026/12/21']);

  const exported = XLSX.read(exporters.toXlsx(template, rows), { type: 'array' });
  assert.deepEqual(exported.SheetNames, ['雅虎']);
  const sheet = exported.Sheets.雅虎;
  assert.equal(sheet['!ref'], 'A1:AH3');
  assert.deepEqual(XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' })[0], expectedHeaders);
  for (const cell of ['B2', 'C2', 'J2', 'L2', 'M2', 'N2']) assert.equal(sheet[cell].t, 's');
  assert.equal(sheet.C2.v, '0000123456789');
  assert.equal(sheet.E2?.v ?? '', '');
  assert.equal(sheet.E3?.v ?? '', '');
  assert.equal(sheet.J2.v, '012');
  assert.equal(sheet.H2.v, 1025.25);
  assert.equal(sheet.AA2.v, 1025.25);
  assert.equal(sheet.AB2.v, 1600);
  assert.equal(sheet.AC2?.v ?? '', '');
  assert.equal(sheet.AC3?.v ?? '', '');
  assert.equal(sheet.AH2.v, '2026/12/21');
  assert.equal(sheet.AA3.v, 0);
});
