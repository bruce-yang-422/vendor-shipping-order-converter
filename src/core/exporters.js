(() => {
  function spreadsheetValue(value) {
    const text = value.trim();
    // Keep clipboard values from being interpreted as spreadsheet formulas.
    return /^[=+@-]/.test(text) && !/^[+-]?\d[\d,]*(?:\.\d+)?$/.test(text) ? `'${text}` : text;
  }

  function toTsv(columns, rows) {
    return outputRows(columns, rows).map(row => row.map(value => {
      return spreadsheetValue(value).replace(/[\t\r\n]+/g, ' ');
    }).join('\t')).join('\n');
  }

  function outputRows(columns, rows) {
    return rows.map((row, index) => columns.map(column => {
      const text = (row.values[column.copyFrom ?? column.key] || '').trim();
      if (!column.normalize) return text;
      const normalized = column.normalize(text, row);
      if (normalized === null) throw new Error(`第 ${index + 1} 筆「${column.label}」${column.invalidMessage}`);
      return normalized;
    }));
  }

  function cellValue(column, text) {
    if (!column.numeric || !/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(text)) return text;
    const number = Number(text.replaceAll(',', ''));
    return Math.abs(number) <= Number.MAX_SAFE_INTEGER ? number : text;
  }

  function toXlsx(template, rows) {
    const { XLSX } = globalThis;
    if (!XLSX) throw new Error('Excel 元件未載入，請確認工具資料夾完整後重新開啟。');

    const { columns, targetSheet } = template;
    const worksheet = XLSX.utils.aoa_to_sheet([
      columns.map(column => column.label),
      ...outputRows(columns, rows).map(row => row.map((text, index) => cellValue(columns[index], text))),
    ]);
    for (const [column, { numberFormat }] of columns.entries()) {
      if (!numberFormat) continue;
      for (let row = 1; row <= rows.length; row++) {
        const cell = worksheet[XLSX.utils.encode_cell({ r: row, c: column })];
        if (cell?.t === 'n') cell.z = numberFormat;
      }
    }
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, targetSheet);
    return XLSX.write(workbook, { bookType: 'xlsx', type: 'array', compression: true });
  }

  globalThis.PlatformOrders.exporters = { toTsv, toXlsx };
})();
