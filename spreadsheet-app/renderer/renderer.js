'use strict';

(function () {
  const { Spreadsheet, colIndexToLetters } = window.FormulaEngine;

  const COLS = 26; // A..Z
  const ROWS = 100;

  let sheet = new Spreadsheet();
  let currentFilePath = null;
  let dirty = false;
  let selectedRef = 'A1';
  let editingRef = null;

  const gridEl = document.getElementById('grid');
  const formulaBar = document.getElementById('formula-bar');
  const cellRefLabel = document.getElementById('cell-ref');
  const statusEl = document.getElementById('status');

  function refFor(col, row) {
    return `${colIndexToLetters(col)}${row + 1}`;
  }

  function cellEl(ref) {
    return gridEl.querySelector(`td[data-ref="${ref}"]`);
  }

  function buildGrid() {
    gridEl.innerHTML = '';
    gridEl.tabIndex = 0;

    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');
    const corner = document.createElement('th');
    corner.className = 'corner';
    headRow.appendChild(corner);
    for (let c = 0; c < COLS; c++) {
      const th = document.createElement('th');
      th.className = 'col-header';
      th.textContent = colIndexToLetters(c);
      headRow.appendChild(th);
    }
    thead.appendChild(headRow);
    gridEl.appendChild(thead);

    const tbody = document.createElement('tbody');
    for (let r = 0; r < ROWS; r++) {
      const tr = document.createElement('tr');
      const rowHeader = document.createElement('th');
      rowHeader.className = 'row-header';
      rowHeader.textContent = String(r + 1);
      tr.appendChild(rowHeader);
      for (let c = 0; c < COLS; c++) {
        const ref = refFor(c, r);
        const td = document.createElement('td');
        td.className = 'cell';
        td.dataset.ref = ref;
        td.tabIndex = -1;
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
    gridEl.appendChild(tbody);

    gridEl.addEventListener('mousedown', onGridMouseDown);
    gridEl.addEventListener('dblclick', onGridDoubleClick);
  }

  function renderCell(ref) {
    const td = cellEl(ref);
    if (!td) return;
    if (editingRef === ref) return; // don't clobber the live input
    const { value, error } = sheet.getDisplayValue(ref);
    td.classList.toggle('error', Boolean(error));
    td.classList.toggle('number', typeof value === 'number');
    if (error) {
      td.textContent = error;
    } else if (typeof value === 'boolean') {
      td.textContent = value ? 'TRUE' : 'FALSE';
    } else if (value === 0) {
      td.textContent = sheet.getRaw(ref) === '' ? '' : '0';
    } else {
      td.textContent = value;
    }
  }

  function renderAll() {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        renderCell(refFor(c, r));
      }
    }
  }

  function updateStatus() {
    const name = currentFilePath ? currentFilePath.split('/').pop() : 'Untitled';
    statusEl.textContent = `${name}${dirty ? ' — Edited' : ''}`;
    document.title = `${name}${dirty ? ' — Edited' : ''} — Sheets`;
  }

  function markDirty() {
    dirty = true;
    updateStatus();
  }

  function selectCell(ref) {
    if (editingRef) commitEdit();
    const prev = cellEl(selectedRef);
    if (prev) prev.classList.remove('selected');
    selectedRef = ref;
    const el = cellEl(ref);
    if (el) {
      el.classList.add('selected');
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    cellRefLabel.textContent = ref;
    formulaBar.value = sheet.getRaw(ref);
    gridEl.focus();
  }

  function beginEdit(ref, initialValue) {
    if (editingRef && editingRef !== ref) commitEdit();
    const td = cellEl(ref);
    if (!td) return;
    editingRef = ref;
    td.textContent = '';
    const input = document.createElement('input');
    input.className = 'cell-input';
    input.value = initialValue !== undefined ? initialValue : sheet.getRaw(ref);
    td.appendChild(input);
    input.focus();
    input.select();
    formulaBar.value = input.value;

    input.addEventListener('input', () => {
      formulaBar.value = input.value;
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        commitEdit();
        moveSelection(0, 1);
      } else if (e.key === 'Tab') {
        e.preventDefault();
        commitEdit();
        moveSelection(e.shiftKey ? -1 : 1, 0);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        cancelEdit();
      }
    });
  }

  function commitEdit() {
    if (!editingRef) return;
    const td = cellEl(editingRef);
    const input = td ? td.querySelector('input') : null;
    const value = input ? input.value : '';
    const ref = editingRef;
    editingRef = null;
    sheet.setCell(ref, value);
    markDirty();
    renderAll();
  }

  function cancelEdit() {
    if (!editingRef) return;
    const ref = editingRef;
    editingRef = null;
    renderCell(ref);
  }

  function moveSelection(dCol, dRow) {
    const match = /^([A-Z]+)(\d+)$/.exec(selectedRef);
    if (!match) return;
    const currentCol = window.FormulaEngine.colLettersToIndex(match[1]);
    const currentRow = parseInt(match[2], 10) - 1;
    const col = Math.min(COLS - 1, Math.max(0, currentCol + dCol));
    const row = Math.min(ROWS - 1, Math.max(0, currentRow + dRow));
    selectCell(refFor(col, row));
  }

  function onGridMouseDown(e) {
    const td = e.target.closest('td.cell');
    if (!td) return;
    selectCell(td.dataset.ref);
  }

  function onGridDoubleClick(e) {
    const td = e.target.closest('td.cell');
    if (!td) return;
    selectCell(td.dataset.ref);
    beginEdit(td.dataset.ref);
  }

  document.addEventListener('keydown', (e) => {
    if (editingRef) return; // input's own keydown handler deals with it
    if (document.activeElement === formulaBar) return;

    switch (e.key) {
      case 'ArrowUp':
        e.preventDefault();
        moveSelection(0, -1);
        break;
      case 'ArrowDown':
        e.preventDefault();
        moveSelection(0, 1);
        break;
      case 'ArrowLeft':
        e.preventDefault();
        moveSelection(-1, 0);
        break;
      case 'ArrowRight':
        e.preventDefault();
        moveSelection(1, 0);
        break;
      case 'Tab':
        e.preventDefault();
        moveSelection(e.shiftKey ? -1 : 1, 0);
        break;
      case 'Enter':
        e.preventDefault();
        beginEdit(selectedRef);
        break;
      case 'F2':
        e.preventDefault();
        beginEdit(selectedRef);
        break;
      case 'Backspace':
      case 'Delete':
        e.preventDefault();
        sheet.setCell(selectedRef, '');
        markDirty();
        renderAll();
        formulaBar.value = '';
        break;
      default:
        if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
          beginEdit(selectedRef, e.key);
        }
    }
  });

  formulaBar.addEventListener('focus', () => {
    if (!editingRef) beginEdit(selectedRef);
  });

  formulaBar.addEventListener('input', () => {
    if (editingRef) {
      const td = cellEl(editingRef);
      const input = td ? td.querySelector('input') : null;
      if (input) input.value = formulaBar.value;
    }
  });

  formulaBar.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitEdit();
      moveSelection(0, 1);
      gridEl.focus();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      cancelEdit();
      formulaBar.value = sheet.getRaw(selectedRef);
      gridEl.focus();
    }
  });

  // -------- File operations --------

  function serialize() {
    return JSON.stringify(sheet.toJSON(), null, 2);
  }

  function loadFromData(data, filePath) {
    sheet = Spreadsheet.fromJSON(data);
    currentFilePath = filePath || null;
    dirty = false;
    renderAll();
    selectCell('A1');
    updateStatus();
  }

  async function doNew() {
    if (dirty && !(await window.sheetsAPI.confirmDiscard())) return;
    sheet = new Spreadsheet();
    currentFilePath = null;
    dirty = false;
    renderAll();
    selectCell('A1');
    updateStatus();
  }

  async function doOpen() {
    if (dirty && !(await window.sheetsAPI.confirmDiscard())) return;
    const result = await window.sheetsAPI.openFile();
    if (result.canceled) return;
    try {
      const data = JSON.parse(result.content);
      loadFromData(data, result.filePath);
    } catch (err) {
      statusEl.textContent = 'Could not open file: invalid format';
    }
  }

  async function doSave() {
    if (editingRef) commitEdit();
    if (currentFilePath) {
      await window.sheetsAPI.saveToPath(currentFilePath, serialize());
      dirty = false;
      updateStatus();
    } else {
      await doSaveAs();
    }
  }

  async function doSaveAs() {
    if (editingRef) commitEdit();
    const defaultPath = currentFilePath || 'Untitled.json';
    const result = await window.sheetsAPI.saveFileAs(serialize(), defaultPath);
    if (result.canceled) return;
    currentFilePath = result.filePath;
    dirty = false;
    updateStatus();
  }

  function csvEscape(value) {
    const str = String(value);
    if (/[",\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
    return str;
  }

  async function doExportCsv() {
    let maxRow = 0;
    let maxCol = 0;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (sheet.getRaw(refFor(c, r)) !== '') {
          maxRow = Math.max(maxRow, r);
          maxCol = Math.max(maxCol, c);
        }
      }
    }
    const lines = [];
    for (let r = 0; r <= maxRow; r++) {
      const cells = [];
      for (let c = 0; c <= maxCol; c++) {
        const { value, error } = sheet.getDisplayValue(refFor(c, r));
        cells.push(csvEscape(error || value || ''));
      }
      lines.push(cells.join(','));
    }
    const defaultPath = (currentFilePath ? currentFilePath.replace(/\.json$/, '') : 'Untitled') + '.csv';
    await window.sheetsAPI.exportCsv(lines.join('\n'), defaultPath);
  }

  window.sheetsAPI.onMenuNew(() => doNew());
  window.sheetsAPI.onMenuOpen(() => doOpen());
  window.sheetsAPI.onMenuSave(() => doSave());
  window.sheetsAPI.onMenuSaveAs(() => doSaveAs());
  window.sheetsAPI.onMenuExportCsv(() => doExportCsv());
  window.sheetsAPI.onMenuDeleteCell(() => {
    sheet.setCell(selectedRef, '');
    markDirty();
    renderAll();
    formulaBar.value = '';
  });

  window.addEventListener('beforeunload', (e) => {
    if (dirty) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  buildGrid();
  selectCell('A1');
  updateStatus();
})();
