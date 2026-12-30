(() => {
  const { catalogStorage, convertReport, convertWorkbook, csv, fieldValues } = globalThis.PlatformOrders;
  const { normalizeMoney } = fieldValues;
  const catalogTemplate = {
    reportLabel: 'PChome「上架清單」',
    headerAliases: { '商品編號(20碼含規格碼)': 'productId', 廠商料號: 'sku', '售價(網路價)': 'price', 成本: 'cost' },
    requiredHeaders: ['商品編號(20碼含規格碼)', '廠商料號', '售價(網路價)', '成本'],
    requiredValues: [],
    textSourceFields: ['productId', 'sku'],
    numberSourceFields: ['price', 'cost'],
    csvHeaderScanRows: 30,
    mapOrder: record => record,
  };

  function moneyKey(value) {
    const amount = normalizeMoney(value);
    if (!amount) return '';
    const [whole, fraction = ''] = amount.split('.');
    const integer = whole.replace(/^0+(?=\d)/, '');
    const decimals = fraction.replace(/0+$/, '');
    return decimals ? integer + '.' + decimals : integer;
  }

  const keyFor = (productId, sku, cost) => JSON.stringify([productId.toUpperCase(), sku, cost]);

  function readCatalog(buffer, filename) {
    const format = filename.split('.').at(-1).toUpperCase();
    const records = format === 'CSV' ? convertReport(csv.decodeReport(buffer), catalogTemplate)
      : convertWorkbook(buffer, catalogTemplate, format);
    const entries = new Map();
    const skus = new Set();
    let skipped = 0;
    for (const record of records) {
      const { productId, sku } = record;
      const cost = moneyKey(record.cost);
      const price = moneyKey(record.price);
      if (!productId || !sku || !cost || !price) {
        skipped++;
        continue;
      }
      const key = keyFor(productId, sku, cost);
      if (!entries.has(key)) entries.set(key, new Set());
      entries.get(key).add(price);
      skus.add(sku);
    }
    if (!entries.size) throw new Error('上架清單沒有可比對的商品編號、料號、成本和售價。');
    const conflicts = [...entries.values()].filter(prices => prices.size > 1).length;
    return { filename, entries, skuCount: skus.size, conflicts, skipped };
  }

  function applyCatalog(rows, catalog) {
    for (const row of rows) {
      if (row.isZeroPriceGift) continue;
      const { sourceProductId, sourceSku, sourceUnitCost, sourceQuantity } = row;
      const prices = catalog?.entries.get(keyFor(sourceProductId, sourceSku, moneyKey(sourceUnitCost)));
      const price = prices?.size === 1 ? [...prices][0] : '';
      const quantity = /^\d+$/.test(sourceQuantity) ? Number(sourceQuantity) : 0;
      const total = Number(price) * quantity;
      const valid = price && quantity > 0 && Number.isSafeInteger(quantity) && total <= Number.MAX_SAFE_INTEGER / 100;
      const amount = valid ? total.toFixed(2) : '';

      if (!row.priceEdited) row.values.price = moneyKey(amount);
      if (!row.amountEdited) row.values.amount = amount;
      if (valid) {
        row.hints.price = [`網路價 ${price} × 原應出貨數量 ${quantity}`];
        continue;
      }
      let message = '可匯入 PChome 上架清單比對售價';
      if (catalog) message = '上架清單找不到相符的商品編號、料號和單位成本';
      if (prices?.size > 1) message = '上架清單有多個相符售價，請核對';
      if (price) message = '應出貨數量或金額有誤，請核對';
      row.hints.price = [{ text: message, tone: 'warning' }];
    }
  }

  globalThis.PlatformOrders.pchomePrices = { readCatalog, applyCatalog, ...catalogStorage('platformOrdersPchome') };
})();
