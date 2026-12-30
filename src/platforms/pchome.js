(() => {
  const { formatDate, normalizeMoney } = globalThis.PlatformOrders.fieldValues;
  const platformName = 'PC購物中心';
  const productCodeSuffix = /\s*\(([A-Z0-9]{6}-[A-Z0-9]{9}-\d{3})\)$/i;
  const carrierThresholdGrams = 10000;
  const headerAliases = {
    訂單編號: 'order_sn',
    NO: 'item_no',
    出貨單號: 'shipping_sn',
    商品重量總計kg: 'shipping_weight',
    轉單日期: 'transfer_date',
    收貨人: 'customer_name',
    ZIP: 'postal_code',
    '收貨地址(訂單編號)': 'shipping_address',
    收貨人手機: 'mobile',
    商品名稱: 'product_name',
    應出貨數量: 'shipping_quantity',
    取消數量: 'cancelled_quantity',
    單位成本: 'unit_cost',
    成本小計: 'cost_subtotal',
    商品規格: 'variant',
    廠商料號: 'sku',
    備註: 'note',
  };

  const columns = [
    { key: 'carrier', label: '', display: '物流', editable: true, compact: true, size: 'pchome-carrier', headerTone: 'success' },
    { key: 'order', label: '訂單編號', compact: true, headerTone: 'primary' },
    { key: 'sku', label: '出貨商品編號', lockable: true, compact: true, headerTone: 'primary' },
    { key: 'location', label: '', display: '庫位', editable: true, compact: true, headerTone: 'primary' },
    { key: 'spec', label: '規格', editable: true, headerTone: 'primary' },
    { key: 'product', label: '商品名稱', lockable: true, compact: true, size: 'product', headerTone: 'primary' },
    { key: 'quantity', label: '數量', editable: true, compact: true, size: 'narrow', headerTone: 'primary', numeric: true },
    {
      key: 'price', label: '單價', lockable: true, compact: true, size: 'narrow', numeric: true,
      normalize: normalizeMoney, invalidMessage: '請填有效金額。',
    },
    { key: 'name', label: '提貨人姓名', lockable: true, compact: true, headerTone: 'success' },
    { key: 'postalCode', label: '提貨人郵遞區號', lockable: true, headerTone: 'success' },
    { key: 'address', label: '提貨人地址', lockable: true, compact: true, size: 'address', headerTone: 'success' },
    { key: 'dayPhone', label: '提貨人日間電話', lockable: true, headerTone: 'success' },
    { key: 'nightPhone', label: '提貨人夜間電話', lockable: true, headerTone: 'success' },
    { key: 'mobile', label: '提貨人行動電話', lockable: true, compact: true, headerTone: 'success' },
    { key: 'platformName', label: '出貨客戶(平台)名稱' },
    { key: 'platformUrl', label: '出貨客戶(平台)網址' },
    { key: 'platformPhone', label: '出貨客戶(平台)客服電話' },
    { key: 'note', label: '備註', editable: true, compact: true, size: 'address' },
    { key: 'collectionMethod', label: '付款方式' },
    { key: 'collectionAmount', label: '代收總金額', numeric: true },
    { key: 'deliveryDate', label: '送達日', headerTone: 'success' },
    { key: 'deliverySlot', label: '1:早,2:午,3:晚', headerTone: 'success' },
    { key: 'packages', label: '件數', editable: true, compact: true, size: 'narrow', headerTone: 'success', numeric: true },
    { key: 'accountSuffix', label: '末五碼' },
    { key: 'payment', label: '付款方式' },
    { key: 'invoice', label: '發票編號' },
    {
      key: 'amount', label: '訂單金額', lockable: true, compact: true, numeric: true, numberFormat: '#,##0.00',
      normalize: normalizeMoney, invalidMessage: '請填有效金額。',
    },
    {
      key: 'settlement', label: '對帳金額', lockable: true, compact: true, numeric: true,
      normalize: normalizeMoney, invalidMessage: '請填有效金額。',
    },
    { key: 'cost', label: '成本', numeric: true },
    { key: 'profit', label: '利潤', numeric: true },
    { key: 'extraFreight', label: '額外運費', numeric: true },
    { key: 'commissionRate', label: '抽%' },
    { key: 'blank', label: '' },
    { key: 'date', label: '訂單日期', editable: true, compact: true, placeholder: 'YYYY/MM/DD', headerTone: 'warning' },
  ];

  function unwrapText(value) {
    // PChome represents text cells as Excel string literals to preserve leading zeros.
    const literal = /^="((?:[^"]|"")*)"$/.exec(value);
    return literal ? literal[1].replaceAll('""', '"').trim() : value;
  }

  function shippingWeightGrams(value) {
    const amount = normalizeMoney(value.startsWith('.') ? '0' + value : value);
    if (!amount) return null;
    const [whole, fraction = ''] = amount.split('.');
    if (/[1-9]/.test(fraction.slice(3))) return null;
    const grams = Number(whole) * 1000 + Number(fraction.slice(0, 3).padEnd(3, '0'));
    return Number.isSafeInteger(grams) && grams > 0 ? grams : null;
  }

  function mapOrder(fields, { source: report, rowNumber }) {
    const source = Object.fromEntries(Object.values(headerAliases).map(key => [key, unwrapText(fields[key] ?? '')]));
    if (!source.order_sn) throw new Error(`${report} 第 ${rowNumber} 列缺少訂單編號。`);

    const subtotal = normalizeMoney(source.cost_subtotal);
    const isGift = /^(?:【[^】]*贈[^】]*】|贈品)/.test(source.product_name);
    const giftAmount = isGift && subtotal !== null && subtotal !== '' && Number(subtotal) === 0 ? '0' : '';
    const date = formatDate(source.transfer_date);
    const productCode = source.product_name.match(productCodeSuffix)?.[1] ?? '';
    const listingName = source.product_name.replace(productCodeSuffix, '');
    const product = source.variant && !listingName.includes(source.variant)
      ? listingName + ' - ' + source.variant : listingName;
    const mobile = source.mobile === '---' ? '' : source.mobile;
    const bundle = /[x×*]\s*(\d{2,}|[2-9])\s*(包|片|入|盒|罐|瓶|組)/i.exec(listingName);

    return {
      sourceProductId: productCode,
      sourceSku: source.sku,
      sourceUnitCost: source.unit_cost,
      sourceQuantity: source.shipping_quantity,
      sourceItemNo: source.item_no,
      shippingWeightGrams: shippingWeightGrams(source.shipping_weight),
      isGift,
      isZeroPriceGift: giftAmount === '0',
      values: {
        order: source.order_sn,
        sku: source.sku,
        product,
        quantity: source.shipping_quantity,
        price: giftAmount,
        name: source.customer_name,
        postalCode: source.postal_code,
        address: source.shipping_address,
        dayPhone: mobile,
        nightPhone: mobile,
        mobile,
        platformName,
        platformUrl: 'http://shopping.pchome.com.tw/',
        platformPhone: '02-2326-1460',
        note: source.note || '配送前請先電聯，謝謝！',
        packages: '1',
        payment: platformName,
        invoice: '免開',
        amount: giftAmount,
        settlement: subtotal ?? '',
        date,
      },
      hints: {
        order: [
          source.item_no && `明細項次：${source.item_no}`,
          source.shipping_sn && `出貨單號：${source.shipping_sn}`,
        ],
        product: [
          source.variant && `來源規格：${source.variant}`,
          isGift && { text: '贈品，請核對貨號、品名和數量', tone: 'warning' },
        ],
        quantity: [
          Number(source.cancelled_quantity) > 0 && `取消數量：${source.cancelled_quantity}`,
          bundle && { text: `來源品名標示 ${bundle[1]}${bundle[2]}，請核對撿貨單位`, tone: 'warning' },
          !/^\d+$/.test(source.shipping_quantity) || Number(source.shipping_quantity) <= 0
            ? { text: '請核對應出貨數量', tone: 'warning' } : null,
        ],
        settlement: [
          source.unit_cost && `來源單位成本：${source.unit_cost}`,
          subtotal === null && { text: '成本小計有誤，請核對來源', tone: 'warning' },
        ],
        date: [
          source.transfer_date && !date && { text: '轉單日期有誤，請核對來源', tone: 'warning' },
        ],
      },
    };
  }

  function prefillCarriers(rows) {
    const weightsByOrder = new Map();
    for (const row of rows) {
      if (row.isGift) continue;
      const { values: { order }, sourceItemNo, shippingWeightGrams: weight } = row;
      if (!weightsByOrder.has(order)) weightsByOrder.set(order, new Map());
      const lines = weightsByOrder.get(order);
      const key = sourceItemNo || row;
      const conflicting = lines.has(key) && lines.get(key) !== weight;
      lines.set(key, conflicting ? null : weight);
    }

    const totalByOrder = new Map();
    for (const [order, lines] of weightsByOrder) {
      const weights = [...lines.values()];
      if (weights.includes(null)) continue;
      const total = weights.reduce((sum, weight) => sum + weight, 0);
      if (Number.isSafeInteger(total)) totalByOrder.set(order, total);
    }

    for (const { values, hints } of rows) {
      if (values.carrier) continue;
      const total = totalByOrder.get(values.order);
      if (total === undefined) {
        hints.carrier = [{ text: '請核對主商品重量與物流', tone: 'warning' }];
        continue;
      }
      values.carrier = total >= carrierThresholdGrams ? '宅配通' : '大榮';
      hints.carrier = [`主商品 ${total / 1000} kg`];
    }
  }

  const template = {
    id: 'pchome',
    name: 'PChome 24h購物',
    reportLabel: 'PChome 24h購物「出貨單」報表',
    reportExtensions: ['csv'],
    csvDelimiter: '\t',
    csvHeaderScanRows: 30,
    multipleReports: true,
    targetName: '大平台貼單 - PChome',
    targetSheet: 'PChome',
    headerAliases,
    requiredHeaders: [
      '訂單編號', '廠商料號', '商品名稱', '應出貨數量', '成本小計',
      '收貨人', '收貨地址(訂單編號)', '收貨人手機', '轉單日期',
    ],
    requiredValues: ['訂單編號', '應出貨數量'],
    columns,
    mapOrder,
    prepareBatch: prefillCarriers,
  };

  globalThis.PlatformOrders.platforms.set(template.id, template);
})();
