(() => {
  // Read every cell as text, including CSV fields with embedded commas, quotes or newlines.
  function parseCsv(text) {
    const records = [];
    let record = [];
    let field = '';
    let quoted = false;
    let closedQuote = false;
    const normalized = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');

    function endField() {
      record.push(field);
      field = '';
      closedQuote = false;
    }

    for (let index = 0; index < normalized.length; index++) {
      const char = normalized[index];
      if (quoted) {
        if (char !== '"') {
          field += char;
        } else if (normalized[index + 1] === '"') {
          field += '"';
          index++;
        } else {
          quoted = false;
          closedQuote = true;
        }
      } else if (char === ',' || char === '\n') {
        endField();
        if (char === '\n') {
          records.push(record);
          record = [];
        }
      } else if (closedQuote || (char === '"' && field !== '')) {
        throw new Error(`CSV 第 ${records.length + 1} 筆記錄的引號格式有誤。`);
      } else if (char === '"') {
        quoted = true;
      } else {
        field += char;
      }
    }

    if (quoted) throw new Error('CSV 有未關閉的引號。');
    if (field || closedQuote || record.length) {
      endField();
      records.push(record);
    }
    return records;
  }

  function decodeReport(buffer) {
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    } catch {
      try {
        return new TextDecoder('big5', { fatal: true }).decode(buffer);
      } catch {
        throw new Error('無法辨識檔案編碼，請使用 UTF-8 或 Big5 CSV。');
      }
    }
  }

  function csvField(value) {
    return /[,"\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
  }

  const app = globalThis.PlatformOrders ??= {};
  app.csv = { parseCsv, decodeReport, csvField };
})();
