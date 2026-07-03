'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('sheetsAPI', {
  openFile: () => ipcRenderer.invoke('dialog:openFile'),
  saveFileAs: (content, defaultPath) => ipcRenderer.invoke('dialog:saveFileAs', { content, defaultPath }),
  saveToPath: (filePath, content) => ipcRenderer.invoke('file:saveToPath', { filePath, content }),
  exportCsv: (content, defaultPath) => ipcRenderer.invoke('dialog:exportCsv', { content, defaultPath }),
  confirmDiscard: () => ipcRenderer.invoke('dialog:confirmDiscard'),

  onMenuNew: (cb) => ipcRenderer.on('menu:new', cb),
  onMenuOpen: (cb) => ipcRenderer.on('menu:open', cb),
  onMenuSave: (cb) => ipcRenderer.on('menu:save', cb),
  onMenuSaveAs: (cb) => ipcRenderer.on('menu:save-as', cb),
  onMenuExportCsv: (cb) => ipcRenderer.on('menu:export-csv', cb),
  onMenuDeleteCell: (cb) => ipcRenderer.on('menu:delete-cell', cb),
});
