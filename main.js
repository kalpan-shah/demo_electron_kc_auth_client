// --- dependencies ---

const { AuthAPI } = require('sphere-vault-auth');
const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const express = require('express');
const http = require('http');

require('dotenv').config();

let auth = null;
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

// Find available port
function findAvailablePort(startPort) {
    return new Promise((resolve, reject) => {
        const server = http.createServer();
        server.listen(startPort, (err) => {
            if (err) {
                server.listen(0, (err) => {
                    if (err) reject(err);
                    else {
                        const port = server.address().port;
                        server.close(() => resolve(port));
                    }
                });
            } else {
                server.close(() => resolve(startPort));
            }
        });
    });
}

// Authentication Flow
ipcMain.handle('login', async () => await auth.login());

// Logout
ipcMain.handle('logout', async () => await auth.logout());