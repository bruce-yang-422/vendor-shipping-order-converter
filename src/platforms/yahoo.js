(() => {
  const { normalizeMoney } = globalThis.PlatformOrders.yahooPrices;
  const headerAliases = {
    超商類型: 'store_type',
    活動序號: 'promotion_id',
    訂單編號: 'order_sn',
    供應商料號: 'seller_product_sn',
    最晚出貨日: 'shipping_deadline',
    商品屬性: 'product_variant',
    商品名稱: 'product_name_platform',
    數量: 'quantity',
    成本小計: 'cost_to_platform',
    金額小計: 'amount_subtotal',
    收件人姓名: 'customer_name',
    收件人郵遞區號: 'postal_code',
    收件人地址: 'shipping_address',
    取貨門市: 'pickup_store',
    收件人電話: 'day_phone',
    '收件人電話(日)': 'day_phone',
    '收件人電話(夜)': 'night_phone',
    收件人行動電話: 'customer_phone',
    轉單日: 'transfer_date',
    應出貨日: 'shipping_due_date',
    商品編號: 'product_id',
    購物車備註: 'note',
    合併序號: 'merge_no',
    代收總金額: 'collection_amount',
    送達日: 'delivery_date',
    '1:早,2:午,3:晚': 'delivery_slot',
    件數: 'package_count',
  };
  const deliveryFields = ['collection_amount', 'delivery_date', 'delivery_slot', 'package_count'];

  const columns = [
    { key: 'carrier', label: '', display: '物流', compact: true, size: 'yahoo-carrier', headerTone: 'success' },
    { key: 'order', label: '訂單編號', compact: true, headerTone: 'primary' },
    { key: 'sku', label: '出貨商品編號', lockable: true, compact: true, headerTone: 'primary' },
    { key: 'platformCode', label: '平台代碼' },
    { key: 'productId', label: '平台商品編號', headerTone: 'primary' },
    {
      key: 'product', label: '商品名稱', lockable: true, compact: true, size: 'product', headerTone: 'primary',
      editableWhen: row => row.hasZeroSourceCost && /【贈】|【好禮贈】/.test(row.values.product),
    },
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
      key: 'amount', label: '訂單金額', copyFrom: 'price', compact: true, numeric: true,
      normalize: normalizeMoney, invalidMessage: '請填有效金額。',
    },
    { key: 'settlement', label: '對帳金額', lockable: true, compact: true, numeric: true },
    { key: 'cost', label: '成本', numeric: true },
    { key: 'profit', label: '利潤', numeric: true },
    { key: 'extraFreight', label: '額外運費', numeric: true },
    { key: 'commissionRate', label: '抽%' },
    { key: 'blank', label: '' },
    { key: 'date', label: '訂單日期', editable: true, compact: true, placeholder: 'YYYY/MM/DD', headerTone: 'warning' },
  ];

  function formatDate(value = '') {
    const parts = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T]\d{1,2}:\d{2}(?::\d{2})?)?$/.exec(value)
      || /^(\d{4})(\d{2})(\d{2})$/.exec(value);
    if (!parts) return '';
    const [, year, month, day] = parts;
    const isoDate = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
    const date = new Date(`${isoDate}T00:00:00Z`);
    return !Number.isNaN(date.valueOf()) && date.toISOString().startsWith(`${isoDate}T`)
      ? isoDate.replaceAll('-', '/') : '';
  }

  function readOrderFields(fields, location) {
    const {
      transfer_date, shipping_due_date, shipping_deadline, product_name_platform, cost_to_platform,
      product_id, note, merge_no, delivery_date, delivery_slot,
    } = fields;
    const repeatedProduct = Boolean(product_name_platform) && delivery_slot === product_name_platform;
    if (!repeatedProduct && (!transfer_date || formatDate(transfer_date))) return fields;

    // In the alternate layout, the tail repeats the cost and title and contains the order status.
    const repeatedCost = normalizeMoney(transfer_date);
    const cost = normalizeMoney(cost_to_platform);
    if (repeatedProduct && merge_no === '未結案' && repeatedCost && cost && Number(repeatedCost) === Number(cost)
      && formatDate(shipping_deadline) && formatDate(shipping_due_date) && /^\d{8}$/.test(delivery_date)) {
      return {
        ...fields,
        transfer_date: shipping_due_date,
        shipping_due_date: '',
        product_variant: product_id,
        product_id: delivery_date,
        promotion_id: note,
        note: '',
        merge_no: '',
        delivery_date: '',
        delivery_slot: '',
        alternateLayout: true,
      };
    }

    throw new Error(`${location.source} 第 ${location.rowNumber} 列的轉單日或欄位排列有誤，請核對雅虎原訂單。`);
  }

  function mapOrder(fields, location) {
    const source = readOrderFields(fields, location);
    const isStorePickup = Object.hasOwn(fields, 'store_type');
    const isThirdParty = !isStorePickup && !deliveryFields.some(field => Object.hasOwn(fields, field));
    const carrier = isThirdParty ? '第三方物流' : source.store_type ?? '';
    const isGift = /^(?:【[^】]*贈[^】]*】|贈品)/.test(source.product_name_platform);
    const subtotal = normalizeMoney(source.cost_to_platform);
    const isZeroSubtotal = Boolean(subtotal) && Number(subtotal) === 0;
    const quantity = Number(normalizeMoney(source.quantity));
    const giftAmount = isGift && isZeroSubtotal ? '0' : '';
    const collectionAmount = normalizeMoney(source.collection_amount);
    const deliveryDate = formatDate(source.delivery_date);
    const deliverySlot = /^[123]$/.test(source.delivery_slot) ? source.delivery_slot : '';
    const packageCount = Number(source.package_count);
    const validPackages = /^\d+$/.test(source.package_count) && Number.isSafeInteger(packageCount) && packageCount > 0;
    const packages = validPackages ? String(packageCount) : source.package_count ? '' : '1';
    const date = formatDate(source.transfer_date);

    return {
      groupKey: source.merge_no,
      sourceProductId: source.product_id,
      isStorePickup,
      isZeroPriceGift: Boolean(giftAmount),
      hasZeroSourceCost: isZeroSubtotal && Number.isSafeInteger(quantity) && quantity > 0,
      values: {
        carrier,
        order: source.order_sn,
        sku: source.seller_product_sn,
        product: source.product_name_platform,
        quantity: source.quantity,
        price: giftAmount,
        name: source.customer_name,
        postalCode: source.postal_code,
        address: isStorePickup ? source.pickup_store : source.shipping_address,
        dayPhone: source.day_phone,
        nightPhone: source.night_phone,
        mobile: source.customer_phone,
        platformName: 'Yahoo購物中心',
        platformUrl: 'https://tw.buy.yahoo.com/',
        platformPhone: '(02)7723-8587',
        note: '配送前請先電聯，謝謝！',
        collectionAmount: Number(collectionAmount) > 0 ? collectionAmount : '',
        deliveryDate,
        deliverySlot,
        packages,
        payment: 'Yahoo購物中心',
        invoice: '免開',
        settlement: subtotal ?? '',
        date,
      },
      hints: {
        order: [source.merge_no && `合併序號：${source.merge_no}`],
        product: [
          isGift && { text: '贈品，請核對貨號、品名和數量', tone: 'warning' },
          source.product_variant && `來源規格：${source.product_variant}`,
          source.promotion_id && `活動序號：${source.promotion_id}`,
        ],
        note: [
          source.note && `購物車備註：${source.note}`,
          collectionAmount === null && { text: '代收總金額有誤，請核對來源', tone: 'warning' },
          source.delivery_date && !deliveryDate && { text: '送達日有誤，請核對來源', tone: 'warning' },
          source.delivery_slot && !deliverySlot && { text: '配送時段有誤，請核對來源', tone: 'warning' },
        ],
        packages: [!packages && { text: '件數有誤，請核對實際件數', tone: 'warning' }],
        settlement: [
          subtotal === null && { text: '成本小計有誤，請核對來源', tone: 'warning' },
          isStorePickup && source.amount_subtotal && `來源金額小計：${source.amount_subtotal}`,
        ],
        date: [
          source.alternateLayout && { text: '欄位排列不同，請核對來源轉單日與商品編號', tone: 'warning' },
          date && `轉單日 ${date}`,
          source.shipping_deadline && `最晚出貨日 ${source.shipping_deadline}`,
          source.shipping_due_date && `應出貨日 ${source.shipping_due_date}`,
        ],
      },
    };
  }

  function groupPreviewKeys(rows, keys) {
    const carrierKeys = rows.map(({ values }, index) => JSON.stringify([values.carrier, keys[index]]));
    const series = new Map();
    const linked = new Map();
    function root(key) {
      while (linked.has(key)) {
        const parent = linked.get(key);
        if (linked.has(parent)) linked.set(key, linked.get(parent));
        key = parent;
      }
      return key;
    }

    for (const [index, { values, isStorePickup }] of rows.entries()) {
      if (isStorePickup) continue;
      const { carrier, order, name, address } = values;
      const serial = /^(RM\d{6})(\d{7})$/.exec(order);
      const recipient = [name?.trim(), address?.trim()];
      if (!serial || !recipient.every(Boolean)) continue;
      const seriesKey = JSON.stringify([carrier, serial[1], ...recipient]);
      if (!series.has(seriesKey)) series.set(seriesKey, new Map());
      const orders = series.get(seriesKey);
      const number = Number(serial[2]);
      const key = carrierKeys[index];
      for (const adjacent of [number - 1, number, number + 1]) {
        if (!orders.has(adjacent)) continue;
        const current = root(key);
        const neighbor = root(orders.get(adjacent));
        if (current !== neighbor) linked.set(current, neighbor);
      }
      orders.set(number, key);
    }
    return carrierKeys.map(root);
  }

  const template = {
    id: 'yahoo',
    name: 'Yahoo購物中心',
    reportLabel: 'Yahoo購物中心「雅虎原訂單」、「三方出貨」或「超商取貨」報表',
    reportExtensions: ['xls', 'xlsx', 'csv'],
    multipleReports: true,
    targetName: '大平台貼單 - 雅虎',
    targetSheet: '雅虎',
    headerAliases,
    requiredHeaders: headers => [
      '訂單編號', '供應商料號', '商品名稱', '數量', '收件人姓名', '轉單日',
      ...(headers.includes('store_type') ? ['金額小計', '取貨門市'] : ['成本小計', '收件人地址']),
    ],
    requiredValues: ['訂單編號'],
    textSourceFields: ['order_sn', 'seller_product_sn', 'product_id', 'postal_code', 'day_phone', 'night_phone', 'customer_phone'],
    dateSourceFields: ['shipping_deadline', 'transfer_date', 'shipping_due_date', 'delivery_date'],
    columns,
    mapOrder,
    groupPreviewKeys,
  };

  globalThis.PlatformOrders.platforms.set(template.id, template);
})();
