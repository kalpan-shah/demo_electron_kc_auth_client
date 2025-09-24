// --- dependencies ---

const { AuthAPI } = require('sphere-vault-auth');
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');

require('dotenv').config();

let auth = null;
let mainWindow = null;
// === Make this a single instance app ===
const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
    app.quit();
} else {
    app.on('second-instance', (event, commandLine, workingDirectory) => {
        if (mainWindow) {
            if (mainWindow.isMinimized()) mainWindow.restore();
            mainWindow.focus();
        }
    });

    // Main Window
    const createMainWindow = () => {
        mainWindow = new BrowserWindow({
            width: 800,
            height: 600,
            webPreferences: {
                preload: path.join(__dirname, 'preload.js'),
                contextIsolation: true,
                nodeIntegration: false,
            },
        });

        mainWindow.loadFile('index.html');
        return mainWindow;
    };

    app.whenReady().then(async () => {
        auth = new AuthAPI();
        await auth.init();
        createMainWindow();

        app.on('activate', () => {
            if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
        });
    });
}

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});

// Authentication Flow
ipcMain.handle('login', async () => {
    const res = await auth.login()
    console.log("login response", res);
    // Focus main window
    if (mainWindow) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.focus();
        mainWindow.webContents.send('auth-success', res);
    }

});

// Logout
ipcMain.handle('logout', async () => await auth.logout());