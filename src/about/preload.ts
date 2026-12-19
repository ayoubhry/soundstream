import { contextBridge, ipcRenderer } from 'electron';

import type { AboutApi } from './types';

const api: AboutApi = {
  getInfo: () => ipcRenderer.invoke('about:get-info'),
  copyDetails: (text: string) => {
    ipcRenderer.send('about:copy-details', text);
  },
  openConfigDir: () => {
    ipcRenderer.send('about:open-config-dir');
  },
  closeWindow: () => {
    ipcRenderer.send('about:close');
  },
};

contextBridge.exposeInMainWorld('aboutApi', api);
