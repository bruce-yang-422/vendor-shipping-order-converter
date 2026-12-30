(() => {
  const { convertWorkbook } = globalThis.PlatformOrders;

  function normalizeMoney(value) {
    if (!value) return '';
    if (!/^\+?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(value)) return null;
    const normalized = value.replaceAll(',', '').replace(/^\+/, '');
    return Number(normalized) <= Number.MAX_SAFE_INTEGER ? normalized : null;
  }

  const catalogTemplate = {
    reportLabel: 'Yahoo「上架清單」',
    headerAliases: { 廠商料號: 'sku', 供應商料號: 'sku', 商品序號: 'productId', 配件售價: 'price' },
    requiredHeaders: ['廠商料號', '配件售價'],
    requiredValues: [],
    textSourceFields: ['sku', 'productId'],
    numberSourceFields: ['price'],
    mapOrder: ({ sku, productId, price }) => ({ sku, productId, price: canonicalAmount(price) }),
  };

  const productKey = (productId, sku) => JSON.stringify([productId, sku]);

  function canonicalAmount(value) {
    const amount = normalizeMoney(value);
    if (!amount) return '';
    const [integer, fraction = ''] = amount.split('.');
    const whole = integer.replace(/^0+(?=\d)/, '');
    const decimal = fraction.replace(/0+$/, '');
    return decimal ? `${whole}.${decimal}` : whole;
  }

  function addPrice(index, key, price) {
    if (!index.has(key)) index.set(key, new Set());
    if (price) index.get(key).add(price);
  }

  function summarizePrices(index) {
    const entries = new Map();
    let conflicts = 0;
    const byAmount = (left, right) => Number(left) - Number(right);
    for (const [key, prices] of index) {
      if (prices.size > 1) conflicts++;
      entries.set(key, { prices: [...prices].sort(byAmount) });
    }
    return { entries, conflicts };
  }

  function readCatalog(buffer, filename) {
    const bySku = new Map();
    const byProduct = new Map();
    const records = convertWorkbook(buffer, catalogTemplate, 'XLSX');
    let skipped = 0;
    for (const { sku, productId, price } of records) {
      if (!sku || !price) skipped++;
      if (!sku) continue;
      addPrice(bySku, sku, price);
      if (productId) addPrice(byProduct, productKey(productId, sku), price);
    }
    if (skipped === records.length) throw new Error('上架清單沒有料號與有效的配件售價。');
    const { entries: productEntries, conflicts: productConflicts } = summarizePrices(byProduct);
    return { filename, ...summarizePrices(bySku), productEntries, productConflicts, skipped };
  }

  function describeAmounts(values) {
    const amounts = values.slice(0, 5).join('、');
    return values.length > 5 ? `${amounts}等 ${values.length} 種` : amounts;
  }

  function applyCatalog(rows, catalog) {
    for (const row of rows) {
      if (row.isZeroPriceGift) continue;
      const { sourceProductId, values: { sku } } = row;
      const useProduct = Boolean(sourceProductId && catalog?.productEntries?.size);
      const amounts = useProduct ? catalog.productEntries.get(productKey(sourceProductId, sku)) : catalog?.entries.get(sku);
      // Older IndexedDB entries contain only the list of prices.
      const prices = Array.isArray(amounts) ? amounts : amounts?.prices ?? [];
      if (prices.length === 1) {
        if (!row.priceEdited) row.values.price = prices[0];
        row.hints.price = [`上架清單配件售價 ${prices[0]}`];
        continue;
      }

      if (!row.priceEdited) row.values.price = '';
      let message = '可匯入上架清單比對單價';
      if (amounts) message = '上架清單缺少配件售價';
      else if (useProduct) message = '上架清單找不到商品序號與料號皆相符的資料';
      else if (catalog) message = '上架清單找不到此料號';
      if (prices.length > 1) {
        const key = useProduct ? '同商品序號與料號' : '同料號';
        message = `${key}有不同售價（${describeAmounts(prices)}），請核對`;
      }
      row.hints.price = [{ text: message, tone: 'warning' }];
    }
  }

  async function useCatalog(mode, operation) {
    const database = await new Promise((resolve, reject) => {
      const request = globalThis.indexedDB.open('platformOrdersYahoo', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('catalog');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise((resolve, reject) => {
        const transaction = database.transaction('catalog', mode);
        const request = operation(transaction.objectStore('catalog'));
        transaction.oncomplete = () => resolve(request.result);
        transaction.onabort = () => reject(transaction.error);
      });
    } finally {
      database.close();
    }
  }

  const load = () => useCatalog('readonly', store => store.get('active'));
  const save = catalog => useCatalog('readwrite', store => store.put(catalog, 'active'));
  const clear = () => useCatalog('readwrite', store => store.delete('active'));

  globalThis.PlatformOrders.yahooPrices = { normalizeMoney, readCatalog, applyCatalog, load, save, clear };
})();
