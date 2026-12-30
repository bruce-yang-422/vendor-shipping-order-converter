const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const XLSX = require('../assets/vendor/sheetjs-0.20.3/xlsx.full.min.js');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const context = vm.createContext({ TextDecoder, XLSX });
for (const [, file] of read('index.html').matchAll(/<script defer src="(src\/(?:core|platforms)\/[^"]+)"/g)) {
  vm.runInContext(read(file), context, { filename: file });
}

const { csv, convertReport, exporters, pchomePrices, platforms } = context.PlatformOrders;
const template = platforms.get('pchome');
const headers = [
  '訂單編號', 'NO', '廠商料號', '商品名稱', '商品規格', '下訂時數量', '取消數量', '應出貨數量',
  '單位成本', '成本小計', '收貨人', 'ZIP', '收貨地址(訂單編號)', '收貨人手機', '收貨人市話', '轉單日期', '備註',
];
const item = [
  '="00123456789012"', '="01"', '="0000123"', '範例商品(ABC123-A900ABCDE-001)', '="大 ""加量"" 包"', '3', '1', '2',
  '400', '800', '測試收貨人', '="01234"', '="範例路 1 號 (測試寄)(00123456789012)"',
  '="0900000000,0000123"', '="---"', '2026/12/29', '管理室，請代收',
];
const gift = item.map((value, index) => ({ 1: '="02"', 3: '【贈品】範例贈品', 8: '0', 9: '0' })[index] ?? value);
const toReport = records => '【個資告知】\r\n' + records.map(row => row.map(value => {
  return /["\t\r\n]/.test(value) ? '"' + value.replaceAll('"', '""') + '"' : value;
}).join('\t')).join('\r\n');

test('PChome imports the original UTF-16 tab-delimited format and keeps each order line', () => {
  const bytes = Buffer.from('\uFEFF' + toReport([headers, item, gift]), 'utf16le');
  const rows = convertReport(csv.decodeReport(bytes), template);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].sourceProductId, 'ABC123-A900ABCDE-001');
  assert.deepEqual(structuredClone(rows[0].values), {
    order: '00123456789012', sku: '0000123', product: '範例商品 - 大 "加量" 包', quantity: '2', price: '',
    name: '測試收貨人', postalCode: '01234', address: '範例路 1 號 (測試寄)(00123456789012)',
    dayPhone: '0900000000,0000123', nightPhone: '0900000000,0000123', mobile: '0900000000,0000123',
    platformName: 'PC購物中心', platformUrl: 'http://shopping.pchome.com.tw/', platformPhone: '02-2326-1460',
    note: '管理室，請代收', packages: '1', payment: 'PC購物中心', invoice: '免開', amount: '', settlement: '800', date: '2026/12/29',
  });
  assert.equal(rows[0].hints.product[0], '來源規格：大 "加量" 包');
  assert.equal(rows[0].hints.quantity[0], '取消數量：1');
  assert.equal(rows[1].values.order, rows[0].values.order);
  assert.equal(rows[1].values.price, '0');
  assert.equal(rows[1].values.amount, '0');
  assert.deepEqual(convertReport(toReport([headers, item, gift].map(row => row.slice().reverse())), template), rows);
});

test('PChome reports the original record number after the notice and validates unwrapped order IDs', () => {
  assert.throws(() => convertReport(toReport([headers, item.slice(0, -1)]), template), /CSV 第 3 列有 16 欄/);
  assert.throws(() => convertReport(toReport([headers, ['=" "', ...item.slice(1)]]), template), /CSV 第 3 列缺少訂單編號/);
});

test('PChome prefills carriers by order weight across reports, excluding gifts', () => {
  const weightedHeaders = [...headers, '商品重量總計kg'];
  const line = (source, order, itemNo, weight) => [order, itemNo, ...source.slice(2), weight];
  const readBatch = lines => convertReport(toReport([weightedHeaders, ...lines]), template);
  const first = readBatch([
    line(item, 'heavy', '01', '="4.300"'),
    line(item, 'light', '01', '="9.999"'),
    line(gift, 'light', '02', '5'),
    line(item, 'unknown', '01', '=" "'),
    line(item, 'manual', '01', '11'),
  ]);
  const second = readBatch([
    line(gift, 'heavy', '03', '4'),
    line(item, 'heavy', '02', '5.7'),
    line(item, 'light', '01', '9.999'),
  ]);
  first[4].values.carrier = '大榮';
  const rows = [...first, ...second];
  template.prepareBatch(rows);
  assert.deepEqual(rows.map(row => row.values.carrier ?? ''), [
    '宅配通', '大榮', '大榮', '', '大榮', '宅配通', '宅配通', '大榮',
  ]);
  assert.equal(rows[0].hints.carrier[0], '主商品 10 kg');
  assert.equal(rows[3].hints.carrier[0].tone, 'warning');
});

test('PChome exports 34 columns with text identifiers and numeric quantities and settlements', () => {
  const rows = convertReport(toReport([headers, item, gift]), template);
  const tsv = exporters.toTsv(template.columns, rows).split('\n').map(row => row.split('\t'));
  assert.ok(tsv.every(row => row.length === 34));
  assert.deepEqual(tsv[0].slice(1, 3), ['00123456789012', '0000123']);
  assert.deepEqual(tsv[0].slice(26, 28), ['', '800']);
  const workbook = XLSX.read(exporters.toXlsx(template, rows));
  assert.deepEqual(workbook.SheetNames, ['PChome']);
  const sheet = workbook.Sheets.PChome;
  assert.equal(sheet['!ref'], 'A1:AH3');
  assert.equal(sheet.D1.v, '');
  assert.equal(sheet.E1.v, '規格');
  for (const [cell, value] of Object.entries({
    B2: '00123456789012', C2: '0000123', J2: '01234',
    L2: '0900000000,0000123', M2: '0900000000,0000123', N2: '0900000000,0000123',
  })) {
    assert.equal(sheet[cell].t, 's');
    assert.equal(sheet[cell].v, value);
  }
  for (const [cell, value] of Object.entries({ G2: 2, AB2: 800, AA3: 0 })) {
    assert.equal(sheet[cell].t, 'n');
    assert.equal(sheet[cell].v, value);
  }
  assert.equal(sheet.AA3.w, '0.00');
});

test('PChome catalog matches the exact product, SKU and unit cost and prices the original order units', () => {
  const records = [
    ['商品狀態', '上架'],
    ['商品編號(20碼含規格碼)', '廠商料號', '售價(網路價)', '成本'],
    ['ABC123-A900ABCDE-001', '0000123', '445.50', '400.00'],
    ['ABC123-A900ABCDE-001', '0000123', '420', '378'],
    ['ABC123-A900ABCDE-002', '0000123', '460', '400'],
  ];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(records), '上架清單');
  const xls = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  const csvCatalog = new TextEncoder().encode(records.map(record => record.join(',')).join('\n'));
  const catalog = pchomePrices.readCatalog(xls, '上架.xls');
  assert.deepEqual(pchomePrices.readCatalog(csvCatalog, '上架.csv').entries, catalog.entries);
  const rows = convertReport(toReport([headers, item, gift]), template);
  const [order, giftOrder] = rows;
  order.values.quantity = '12';
  pchomePrices.applyCatalog(rows, catalog);
  assert.equal(order.values.price, '891');
  assert.equal(order.values.amount, '891.00');
  assert.equal(giftOrder.values.price, '0');
  order.amountEdited = true;
  order.values.amount = '800';
  pchomePrices.applyCatalog(rows, undefined);
  assert.equal(order.values.price, '');
  assert.equal(order.values.amount, '800');
});
