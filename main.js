// --- dependencies ---

const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const { Issuer, generators } = require('openid-client')
const express = require('express');
const http = require('http');

require('dotenv').config();

let openidClient = null;
let tokenSet = null;
let mainWindow = null;
let code_verifier = null;
let localServer = null;
let serverPort = null;

// Keycloak Config (will be updated with dynamic port)
const keycloakConfig = {
    issuer: process.env.KC_URL,
    client_id: process.env.CLIENT_ID,
    scope: 'openid profile email'
};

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
        // Find available port
        serverPort = await findAvailablePort(3000);
        keycloakConfig.redirect_uri = `http://localhost:${serverPort}/callback`;

        // Discover Keycloak's endpoints
        console.log('Using redirect URI:', keycloakConfig.redirect_uri);
        const keycloakIssuer = await Issuer.discover(keycloakConfig.issuer);

        // Initialize the client
        openidClient = new keycloakIssuer.Client({
            client_id: keycloakConfig.client_id,
            redirect_uris: [keycloakConfig.redirect_uri],
            response_types: ['code'],
            token_endpoint_auth_method: 'none',
        });

        createMainWindow();

        app.on('activate', () => {
            if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
        });
    });
}

app.on('window-all-closed', () => {
    if (localServer) {
        localServer.close();
    }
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
ipcMain.handle('login', async () => {
    try {
        code_verifier = generators.codeVerifier();
        const code_challenge = generators.codeChallenge(code_verifier);

        const authUrl = openidClient.authorizationUrl({
            scope: keycloakConfig.scope,
            code_challenge,
            code_challenge_method: 'S256',
        });

        console.log('Starting local server on port:', serverPort);

        // Start local server
        const app = express();

        return new Promise((resolve, reject) => {
            localServer = app.listen(serverPort, () => {
                console.log(`Local server listening on port ${serverPort}`);
            });

            // Handle callback
            app.get('/callback', async (req, res) => {
                try {
                    console.log('Received callback from Keycloak');
                    const params = openidClient.callbackParams(req);
                    tokenSet = await openidClient.callback(keycloakConfig.redirect_uri, params, { code_verifier });

                    const userInfo = await openidClient.userinfo(tokenSet.access_token);

                    // Send success response
                    res.send(`
                        <html>
                            <head><title>Authentication Successful</title></head>
                            <body style="font-family: Arial, sans-serif; text-align: center; padding: 50px;">
                                <h1 style="color: green;">✓ Authentication Successful!</h1>
                                <p>You can close this window and return to the app.</p>
                                <script>
                                    setTimeout(() => window.close(), 2000);
                                </script>
                            </body>
                        </html>
                    `);

                    // Close server
                    localServer.close(() => {
                        console.log('Local server closed.');
                        localServer = null;
                    });

                    // Focus main window
                    if (mainWindow) {
                        if (mainWindow.isMinimized()) mainWindow.restore();
                        mainWindow.focus();
                        mainWindow.webContents.send('auth-success', userInfo);
                    }

                    resolve(userInfo);
                } catch (error) {
                    console.error('Authentication callback error:', error);
                    res.status(400).send(`
                        <html>
                            <body style="font-family: Arial, sans-serif; text-align: center; padding: 50px;">
                                <h1 style="color: red;">Authentication Failed</h1>
                                <p>Please try again.</p>
                            </body>
                        </html>
                    `);

                    if (localServer) {
                        localServer.close();
                        localServer = null;
                    }
                    reject(error);
                }
            });

            // Open browser after server starts
            shell.openExternal(authUrl);
        });

    } catch (error) {
        console.error('Login initiation error:', error);
        throw error;
    }
});

// Logout
ipcMain.handle('logout', async () => {
    if (tokenSet?.id_token) {
        const logoutUrl = openidClient.endSessionUrl({
            id_token_hint: tokenSet.id_token,
        });
        await shell.openExternal(logoutUrl);
        tokenSet = null;
        code_verifier = null;
        return { success: true };
    }
    return { success: false, message: 'No active session.' };
});