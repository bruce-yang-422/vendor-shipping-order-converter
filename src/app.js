(() => {
  const { csv, convertReport, convertWorkbook, exporters, platforms, preview: previewUi, yahooPrices } = globalThis.PlatformOrders;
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
  const catalogPanel = element('yahoo-catalog');
  const catalogFile = element('catalog-file');
  const catalogClear = element('catalog-clear');
  const catalogStatus = element('catalog-status');
  const defaultReportExtensions = ['xls', 'csv'];

  let rows = [];
  let sourceName = '';
  let currentImport = 0;
  let catalog;
  let catalogLoad;

  const preview = createPreview((row, key) => {
    if (key === 'price' && activeTemplate().id === 'yahoo') row.priceEdited = true;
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

  function setCatalogStatus(message, tone) {
    catalogStatus.textContent = message;
    catalogStatus.dataset.tone = tone;
  }

  function showSavedCatalog() {
    catalogClear.hidden = !catalog;
    if (!catalog) return;
    const { filename, entries, conflicts, costConflicts, productEntries, productConflicts, productCostConflicts, skipped, hasCosts } = catalog;
    const notes = [];
    if (productEntries?.size) {
      notes.push(`${productEntries.size} 組商品序號與料號`);
      if (productConflicts) notes.push(`${productConflicts} 組有不同售價`);
      if (productCostConflicts) notes.push(`${productCostConflicts} 組有不同商品成本`);
    } else {
      if (conflicts) notes.push(`${conflicts} 個料號有不同售價`);
      if (costConflicts) notes.push(`${costConflicts} 個料號有不同商品成本`);
    }
    if (skipped) notes.push(`${skipped} 筆缺少料號或有效金額`);
    if (hasCosts === undefined) notes.push('重新上傳清單可核對商品成本');
    const summary = [`已載入 ${filename}，共 ${entries.size} 個料號`, ...notes].join('。');
    setCatalogStatus(summary, 'success');
  }

  async function restoreCatalog() {
    catalogFile.disabled = true;
    try {
      catalog = await yahooPrices.load();
      showSavedCatalog();
    } catch {
      setCatalogStatus('無法讀取此瀏覽器的上架清單暫存。', 'error');
    } finally {
      catalogFile.disabled = false;
    }
  }

  async function changeCatalog(file) {
    catalogFile.disabled = catalogClear.disabled = true;
    setCatalogStatus(file ? '讀取上架清單中…' : '清除上架清單中…', 'primary');
    try {
      if (file) {
        if (!/\.xlsx$/i.test(file.name)) throw new Error('請選擇 XLSX 上架清單。');
        const next = yahooPrices.readCatalog(await file.arrayBuffer(), file.name);
        await yahooPrices.save(next).catch(() => { throw new Error('無法將上架清單儲存至此瀏覽器。'); });
        catalog = next;
      } else {
        await yahooPrices.clear().catch(() => { throw new Error('無法清除此瀏覽器的上架清單。'); });
        catalog = undefined;
        setCatalogStatus('已清除上架清單。', 'success');
      }
      showSavedCatalog();
      const template = activeTemplate();
      if (template.id === 'yahoo' && rows.length) {
        yahooPrices.applyCatalog(rows, catalog);
        resetOutput();
        renderOrders(template);
      }
    } catch (error) {
      setCatalogStatus(error.message, 'error');
    } finally {
      catalogFile.disabled = catalogClear.disabled = false;
    }
  }

  async function importReport(file) {
    const run = ++currentImport;
    const template = activeTemplate();
    importStatus.textContent = '讀取報表中…';
    importStatus.dataset.tone = 'primary';
    try {
      const extension = /\.([^.]+)$/.exec(file.name)?.[1].toLowerCase();
      const extensions = template.reportExtensions || defaultReportExtensions;
      if (!extensions.includes(extension)) throw new Error(`請選擇 ${reportFormats(template)} 報表。`);
      const buffer = await file.arrayBuffer();
      if (run !== currentImport) return;
      const converted = extension === 'csv'
        ? convertReport(decodeReport(buffer), template)
        : convertWorkbook(buffer, template, extension.toUpperCase());
      if (template.id === 'yahoo') {
        await catalogLoad;
        if (run !== currentImport) return;
        yahooPrices.applyCatalog(converted, catalog);
      }
      rows = converted;
      sourceName = file.name;
      resetOutput();
      renderOrders(template);
      importStatus.dataset.tone = 'success';
      importStatus.textContent = `已匯入 ${sourceName}`;
    } catch (error) {
      if (run !== currentImport) return;
      importStatus.dataset.tone = 'error';
      importStatus.textContent = error.message;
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
    link.download = `${template.targetName}_${sourceName.replace(/\.[^.]+$/, '')}.xlsx`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    outputStatus.dataset.tone = 'success';
    outputStatus.textContent = `已產生 ${rows.length} 筆明細的 .xlsx 檔。`;
  }

  function updatePlatform() {
    const template = activeTemplate();
    catalogPanel.hidden = template.id !== 'yahoo';
    if (!catalogPanel.hidden) catalogLoad ??= restoreCatalog();
    element('import-description').textContent = template.reportLabel;
    element('import-formats').textContent = `支援 ${reportFormats(template)}，可拖放檔案`;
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
    sourceName = '';
    importStatus.textContent = '';
    delete importStatus.dataset.tone;
    resetOutput();
    updatePlatform();
  });

  report.addEventListener('change', () => {
    if (report.files[0]) importReport(report.files[0]);
    report.value = '';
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
    if (event.dataTransfer.files.length === 1) {
      importReport(event.dataTransfer.files[0]);
    } else {
      importStatus.dataset.tone = 'error';
      importStatus.textContent = `一次請放入一個報表檔案。支援 ${reportFormats(activeTemplate())}。`;
    }
  });

  copyButton.addEventListener('click', copyOrders);
  downloadButton.addEventListener('click', downloadOrders);
  updatePlatform();
})();
