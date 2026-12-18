(() => {
  const { parseCsv } = globalThis.PlatformOrders.csv;

  function convertReport(text, template) {
    const records = parseCsv(text);
    const hasData = record => record.some(value => value.trim());
    const headerIndex = records.findIndex(hasData);
    const sourceKey = value => {
      const name = value.trim();
      return Object.hasOwn(template.headerAliases, name) ? template.headerAliases[name] : name;
    };
    const headers = (records[headerIndex] || []).map(sourceKey);
    const missing = template.requiredHeaders.filter(header => !headers.includes(sourceKey(header)));
    if (missing.length) throw new Error(`請使用${template.reportLabel}。缺少欄位：${missing.join('、')}。`);
    const namedHeaders = headers.filter(Boolean);
    if (new Set(namedHeaders).size !== namedHeaders.length) {
      throw new Error('CSV 有重複的欄位名稱，請確認表頭後再匯入。');
    }

    const data = [];
    let checkingSecondHeader = true;
    for (let index = headerIndex + 1; index < records.length; index++) {
      const record = records[index];
      if (!hasData(record)) continue;
      if (record.length !== headers.length) {
        throw new Error(`CSV 第 ${index + 1} 筆記錄有 ${record.length} 欄，表頭有 ${headers.length} 欄。`);
      }
      if (checkingSecondHeader) {
        checkingSecondHeader = false;
        if (record.every((value, column) => sourceKey(value) === headers[column])) continue;
      }
      const source = Object.fromEntries(headers.map((header, column) => [header, record[column].trim()]));
      const missingValues = template.requiredValues.filter(header => !source[sourceKey(header)]);
      if (missingValues.length) {
        throw new Error(`CSV 第 ${index + 1} 筆記錄缺少 ${missingValues.join('、')}。`);
      }
      data.push(template.mapOrder(source));
    }

    if (!data.length) throw new Error('報表中沒有訂單明細。');
    return data;
  }

  globalThis.PlatformOrders.convertReport = convertReport;
})();
