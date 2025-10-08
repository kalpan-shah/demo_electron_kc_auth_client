const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("path");
const { AuthAPI } = require('./auth-wrapper');
require('dotenv').config();

let mainWindow;
let auth = null;

async function createWindow() {
    mainWindow = new BrowserWindow({
        width: 900,
        height: 750,
        webPreferences: {
            preload: path.join(__dirname, "preload.js"),
            contextIsolation: true,
            nodeIntegration: false,
        },
        show: false
    });

    mainWindow.loadFile("index.html");
    
    mainWindow.once('ready-to-show', () => {
        mainWindow.show();
    });

    return mainWindow;
}

app.whenReady().then(async () => {
    try {
        auth = new AuthAPI();
        await auth.init();
        await createWindow();

        app.on('activate', () => {
            if (BrowserWindow.getAllWindows().length === 0) createWindow();
        });
    } catch (error) {
        console.error('App initialization failed:', error);
        app.quit();
    }
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});

// IPC Handlers
ipcMain.handle('login', async () => {
    try {
        return await auth.login();
    } catch (error) {
        throw error;
    }
});

ipcMain.handle('logout', async () => {
    return await auth.logout();
});

ipcMain.handle('get-user-info', async () => {
    return await auth.getUserInfo();
});

ipcMain.handle('refresh-tokens', async () => {
    return await auth.manualRefresh();
});

ipcMain.handle('get-token-status', async () => {
    return await auth.getTokenStatus();
});

ipcMain.handle('check-auth-status', async () => {
    return {
        isAuthenticated: auth.isTokenValid(),
        tokenStatus: await auth.getTokenStatus()
    };
});