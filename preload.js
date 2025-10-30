const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    login: () => ipcRenderer.invoke('login'),
    logout: () => ipcRenderer.invoke('logout'),
    getUserInfo: () => ipcRenderer.invoke('get-user-info'),
    refreshTokens: () => ipcRenderer.invoke('refresh-tokens'),
    getTokenStatus: () => ipcRenderer.invoke('get-token-status'),
    checkAuthStatus: () => ipcRenderer.invoke('check-auth-status'),
    getAccessToken: () => ipcRenderer.invoke('get-access-token'), 
});