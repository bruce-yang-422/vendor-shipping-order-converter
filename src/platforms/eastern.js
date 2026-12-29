(() => {
  const easternHeaders = {
    訂單號碼: 'order_sn', 訂單編號: 'order_sn', 訂單項次: 'item_no', 併單序號: 'merge_no', 送貨單號: 'shipping_sn',
    銷售編號: 'product_sale_id', 商品編號: 'product_id', 商品名稱: 'product_name_platform',
    顏色: 'color', 款式: 'style', 顏色款式: 'color_style', 廠商商品號碼: 'seller_product_sn', 廠商料號: 'seller_product_sn', 訂單類別: 'order_type',
    數量: 'quantity', 售價: 'unit_price', 成本: 'cost_to_platform', 客戶名稱: 'customer_name',
    客戶電話: 'customer_phone', 室內電話: 'customer_tel', 配送地址: 'shipping_address',
    貨運公司: 'shipping_carrier', 配送單號: 'shipping_code', 出貨指示日: 'shipping_request_date',
    要求配送日: 'shipping_expected_date', 要求配送時間: 'shipping_expected_time', 備註: 'note',
    贈品: 'gift_info', 廠商配送訊息: 'vendor_shipping_note', 預計入庫日: 'expected_stockin_date',
    預計配送日: 'expected_delivery_date', 通路別: 'channel_type', 訂單類別代號: 'order_type_code',
    公司別: 'company',
  };

  const easternColumns = [
    { key: 'carrier', label: '', display: '物流', compact: true, headerTone: 'success' },
    { key: 'order', label: '訂單編號', compact: true, headerTone: 'primary' },
    { key: 'sku', label: '出貨商品編號', lockable: true, compact: true, headerTone: 'primary' },
    { key: 'color', label: '顏色', lockable: true, headerTone: 'primary' },
    { key: 'style', label: '款式', lockable: true, headerTone: 'primary' },
    { key: 'product', label: '商品名稱', lockable: true, compact: true, size: 'product', headerTone: 'primary' },
    { key: 'quantity', label: '數量', editable: true, compact: true, size: 'narrow', headerTone: 'primary', numeric: true },
    { key: 'price', label: '單價', compact: true, size: 'narrow', numeric: true },
    { key: 'name', label: '提貨人姓名', lockable: true, compact: true, headerTone: 'success' },
    { key: 'postalCode', label: '提貨人郵遞區號', headerTone: 'success' },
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
      key: 'amount', label: '訂單金額', lockable: true, compact: true, numeric: true, numberFormat: '0',
      normalize: normalizeAmount, invalidMessage: '請填正整數，零元贈品可填 0。',
    },
    { key: 'settlement', label: '對帳金額', lockable: true, compact: true, numeric: true },
    { key: 'cost', label: '成本', numeric: true },
    { key: 'profit', label: '利潤', numeric: true },
    { key: 'extraFreight', label: '額外運費', numeric: true },
    { key: 'saleId', label: '對帳用品編號' },
    { key: 'blank', label: '' },
    { key: 'date', label: '訂單日期', editable: true, compact: true, placeholder: 'YYYY/MM/DD', headerTone: 'warning' },
  ];

  function normalizeAmount(value, { isGift }) {
    if (!value) return '';
    if (!/^\+?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.0+)?$/.test(value)) return null;
    const amount = Number(value.replaceAll(',', ''));
    return Number.isSafeInteger(amount) && (amount > 0 || isGift) ? String(amount) : null;
  }

  function formatOrderDate(value = '') {
    const date = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:$|[ T]\d{1,2}:)/.exec(value)
      || /^(\d{4})(\d{2})(\d{2})$/.exec(value);
    if (!date) return value;
    const [, year, month, day] = date;
    return `${year}/${month.padStart(2, '0')}/${day.padStart(2, '0')}`;
  }

  function bundleQuantityHints(matches, sourceQuantity) {
    if (matches.length !== 1) return [];
    const { count, unit, container, groupCount } = matches[0].groups;
    const packs = Number(sourceQuantity);
    if (!Number.isSafeInteger(packs) || packs < 1) return [];

    if (container) {
      const innerCount = Number(count);
      const pickCount = packs * Number(groupCount);
      if (!Number.isSafeInteger(pickCount) || pickCount < 1 || !Number.isSafeInteger(innerCount) || innerCount < 1) return [];
      return [
        `每${container} ${innerCount} ${unit}，每組 ${Number(groupCount)} ${container}`,
        { text: '撿貨數量', value: `${pickCount} ${container}`, tone: 'warning' },
      ];
    }

    const pieces = packs * Number(count);
    if (!Number.isSafeInteger(pieces)) return [];

    return [
      '依原訂購量核對',
      { text: '整組撿貨', value: `${packs} 組`, tone: 'warning' },
      { text: '拆開撿貨', value: `${pieces} ${unit}`, tone: 'warning' },
    ];
  }

  function mapEasternOrder(source) {
    const mobile = /^9\d{8}$/.test(source.customer_phone) ? `0${source.customer_phone}` : source.customer_phone;
    const isGift = Boolean(source.gift_info || source.order_type?.includes('贈品'));
    const amount = Number(source.quantity) === 1 ? normalizeAmount(source.unit_price, { isGift }) ?? '' : '';
    const orderDate = formatOrderDate(source.expected_stockin_date || source.shipping_request_date);
    const dateSource = source.expected_stockin_date ? '預計入庫日' : '出貨指示日';
    const productName = source.product_name_platform.replace(/-網$/, '').trimEnd();
    const bundleMatches = [...productName.matchAll(
      /[x×*]\s*(?<count>\d+)\s*(?<unit>包|入|瓶|罐|盒|袋|組)(?:\s*[/／]\s*(?<container>盒|箱|袋|包|瓶|罐|組)(?:\s*[（(]\s*(?<groupCount>\d+)\s*\k<container>\s*組\s*[）)])?)?/gi,
    )];
    const possibleBundle = bundleMatches.some(({ groups }) => Number(groups.count) > 1 || Number(groups.groupCount) > 1);
    const separateVariants = [source.color, source.style].filter(Boolean);
    const variantValues = separateVariants.length ? separateVariants : (source.color_style || '').split(/[/／]/);
    const variants = variantValues.map(value => value.trim()).filter(value => value && value !== '共同');
    const style = source.style || source.color_style?.match(/[/／](.*)/s)?.[1].trim();
    const product = style && style !== '共同' ? [productName, style].filter(Boolean).join(' ') : productName;

    return {
      isGift,
      values: {
        order: source.order_sn,
        sku: source.seller_product_sn,
        product,
        quantity: source.quantity,
        price: source.unit_price,
        name: source.customer_name,
        address: source.shipping_address,
        dayPhone: mobile,
        nightPhone: mobile,
        mobile,
        platformName: '東森購物',
        platformUrl: 'http://www.etmall.com.tw/',
        platformPhone: '0800-013058',
        note: '配送前請先電聯，謝謝！',
        packages: '1',
        payment: '東森購物',
        invoice: '免開',
        amount,
        settlement: source.cost_to_platform,
        saleId: source.product_sale_id,
        date: orderDate,
      },
      hints: {
        order: [`項次 ${source.item_no}`],
        product: [
          isGift && { text: '贈品，請核對貨號、品名和數量', tone: 'error' },
          possibleBundle && { text: '可能是組合包，請核對出貨單位', tone: 'warning' },
          variants.length && `來源規格：${variants.join('／')}`,
          source.gift_info && `贈品說明：${source.gift_info}`,
        ],
        quantity: possibleBundle ? bundleQuantityHints(bundleMatches, source.quantity) : [],
        mobile: [!mobile && source.customer_tel && `來源室內電話：${source.customer_tel}`],
        note: [
          source.note && `來源備註：${source.note}`,
          source.vendor_shipping_note && `廠商配送訊息：${source.vendor_shipping_note}`,
          source.shipping_expected_date && `要求配送日：${source.shipping_expected_date}`,
          source.shipping_expected_time && `要求配送時間：${source.shipping_expected_time}`,
        ],
        amount: [!amount && { text: '請依實際訂單核對金額', tone: 'warning' }],
        date: [orderDate && `${dateSource} ${orderDate}`],
      },
    };
  }

  const template = {
    id: 'eastern',
    name: '東森購物',
    reportLabel: '東森購物「訂單出貨報表」',
    targetName: '大平台貼單 - 東森',
    targetSheet: '東森',
    headerAliases: easternHeaders,
    requiredHeaders: [
      '訂單號碼', '訂單項次', '銷售編號', '商品名稱', '廠商商品號碼', '數量',
      '售價', '成本', '客戶名稱', '客戶電話', '配送地址',
    ],
    requiredValues: ['訂單號碼', '訂單項次'],
    textSourceFields: ['order_sn', 'item_no', 'seller_product_sn', 'product_sale_id', 'customer_phone', 'customer_tel'],
    dateSourceFields: ['expected_stockin_date', 'shipping_request_date'],
    columns: easternColumns,
    mapOrder: mapEasternOrder,
  };

  globalThis.PlatformOrders.platforms.set(template.id, template);
})();
