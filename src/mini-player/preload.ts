import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';

import type {
  MiniPlayerAction,
  MiniPlayerApi,
  MiniPlayerQueueItem,
  MiniPlayerState,
} from './types';

const api: MiniPlayerApi = {
  getState: () => ipcRenderer.invoke('mini-player:get-state'),
  getQueue: () => ipcRenderer.invoke('mini-player:get-queue'),
  onStateUpdate: (callback) => {
    const listener = (_event: IpcRendererEvent, state: MiniPlayerState) => {
      callback(state);
    };
    ipcRenderer.on('mini-player:state', listener);
    return () => {
      ipcRenderer.removeListener('mini-player:state', listener);
    };
  },
  onQueueUpdate: (callback) => {
    const listener = (
      _event: IpcRendererEvent,
      items: MiniPlayerQueueItem[],
    ) => {
      callback(items);
    };
    ipcRenderer.on('mini-player:queue', listener);
    return () => {
      ipcRenderer.removeListener('mini-player:queue', listener);
    };
  },
  control: (action: MiniPlayerAction, payload?: number) => {
    ipcRenderer.send('mini-player:control', action, payload);
  },
  requestQueue: () => {
    ipcRenderer.send('mini-player:request-queue');
  },
  togglePin: () => ipcRenderer.invoke('mini-player:toggle-pin'),
  setQueueOpen: (open: boolean) =>
    ipcRenderer.invoke('mini-player:set-queue-open', open),
  openMain: () => {
    ipcRenderer.send('mini-player:open-main');
  },
  hideWindow: () => {
    ipcRenderer.send('mini-player:hide');
  },
};

contextBridge.exposeInMainWorld('miniPlayerApi', api);
