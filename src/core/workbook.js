(() => {
  const { convertRows, hasReportHeader, sourceKey } = globalThis.PlatformOrders.orderConverter;
  const headerScanRows = 30;
  const rowOptions = { header: 1, raw: false, defval: '', blankrows: true };

  function convertWorkbook(buffer, template) {
    const { XLSX } = globalThis;
    if (!XLSX) throw new Error('Excel 讀取元件未載入，請確認工具資料夾完整後重新開啟。');

    let workbook;
    try {
      workbook = XLSX.read(buffer, { type: 'array', raw: true, cellFormula: false, cellHTML: false, dateNF: 'yyyy-mm-dd' });
    } catch {
      throw new Error('無法讀取 XLS 報表。請重新下載未加密的訂單出貨報表。');
    }

    for (const name of workbook.SheetNames) {
      const sheet = workbook.Sheets[name];
      if (!sheet?.['!ref']) continue;
      const range = XLSX.utils.decode_range(sheet['!ref']);
      const scanRange = { s: range.s, e: { r: Math.min(range.e.r, range.s.r + headerScanRows - 1), c: range.e.c } };
      const preview = XLSX.utils.sheet_to_json(sheet, { ...rowOptions, range: scanRange });
      const header = preview.findIndex(row => hasReportHeader(row, template));
      if (header < 0) continue;

      const start = { r: range.s.r + header, c: range.s.c };
      const end = { r: range.e.r, c: range.s.c + preview[header].findLastIndex(value => value.trim()) };
      const rows = XLSX.utils.sheet_to_json(sheet, { ...rowOptions, range: { s: start, e: end } });
      const identifiers = new Set(template.textSourceFields || []);
      const identifierColumns = rows[0].flatMap((value, column) => identifiers.has(sourceKey(value, template)) ? [column] : []);
      for (let row = 1; row < rows.length; row++) {
        for (const column of identifierColumns) {
          // Keep Excel's leading-zero format, but expand scientific notation from the stored integer.
          if (!/^[+-]?\d+(?:\.\d+)?e[+-]?\d+$/i.test(rows[row][column])) continue;
          const address = XLSX.utils.encode_cell({ r: start.r + row, c: start.c + column });
          const cell = sheet[address];
          if (cell?.t === 'n' && Number.isSafeInteger(cell.v)) rows[row][column] = String(cell.v);
        }
      }

      return convertRows(rows, template, { source: `工作表「${name}」`, rowOffset: start.r });
    }

    throw new Error(`XLS 找不到${template.reportLabel}所需的表頭，請確認報表類型。`);
  }

  globalThis.PlatformOrders.convertWorkbook = convertWorkbook;
})();
