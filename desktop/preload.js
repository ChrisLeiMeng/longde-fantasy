/* 桌面版才有的 window.LDHost：遊戲內開 / 關區網主機、讀區網大廳 */
'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('LDHost', {
  desktop: true,
  start: (o) => ipcRenderer.invoke('host:start', o || {}),
  stop: () => ipcRenderer.invoke('host:stop'),
  status: () => ipcRenderer.invoke('host:status'),
  lan: () => ipcRenderer.invoke('lan:list'),
  openUrl: (u) => ipcRenderer.invoke('open:url', u)
});
