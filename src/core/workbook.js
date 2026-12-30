(() => {
  const { convertRows, hasReportHeader, sourceKey } = globalThis.PlatformOrders.orderConverter;
  const { decodeReport } = globalThis.PlatformOrders.csv;
  const headerScanRows = 30;
  const rowOptions = { header: 1, raw: false, defval: '', blankrows: true };

  function convertWorkbook(buffer, template, format = 'XLS') {
    const { XLSX } = globalThis;
    if (!XLSX) throw new Error('Excel 讀取元件未載入，請確認工具資料夾完整後重新開啟。');

    let workbook;
    try {
      const options = { raw: true, cellFormula: false, cellHTML: false, cellNF: true, dateNF: 'yyyy-mm-dd' };
      if (format === 'XLS' && /^[^<]*<meta\b/i.test(new TextDecoder().decode(buffer.slice(0, 512)))) {
        // Yahoo's HTML export can have text before the metadata tag.
        const report = decodeReport(buffer);
        const html = `<html><body>${report.slice(report.search(/<meta\b/i))}</body></html>`;
        workbook = XLSX.read(html, { ...options, type: 'string' });
      } else {
        workbook = XLSX.read(buffer, { ...options, type: 'array' });
      }
    } catch {
      throw new Error(`無法讀取 ${format} 報表。請確認檔案格式與是否加密。`);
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
      const dates = new Set(template.dateSourceFields || []);
      const numbers = new Set(template.numberSourceFields || []);
      const dateOptions = { date1904: Boolean(workbook.Workbook?.WBProps?.date1904) };
      const formattedColumns = rows[0].flatMap((value, column) => {
        const key = sourceKey(value, template);
        if (dates.has(key)) return [{ column, type: 'date' }];
        if (numbers.has(key)) return [{ column, type: 'number' }];
        return identifiers.has(key) ? [{ column, type: 'identifier' }] : [];
      });
      for (let row = 1; row < rows.length; row++) {
        for (const { column, type } of formattedColumns) {
          if (type === 'identifier' && !/^[+-]?\d+(?:\.\d+)?e[+-]?\d+$/i.test(rows[row][column])) continue;
          const address = XLSX.utils.encode_cell({ r: start.r + row, c: start.c + column });
          const cell = sheet[address];
          if (cell?.t !== 'n') continue;
          if (type === 'date') {
            const date = cell.z && XLSX.SSF.is_date(cell.z) && XLSX.SSF.parse_date_code(cell.v, dateOptions);
            if (date) rows[row][column] = `${date.y}/${date.m}/${date.d}`;
          } else if (type === 'number' || Number.isSafeInteger(cell.v)) {
            // Expand scientific notation without changing Excel's leading-zero formats.
            rows[row][column] = String(cell.v);
          }
        }
      }

      return convertRows(rows, template, { source: `工作表「${name}」`, rowOffset: start.r });
    }

    throw new Error(`${format} 找不到${template.reportLabel}所需的表頭，請確認報表類型。`);
  }

  globalThis.PlatformOrders.convertWorkbook = convertWorkbook;
})();
