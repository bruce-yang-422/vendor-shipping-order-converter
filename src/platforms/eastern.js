(() => {
  const easternHeaders = {
    訂單號碼: 'order_sn', 訂單項次: 'item_no', 併單序號: 'merge_no', 送貨單號: 'shipping_sn',
    銷售編號: 'product_sale_id', 商品編號: 'product_id', 商品名稱: 'product_name_platform',
    顏色: 'color', 款式: 'style', 廠商商品號碼: 'seller_product_sn', 訂單類別: 'order_type',
    數量: 'quantity', 售價: 'unit_price', 成本: 'cost_to_platform', 客戶名稱: 'customer_name',
    客戶電話: 'customer_phone', 室內電話: 'customer_tel', 配送地址: 'shipping_address',
    貨運公司: 'shipping_carrier', 配送單號: 'shipping_code', 出貨指示日: 'shipping_request_date',
    要求配送日: 'shipping_expected_date', 要求配送時間: 'shipping_expected_time', 備註: 'note',
    贈品: 'gift_info', 廠商配送訊息: 'vendor_shipping_note', 預計入庫日: 'expected_stockin_date',
    預計配送日: 'expected_delivery_date', 通路別: 'channel_type', 訂單類別代號: 'order_type_code',
    公司別: 'company',
  };

  const easternColumns = [
    { key: 'carrier', label: '', display: '物流', editable: true, compact: true },
    { key: 'order', label: '訂單編號', compact: true },
    { key: 'sku', label: '出貨商品編號', editable: true, compact: true },
    { key: 'color', label: '顏色', editable: true },
    { key: 'style', label: '款式', editable: true },
    { key: 'product', label: '商品名稱', editable: true, compact: true, size: 'product' },
    { key: 'quantity', label: '數量', editable: true, compact: true, size: 'narrow' },
    { key: 'price', label: '單價', compact: true, size: 'narrow' },
    { key: 'name', label: '提貨人姓名', editable: true, compact: true },
    { key: 'postalCode', label: '提貨人郵遞區號', editable: true },
    { key: 'address', label: '提貨人地址', editable: true, compact: true, size: 'address' },
    { key: 'dayPhone', label: '提貨人日間電話', editable: true },
    { key: 'nightPhone', label: '提貨人夜間電話', editable: true },
    { key: 'mobile', label: '提貨人行動電話', editable: true, compact: true },
    { key: 'platformName', label: '出貨客戶(平台)名稱' },
    { key: 'platformUrl', label: '出貨客戶(平台)網址' },
    { key: 'platformPhone', label: '出貨客戶(平台)客服電話' },
    { key: 'note', label: '備註', editable: true, compact: true, size: 'address' },
    { key: 'collectionMethod', label: '付款方式', editable: true },
    { key: 'collectionAmount', label: '代收總金額', editable: true },
    { key: 'deliveryDate', label: '送達日', editable: true },
    { key: 'deliverySlot', label: '1:早,2:午,3:晚', editable: true },
    { key: 'packages', label: '件數', editable: true, compact: true, size: 'narrow' },
    { key: 'accountSuffix', label: '末五碼', editable: true },
    { key: 'payment', label: '付款方式' },
    { key: 'invoice', label: '發票編號' },
    { key: 'amount', label: '訂單金額', editable: true, compact: true },
    { key: 'settlement', label: '對帳金額', compact: true },
    { key: 'cost', label: '成本' },
    { key: 'profit', label: '利潤' },
    { key: 'extraFreight', label: '額外運費' },
    { key: 'saleId', label: '對帳用品編號' },
    { key: 'blank', label: '' },
    { key: 'date', label: '訂單日期', editable: true, compact: true, placeholder: 'YYYY/MM/DD' },
  ];

  const easternAmount = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  function mapEasternOrder(source) {
    const mobile = /^9\d{8}$/.test(source.customer_phone) ? `0${source.customer_phone}` : source.customer_phone;
    const price = source.unit_price.replaceAll(',', '');
    const formattedAmount = Number(source.quantity) === 1 && /^\d+(?:\.\d{1,2})?$/.test(price)
      ? easternAmount.format(Number(price))
      : '';
    const gift = source.gift_info || source.order_type?.includes('贈品');
    const bundleSize = source.product_name_platform.match(/[x×]\s*(\d+)\s*(?:包|入|瓶|罐|盒|袋|組)/i);
    const variants = [source.color, source.style].filter(value => value && value !== '共同');

    return {
      values: {
        order: source.order_sn,
        sku: source.seller_product_sn,
        product: source.product_name_platform,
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
        amount: formattedAmount,
        settlement: source.cost_to_platform,
        saleId: source.product_sale_id,
      },
      hints: {
        order: [`項次 ${source.item_no}`],
        product: [
          gift && '贈品，請核對貨號、品名和數量',
          bundleSize && Number(bundleSize[1]) > 1 && '組合包，請核對出貨數量',
          variants.length && `來源規格：${variants.join('／')}`,
          source.gift_info && `贈品說明：${source.gift_info}`,
        ],
        mobile: [!mobile && source.customer_tel && `來源室內電話：${source.customer_tel}`],
        note: [
          source.note && `來源備註：${source.note}`,
          source.vendor_shipping_note && `廠商配送訊息：${source.vendor_shipping_note}`,
          source.shipping_expected_date && `要求配送日：${source.shipping_expected_date}`,
          source.shipping_expected_time && `要求配送時間：${source.shipping_expected_time}`,
        ],
        amount: [!formattedAmount && '請依實際訂單核對金額'],
        date: [source.shipping_request_date && `出貨指示日 ${source.shipping_request_date}`],
      },
    };
  }

  const template = {
    id: 'eastern',
    name: '東森購物',
    reportLabel: '東森購物「訂單出貨報表」CSV',
    targetName: '大平台貼單 - 東森',
    targetSheet: '東森',
    headerAliases: easternHeaders,
    requiredHeaders: [
      '訂單號碼', '訂單項次', '銷售編號', '商品名稱', '廠商商品號碼', '數量',
      '售價', '成本', '客戶名稱', '客戶電話', '配送地址',
    ],
    requiredValues: ['訂單號碼', '訂單項次'],
    columns: easternColumns,
    mapOrder: mapEasternOrder,
  };

  globalThis.PlatformOrders.platforms.set(template.id, template);
})();
