(() => {
  const { parseCsv } = globalThis.PlatformOrders.csv;

  function sourceKey(value, template) {
    const name = value.trim();
    return Object.hasOwn(template.headerAliases, name) ? template.headerAliases[name] : name;
  }

  function missingHeaders(headers, template) {
    const { requiredHeaders } = template;
    const required = typeof requiredHeaders === 'function' ? requiredHeaders(headers) : requiredHeaders;
    return required.filter(header => !headers.includes(sourceKey(header, template)));
  }

  function hasReportHeader(record, template) {
    return missingHeaders(record.map(value => sourceKey(value, template)), template).length === 0;
  }

  function convertRows(records, template, { source = 'CSV', rowOffset = 0 } = {}) {
    const hasData = record => record.some(value => value.trim());
    const headerIndex = records.findIndex(hasData);
    const headers = (records[headerIndex] || []).map(value => sourceKey(value, template));
    const missing = missingHeaders(headers, template);
    if (missing.length) throw new Error(`請使用${template.reportLabel}。缺少欄位：${missing.join('、')}。`);
    const namedHeaders = headers.filter(Boolean);
    if (new Set(namedHeaders).size !== namedHeaders.length) {
      throw new Error(`${source} 有重複的欄位名稱，請確認表頭後再匯入。`);
    }

    const data = [];
    let checkingSecondHeader = true;
    for (let index = headerIndex + 1; index < records.length; index++) {
      const record = records[index];
      if (!hasData(record)) continue;
      if (record.length !== headers.length) {
        throw new Error(`${source} 第 ${index + rowOffset + 1} 列有 ${record.length} 欄，表頭有 ${headers.length} 欄。`);
      }
      if (checkingSecondHeader) {
        checkingSecondHeader = false;
        if (record.every((value, column) => sourceKey(value, template) === headers[column])) continue;
      }
      const values = Object.fromEntries(headers.map((header, column) => [header, record[column].trim()]));
      const missingValues = template.requiredValues.filter(header => !values[sourceKey(header, template)]);
      if (missingValues.length) {
        throw new Error(`${source} 第 ${index + rowOffset + 1} 列缺少 ${missingValues.join('、')}。`);
      }
      data.push(template.mapOrder(values, { source, rowNumber: index + rowOffset + 1 }));
    }

    if (!data.length) throw new Error('報表中沒有訂單明細。');
    return data;
  }

  function convertReport(text, template) {
    const records = parseCsv(text, template.csvDelimiter);
    if (template.csvHeaderScanRows) {
      const start = records.slice(0, template.csvHeaderScanRows).findIndex(record => hasReportHeader(record, template));
      if (start > 0) return convertRows(records.slice(start), template, { rowOffset: start });
    }
    return convertRows(records, template);
  }

  globalThis.PlatformOrders.orderConverter = { convertRows, hasReportHeader, sourceKey };
  globalThis.PlatformOrders.convertReport = convertReport;
})();
