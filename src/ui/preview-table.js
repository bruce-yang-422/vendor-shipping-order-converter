(() => {
  function columnLetter(index) {
    let label = '';
    for (let column = index + 1; column > 0; column = Math.floor((column - 1) / 26)) {
      label = String.fromCharCode(65 + (column - 1) % 26) + label;
    }
    return label;
  }

  function createPreview(onEdit) {
    const element = id => document.getElementById(id);
    const panel = element('preview-card');
    const tableHead = element('table-head');
    const table = element('preview-table');
    const tableWrap = element('table-wrap');
    const tableScroll = element('table-scroll');
    const empty = element('empty');
    const emptyTitle = element('empty-title');
    const emptyDescription = element('empty-description');
    const search = element('order-search');
    const pasteHelp = element('paste-help');
    const summary = element('summary');
    const summaryCounts = element('summary-counts');
    const dateStatus = element('date-status');
    const editLock = element('edit-lock');
    const editLockLabel = element('edit-lock-label');
    const compactButton = element('compact-view');
    const fullButton = element('full-view');
    const wideButton = element('wide-view');
    const fillButton = element('fill-view');
    const fillLabel = element('fill-label');
    const widePreference = 'platformOrdersPreviewWide';

    let template;
    let rows = [];
    let visibleOrders = 0;
    let fullView = false;
    let editingUnlocked = false;
    let scrollBeforeFill = 0;

    function updateTableScroll() {
      const { clientWidth, scrollWidth, scrollLeft } = tableWrap;
      const overflow = scrollWidth - clientWidth;
      tableScroll.hidden = !fullView || tableWrap.hidden || overflow <= 0;
      if (tableScroll.hidden) return;
      tableScroll.max = overflow;
      tableScroll.value = scrollLeft;
      tableScroll.style.setProperty('--scroll-thumb-width', `${100 * clientWidth / scrollWidth}%`);
    }

    tableScroll.addEventListener('input', () => { tableWrap.scrollLeft = tableScroll.valueAsNumber; });
    tableWrap.addEventListener('scroll', () => { tableScroll.value = tableWrap.scrollLeft; });
    const tableResize = new ResizeObserver(updateTableScroll);
    tableResize.observe(tableWrap);
    tableResize.observe(table);

    function setWide(wide) {
      panel.toggleAttribute('data-wide', wide);
      wideButton.setAttribute('aria-pressed', String(wide));
      wideButton.title = wide ? '恢復原本寬度' : '展開至視窗寬度';
      updateTableScroll();
    }

    try { setWide(localStorage.getItem(widePreference) === 'true'); } catch { /* Local storage may be unavailable. */ }
    wideButton.addEventListener('click', () => {
      const wide = !panel.hasAttribute('data-wide');
      setWide(wide);
      try { localStorage.setItem(widePreference, String(wide)); } catch { /* The layout still applies to this page. */ }
    });

    function setFill(filled) {
      if (filled) scrollBeforeFill = window.scrollY;
      panel.toggleAttribute('data-fill', filled);
      document.documentElement.classList.toggle('preview-fill', filled);
      fillLabel.textContent = filled ? '退出滿版' : '滿版編輯';
      updateTableScroll();
      window.scrollTo(0, filled ? 0 : scrollBeforeFill);
      if (!filled) fillButton.focus({ preventScroll: true });
    }

    fillButton.addEventListener('click', () => {
      setFill(!panel.hasAttribute('data-fill'));
    });

    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && panel.hasAttribute('data-fill')) {
        event.preventDefault();
        setFill(false);
      }
    });

    function updateSummary() {
      summary.hidden = !rows.length;
      if (!rows.length) return;
      const orders = new Set(rows.map(row => row.values.order)).size;
      const emptyDates = rows.filter(row => !row.values.date).length;
      summaryCounts.textContent = search.value.trim()
        ? `顯示 ${visibleOrders} / ${orders} 張訂單`
        : `${orders} 張訂單 · ${rows.length} 筆明細`;
      dateStatus.textContent = emptyDates ? `${emptyDates} 筆訂單日期待填` : '訂單日期已填齊';
      dateStatus.dataset.tone = emptyDates ? 'warning' : 'success';
    }

    editLock.addEventListener('click', () => {
      editingUnlocked = !editingUnlocked;
      const { scrollLeft } = tableWrap;
      renderTable();
      tableWrap.scrollLeft = scrollLeft;
    });

    function renderTable() {
      const columns = template.columns.filter(column => fullView || column.compact);
      const headings = document.createElement('tr');
      headings.setAttribute('role', 'row');
      for (const column of columns) {
        const heading = document.createElement('th');
        heading.scope = 'col';
        heading.setAttribute('role', 'columnheader');
        heading.dataset.column = column.key;
        heading.className = column.size || '';
        heading.classList.toggle('numeric', Boolean(column.numeric));
        if (column.headerTone) heading.dataset.tone = column.headerTone;
        const position = document.createElement('span');
        position.className = 'column-letter';
        position.textContent = columnLetter(template.columns.indexOf(column));
        heading.append(position, column.display || column.label || '空白');
        headings.append(heading);
      }
      tableHead.replaceChildren(headings);

      const defaultKeys = rows.map((row, index) => {
        const order = row.values.order;
        return row.groupKey ? `group:${row.groupKey}` : order ? `order:${order}` : index;
      });
      const keys = template.groupPreviewKeys?.(rows, defaultKeys) ?? defaultKeys;
      const groups = new Map();
      for (const [index, key] of keys.entries()) {
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(index);
      }
      const bodies = document.createDocumentFragment();
      const query = search.value.trim().toLowerCase();
      const matchedOrders = new Set();
      for (const group of groups.values()) {
        if (query && !group.some(index => {
          const { order, sku, product } = rows[index].values;
          return [order, sku, product].some(value => value?.toLowerCase().includes(query));
        })) continue;
        const body = document.createElement('tbody');
        body.setAttribute('role', 'rowgroup');
        body.className = 'order-group';
        for (const [position, index] of group.entries()) {
          body.append(renderOrderRow(columns, index, position === 0 ? group.length : 0));
          matchedOrders.add(rows[index].values.order || index);
        }
        bodies.append(body);
      }
      visibleOrders = matchedOrders.size;
      table.replaceChildren(tableHead, bodies);
      tableWrap.hidden = !visibleOrders;
      updateTableScroll();
      empty.hidden = Boolean(visibleOrders);
      emptyTitle.textContent = query ? '找不到符合的訂單' : '尚未匯入報表';
      emptyDescription.textContent = query
        ? '請修改或清除搜尋關鍵字。'
        : '選擇報表後，就能在這裡核對與編輯訂單。';
      pasteHelp.textContent = query ? '複製與下載包含整批明細。' : '在目標貼單選取空白列的 A 欄貼上。';
      search.disabled = !rows.length;
      editLock.disabled = !rows.length;
      editLock.toggleAttribute('data-unlocked', editingUnlocked);
      editLockLabel.textContent = editingUnlocked ? '重新上鎖' : '解鎖編輯';
      compactButton.disabled = fullButton.disabled = !rows.length;
      updateSummary();
    }

    search.addEventListener('input', renderTable);

    function renderOrderRow(columns, index, groupSize) {
      const row = rows[index];
      const tr = document.createElement('tr');
      tr.setAttribute('role', 'row');
      for (const column of columns) {
        const cell = document.createElement('td');
        cell.setAttribute('role', 'cell');
        cell.dataset.column = column.key;
        cell.dataset.label = column.display || column.label || '空白';
        cell.className = column.size || '';
        cell.classList.toggle('numeric', Boolean(column.numeric));
        const value = row.values[column.copyFrom ?? column.key] || '';
        if (column.editable || column.editableWhen?.(row) || (column.lockable && editingUnlocked)) {
          const multiline = column.size === 'product' || column.size === 'address';
          const input = document.createElement(multiline ? 'textarea' : 'input');
          input.value = value;
          if (column.placeholder) input.placeholder = column.placeholder;
          input.dataset.row = index;
          input.dataset.key = column.key;
          input.setAttribute('aria-label', `第 ${index + 1} 筆 ${column.display || column.label}`);
          if (column.normalize) input.setAttribute('aria-invalid', String(column.normalize(value, row) === null));
          cell.append(input);
        } else if (column.copyFrom) {
          const display = document.createElement('span');
          display.dataset.copyFrom = column.copyFrom;
          display.textContent = value;
          cell.append(display);
        } else {
          cell.textContent = value;
        }

        if (column.key === 'order' && groupSize > 1) {
          const count = document.createElement('small');
          count.className = 'order-group-count';
          count.textContent = `${groupSize} 筆明細`;
          cell.append(count);
        }

        const quantityHintIds = [];
        for (const [hintIndex, hint] of (row.hints[column.key] || []).filter(Boolean).entries()) {
          const description = document.createElement('small');
          description.className = 'hint';
          if (typeof hint === 'string') {
            description.textContent = hint;
          } else {
            description.textContent = hint.text;
            description.dataset.tone = hint.tone;
            if (hint.value) {
              description.id = `preview-hint-${index}-${column.key}-${hintIndex}`;
              quantityHintIds.push(description.id);
              description.classList.add('hint-with-value');
              const quantity = document.createElement('strong');
              quantity.textContent = hint.value;
              description.append(' ', quantity);
            }
          }
          cell.append(description);
        }
        if (quantityHintIds.length) {
          cell.querySelector('input, textarea')?.setAttribute('aria-describedby', quantityHintIds.join(' '));
        }
        tr.append(cell);
      }
      return tr;
    }

    for (const [button, showAll] of [[compactButton, false], [fullButton, true]]) {
      button.addEventListener('click', () => {
        fullView = showAll;
        tableWrap.toggleAttribute('data-full-columns', showAll);
        compactButton.setAttribute('aria-pressed', String(!fullView));
        fullButton.setAttribute('aria-pressed', String(fullView));
        renderTable();
      });
    }

    function updateCopiedCells(input, key, value) {
      for (const display of input.closest('tr').querySelectorAll('[data-copy-from]')) {
        if (display.dataset.copyFrom === key) display.textContent = value;
      }
    }

    table.addEventListener('input', event => {
      const input = event.target;
      const { row, key } = input.dataset;
      if (row === undefined) return;
      const value = input.value.trim();
      rows[row].values[key] = value;
      updateCopiedCells(input, key, value);
      if (key === 'date') updateSummary();
      onEdit(rows[row], key);
    });

    table.addEventListener('change', event => {
      const input = event.target;
      const { row, key } = input.dataset;
      const column = template.columns.find(column => column.key === key);
      if (!column?.normalize) return;
      const normalized = column.normalize(input.value.trim(), rows[row]);
      input.setAttribute('aria-invalid', String(normalized === null));
      if (normalized === null) return;
      input.value = normalized;
      rows[row].values[key] = normalized;
      updateCopiedCells(input, key, normalized);
    });

    return {
      render(nextTemplate, nextRows) {
        if (template !== nextTemplate || rows !== nextRows) {
          editingUnlocked = false;
          search.value = '';
        }
        template = nextTemplate;
        rows = nextRows;
        renderTable();
      },
    };
  }

  globalThis.PlatformOrders.preview = { columnLetter, createPreview };
})();
