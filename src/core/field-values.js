(() => {
  function normalizeMoney(value) {
    if (!value) return '';
    if (!/^\+?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(value)) return null;
    const normalized = value.replaceAll(',', '').replace(/^\+/, '');
    return Number(normalized) <= Number.MAX_SAFE_INTEGER ? normalized : null;
  }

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

  globalThis.PlatformOrders.fieldValues = { formatDate, normalizeMoney };
})();
