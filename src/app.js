(() => {
  const { csv, convertReport, convertWorkbook, exporters, platforms, preview: previewUi } = globalThis.PlatformOrders;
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

  let rows = [];
  let sourceName = '';
  let currentImport = 0;

  const preview = createPreview(resetOutput);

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

  function resetOutput() {
    outputStatus.textContent = '';
    delete outputStatus.dataset.tone;
    copyFallback.value = '';
    copyFallback.hidden = true;
  }

  async function importReport(file) {
    const run = ++currentImport;
    const template = activeTemplate();
    importStatus.textContent = '讀取報表中…';
    importStatus.dataset.tone = 'primary';
    try {
      const extension = /\.(xls|csv)$/i.exec(file.name)?.[1].toLowerCase();
      if (!extension) throw new Error('請選擇 .xls 或 .csv 報表。');
      const buffer = await file.arrayBuffer();
      if (run !== currentImport) return;
      const converted = extension === 'xls' ? convertWorkbook(buffer, template) : convertReport(decodeReport(buffer), template);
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
    link.download = `${template.targetName}_${sourceName.replace(/\.(xls|csv)$/i, '')}.xlsx`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    outputStatus.dataset.tone = 'success';
    outputStatus.textContent = `已產生 ${rows.length} 筆明細的 .xlsx 檔。`;
  }

  function updatePlatform() {
    const template = activeTemplate();
    element('import-description').textContent = template.reportLabel;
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
      importStatus.textContent = '一次請放入一個 XLS 或 CSV 檔。';
    }
  });

  copyButton.addEventListener('click', copyOrders);
  downloadButton.addEventListener('click', downloadOrders);
  updatePlatform();
})();
