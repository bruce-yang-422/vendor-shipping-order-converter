(() => {
  // Read every cell as text, including CSV fields with embedded commas, quotes or newlines.
  function parseCsv(text, delimiter = ',') {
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
      } else if (char === delimiter || char === '\n') {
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
    const [first, second] = ArrayBuffer.isView(buffer)
      ? new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength)
      : new Uint8Array(buffer);
    const utf16 = first === 0xff && second === 0xfe ? 'utf-16le'
      : first === 0xfe && second === 0xff ? 'utf-16be' : '';
    if (utf16) {
      try {
        return new TextDecoder(utf16, { fatal: true }).decode(buffer);
      } catch {
        throw new Error('UTF-16 報表編碼有誤，請重新下載原始報表。');
      }
    }
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    } catch {
      try {
        return new TextDecoder('big5', { fatal: true }).decode(buffer);
      } catch {
        throw new Error('無法辨識檔案編碼，請使用 UTF-8、含 BOM 的 UTF-16 或 Big5 CSV。');
      }
    }
  }

  const app = globalThis.PlatformOrders ??= {};
  app.csv = { parseCsv, decodeReport };
})();
