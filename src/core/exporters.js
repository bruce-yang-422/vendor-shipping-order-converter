(() => {
  const { csvField } = globalThis.PlatformOrders.csv;

  function spreadsheetValue(value) {
    const text = value.trim();
    // Preserve numbers while preventing arbitrary CSV text from becoming a spreadsheet formula.
    return /^[=+@-]/.test(text) && !/^[+-]?\d[\d,]*(?:\.\d+)?$/.test(text) ? `'${text}` : text;
  }

  function exportRows(columns, rows) {
    return rows.map(row => columns.map(column => spreadsheetValue(row.values[column.key] || '')));
  }

  function toTsv(columns, rows) {
    return exportRows(columns, rows)
      .map(row => row.map(value => value.replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\n');
  }

  function toCsv(columns, rows) {
    const headers = columns.map(column => column.label);
    const body = [headers, ...exportRows(columns, rows)]
      .map(row => row.map(csvField).join(',')).join('\r\n');
    return `\uFEFF${body}\r\n`;
  }

  globalThis.PlatformOrders.exporters = { toTsv, toCsv };
})();
