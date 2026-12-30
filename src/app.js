(() => {
  const { csv, convertReport, convertWorkbook, exporters, platforms, preview: previewUi, yahooPrices, pchomePrices } = globalThis.PlatformOrders;
  const { decodeReport } = csv;
  const { toTsv, toXlsx } = exporters;
  const { columnLetter, createPreview } = previewUi;

  const element = id => document.getElementById(id);
  const platform = element('platform');
  const report = element('report');
  const dropZone = element('drop-zone');
  const importStatus = element('import-status');
  const outputStatus = element('output-status');
  const copyFallback = element('copy-fallback');
  const copyButton = element('copy');
  const downloadButton = element('download');
  const catalogPanel = element('catalog-panel');
  const catalogFile = element('catalog-file');
  const catalogClear = element('catalog-clear');
  const catalogStatus = element('catalog-status');
  const defaultReportExtensions = ['xls', 'csv'];
  const catalogs = new Map([
    ['yahoo', {
      provider: yahooPrices, title: 'Yahoo 上架清單', formats: ['xlsx'],
      help: '匯入 XLSX，帶入 H 欄單價。清單儲存在此瀏覽器。',
      skippedLabel: '缺少料號或有效配件售價',
    }],
    ['pchome', {
      provider: pchomePrices, title: 'PChome 上架清單', formats: ['xls', 'xlsx', 'csv'],
      help: '匯入 XLS、XLSX 或 CSV，依原應出貨數量試算 H 欄和 AA 欄。清單儲存在此瀏覽器。',
      skippedLabel: '缺少有效的商品編號、料號、成本或售價',
    }],
  ]);

  let rows = [];
  let downloadName = '';
  let currentImport = 0;

  const preview = createPreview((row, key) => {
    if (key === 'price') row.priceEdited = true;
    if (key === 'amount') row.amountEdited = true;
    resetOutput();
  });

  const themeButtons = document.querySelectorAll('[data-theme-choice]');
  function setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    for (const button of themeButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.themeChoice === theme));
    }
  }

  try {
    setTheme(localStorage.getItem('platformOrdersTheme') === 'dark' ? 'dark' : 'light');
  } catch { setTheme('light'); }

  for (const button of themeButtons) button.addEventListener('click', () => {
    const theme = button.dataset.themeChoice;
    setTheme(theme);
    try { localStorage.setItem('platformOrdersTheme', theme); } catch { /* Keep the theme for this page. */ }
  });

  function renderOrders(template) {
    preview.render(template, rows);
    copyButton.disabled = downloadButton.disabled = !rows.length;
  }

  function activeTemplate() {
    return platforms.get(platform.value);
  }

  function reportFormats(template) {
    const extensions = template.reportExtensions || defaultReportExtensions;
    return extensions.map(extension => extension.toUpperCase()).join('、');
  }

  function resetOutput() {
    outputStatus.textContent = '';
    delete outputStatus.dataset.tone;
    copyFallback.value = '';
    copyFallback.hidden = true;
  }

  function renderCatalog(state) {
    if (state !== catalogs.get(platform.value)) return;
    catalogFile.disabled = catalogClear.disabled = Boolean(state.busy);
    catalogClear.hidden = !state.catalog;
    catalogStatus.textContent = state.message || '';
    catalogStatus.dataset.tone = state.tone || '';
  }

  function setCatalogStatus(state, message, tone) {
    state.message = message;
    state.tone = tone;
    renderCatalog(state);
  }

  function showSavedCatalog(state) {
    const { filename, entries, skuCount, conflicts, productEntries, productConflicts, skipped } = state.catalog;
    const notes = [];
    if (productEntries?.size) {
      notes.push(`${productEntries.size} 組商品序號與料號`);
      if (productConflicts) notes.push(`${productConflicts} 組有不同售價`);
    } else {
      if (conflicts) notes.push(`${conflicts} 組比對條件有不同售價`);
    }
    if (skipped) notes.push(`${skipped} 筆${state.skippedLabel}`);
    const summary = [`已載入 ${filename}，共 ${skuCount ?? entries.size} 個料號`, ...notes].join('。');
    setCatalogStatus(state, summary, 'success');
  }

  async function restoreCatalog(state) {
    state.busy = true;
    renderCatalog(state);
    try {
      state.catalog = await state.provider.load();
      if (state.catalog) showSavedCatalog(state);
    } catch {
      setCatalogStatus(state, '無法讀取此瀏覽器的上架清單暫存。', 'error');
    } finally {
      state.busy = false;
      renderCatalog(state);
    }
  }

  async function changeCatalog(file) {
    const template = activeTemplate();
    const state = catalogs.get(template.id);
    if (!state || state.busy) return;
    state.busy = true;
    setCatalogStatus(state, file ? '讀取上架清單中…' : '清除上架清單中…', 'primary');
    try {
      if (file) {
        if (!state.formats.includes(fileExtension(file.name))) {
          throw new Error(`請選擇 ${state.formats.join('、').toUpperCase()} 上架清單。`);
        }
        const next = state.provider.readCatalog(await file.arrayBuffer(), file.name);
        await state.provider.save(next).catch(() => { throw new Error('無法將上架清單儲存至此瀏覽器。'); });
        state.catalog = next;
        showSavedCatalog(state);
      } else {
        await state.provider.clear().catch(() => { throw new Error('無法清除此瀏覽器的上架清單。'); });
        state.catalog = undefined;
        setCatalogStatus(state, '已清除上架清單。', 'success');
      }
      if (template === activeTemplate() && rows.length) {
        state.provider.applyCatalog(rows, state.catalog);
        resetOutput();
        renderOrders(template);
      }
    } catch (error) {
      setCatalogStatus(state, error.message, 'error');
    } finally {
      state.busy = false;
      renderCatalog(state);
    }
  }

  const fileExtension = name => /\.([^.]+)$/.exec(name)?.[1].toLowerCase();

  async function importReports(files) {
    if (!files.length) return;
    const template = activeTemplate();
    if (!template.multipleReports && files.length > 1) {
      importStatus.dataset.tone = 'error';
      importStatus.textContent = `一次請放入一個報表檔案。支援 ${reportFormats(template)}。`;
      return;
    }

    const run = ++currentImport;
    const multiple = files.length > 1;
    importStatus.textContent = '讀取報表中…';
    importStatus.dataset.tone = 'primary';
    let readingFile;
    try {
      const extensions = template.reportExtensions || defaultReportExtensions;
      const reports = [];
      for (const file of files) {
        readingFile = file.name;
        const extension = fileExtension(file.name);
        if (!extensions.includes(extension)) throw new Error(`請選擇 ${reportFormats(template)} 報表。`);
        const buffer = await file.arrayBuffer();
        if (run !== currentImport) return;
        reports.push(extension === 'csv'
          ? convertReport(decodeReport(buffer), template)
          : convertWorkbook(buffer, template, extension.toUpperCase()));
      }
      readingFile = undefined;
      const converted = reports.flat();
      template.prepareBatch?.(converted);
      const state = catalogs.get(template.id);
      if (state) {
        await state.load;
        if (run !== currentImport) return;
        state.provider.applyCatalog(converted, state.catalog);
      }
      rows = converted;
      const firstName = files[0].name.replace(/\.[^.]+$/, '');
      downloadName = multiple ? `${firstName}_等${files.length}份` : firstName;
      resetOutput();
      renderOrders(template);
      importStatus.dataset.tone = 'success';
      importStatus.textContent = multiple ? `已匯入 ${files.length} 份報表，共 ${rows.length} 筆明細。` : `已匯入 ${files[0].name}`;
    } catch (error) {
      if (run !== currentImport) return;
      importStatus.dataset.tone = 'error';
      importStatus.textContent = multiple && readingFile ? `「${readingFile}」匯入失敗。${error.message}` : error.message;
    }
  }

  async function copyOrders() {
    const template = activeTemplate();
    const data = rows;
    let text;
    try {
      text = toTsv(template.columns, data);
    } catch (error) {
      outputStatus.dataset.tone = 'error';
      outputStatus.textContent = error.message;
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      if (data !== rows) return;
      copyFallback.value = text;
      copyFallback.hidden = false;
      copyFallback.select();
      if (!document.execCommand?.('copy')) {
        outputStatus.dataset.tone = 'warning';
        outputStatus.textContent = '請按 Ctrl+C 複製已選取的貼單資料。';
        return;
      }
    }
    if (data !== rows) return;
    resetOutput();
    outputStatus.dataset.tone = 'success';
    outputStatus.textContent = `已複製 ${data.length} 筆明細，請從「${template.targetSheet}」分頁的空白列 A 欄貼上。`;
  }

  function downloadOrders() {
    const template = activeTemplate();
    let contents;
    try {
      contents = toXlsx(template, rows);
    } catch (error) {
      outputStatus.dataset.tone = 'error';
      outputStatus.textContent = `無法下載 .xlsx 檔。${error.message}`;
      return;
    }
    const url = URL.createObjectURL(new Blob([contents], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${template.targetName}_${downloadName}.xlsx`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    outputStatus.dataset.tone = 'success';
    outputStatus.textContent = `已產生 ${rows.length} 筆明細的 .xlsx 檔。`;
  }

  function updatePlatform() {
    const template = activeTemplate();
    const state = catalogs.get(template.id);
    catalogPanel.hidden = !state;
    if (state) {
      element('catalog-title').textContent = state.title;
      element('catalog-help').textContent = state.help;
      catalogFile.accept = state.formats.map(extension => '.' + extension).join(',');
      state.load ??= restoreCatalog(state);
      renderCatalog(state);
    }
    element('import-description').textContent = template.reportLabel;
    report.multiple = Boolean(template.multipleReports);
    const filePrompt = report.multiple ? '可一次選取或拖放多個檔案' : '可拖放檔案';
    element('import-formats').textContent = `支援 ${reportFormats(template)}，${filePrompt}`;
    report.accept = (template.reportExtensions || defaultReportExtensions).map(extension => `.${extension}`).join(',');
    element('copy-label').textContent = `複製 A～${columnLetter(template.columns.length - 1)}`;
    renderOrders(template);
  }

  for (const template of platforms.values()) {
    platform.add(new Option(template.name, template.id));
  }

  platform.addEventListener('change', () => {
    currentImport++;
    rows = [];
    downloadName = '';
    importStatus.textContent = '';
    delete importStatus.dataset.tone;
    resetOutput();
    updatePlatform();
  });

  report.addEventListener('change', () => {
    const files = [...report.files];
    report.value = '';
    importReports(files);
  });

  catalogFile.addEventListener('change', () => {
    const file = catalogFile.files[0];
    catalogFile.value = '';
    if (file) changeCatalog(file);
  });
  catalogClear.addEventListener('click', () => changeCatalog());

  dropZone.addEventListener('dragover', event => {
    event.preventDefault();
    dropZone.classList.add('dragover');
  });
  dropZone.addEventListener('dragleave', event => {
    if (!dropZone.contains(event.relatedTarget)) dropZone.classList.remove('dragover');
  });
  dropZone.addEventListener('drop', event => {
    event.preventDefault();
    dropZone.classList.remove('dragover');
    importReports([...event.dataTransfer.files]);
  });

  copyButton.addEventListener('click', copyOrders);
  downloadButton.addEventListener('click', downloadOrders);
  updatePlatform();
})();
