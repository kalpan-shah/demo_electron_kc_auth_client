// --- dependencies ---

const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const { Issuer, generators } = require('openid-client')

require('dotenv').config();

// --- Keycloak Config ---

const keycloakConfig = {
    issuer: process.env.KC_URL,
    client_id: process.env.CLIENT_ID,
    redirect_uri: process.env.REDIRECT_URI, // should be myapp://callback
    scope: 'openid profile email'
};

let openidClient = null;
let tokenSet = null;
let mainWindow = null;
let code_verifier = null; // Store this for the callback

// === CRITICAL: Make this a single instance app ===
const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
    app.quit();
} else {
    // Handle second instance attempts
    app.on('second-instance', (event, commandLine, workingDirectory) => {
        // Someone tried to run a second instance, focus our window instead
        if (mainWindow) {
            if (mainWindow.isMinimized()) mainWindow.restore();
            mainWindow.focus();
        }

        // Handle protocol URL from second instance
        const url = commandLine.find(arg => arg.startsWith('myapp://'));
        if (url) {
            handleProtocolCallback(url);
        }
    });

    // === Register custom protocol ===
    // For development, you might need to specify the executable path
    if (process.env.NODE_ENV === 'development') {
        // In development, point to electron executable
        app.setAsDefaultProtocolClient('myapp', process.execPath, [path.resolve(process.argv[1])]);
    } else {
        // In production
        app.setAsDefaultProtocolClient('myapp');
    }

    // Main Window - Main Process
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
        // mainWindow.webContents.openDevTools(); // Uncomment for debugging

        return mainWindow;
    };

    app.whenReady().then(async () => {
        // Discover Keycloak's endpoints
        console.log('Discovered Keycloak issuer:', keycloakConfig.issuer);
        const keycloakIssuer = await Issuer.discover(keycloakConfig.issuer);

        // Initialize the client
        openidClient = new keycloakIssuer.Client({
            client_id: keycloakConfig.client_id,
            redirect_uris: [keycloakConfig.redirect_uri],
            response_types: ['code'],
            token_endpoint_auth_method: 'none', // Required for public clients
        });

        createMainWindow();

        app.on('activate', () => {
            if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
        });

        // Handle protocol on app launch (if app was closed)
        const argv = process.argv;
        const protocolUrl = argv.find(arg => arg.startsWith('myapp://'));
        if (protocolUrl) {
            handleProtocolCallback(protocolUrl);
        }
    });

    // === Handle protocol URLs ===
    // For macOS
    app.on('open-url', (event, url) => {
        event.preventDefault();
        handleProtocolCallback(url);
    });

    // For Windows/Linux (handled in second-instance and app.whenReady)
}

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});

// === Protocol Callback Handler ===
async function handleProtocolCallback(url) {
    console.log('Received protocol callback:', url);

    if (!url.startsWith('myapp://callback')) {
        return;
    }

    if (!code_verifier) {
        console.error('No code_verifier found. Authentication flow may have been interrupted.');
        return;
    }

    try {
        // Parse the URL to extract parameters
        const urlObj = new URL(url);
        const params = Object.fromEntries(urlObj.searchParams);

        console.log('Callback params:', params);

        // Exchange code for tokens
        tokenSet = await openidClient.callback(
            keycloakConfig.redirect_uri,
            params,
            { code_verifier }
        );

        // Get user info
        const userInfo = await openidClient.userinfo(tokenSet.access_token);
        console.log('Authentication successful:', userInfo);

        // Clear the code_verifier
        code_verifier = null;

        // Notify the renderer process
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('auth-success', userInfo);

            // Bring window to front
            if (mainWindow.isMinimized()) mainWindow.restore();
            mainWindow.focus();
        }

    } catch (error) {
        console.error('Authentication callback error:', error);
        code_verifier = null; // Clear on error

        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('auth-error', error.message);
        }
    }
}

// --- Authentication Flow ---

// 1. Start Login
ipcMain.handle('login', async () => {
    try {
        code_verifier = generators.codeVerifier();
        const code_challenge = generators.codeChallenge(code_verifier);

        const authUrl = openidClient.authorizationUrl({
            scope: keycloakConfig.scope,
            code_challenge,
            code_challenge_method: 'S256',
        });

        console.log('Opening auth URL:', authUrl);

        // Open the authorization URL in the user's default browser
        await shell.openExternal(authUrl);

        return { success: true, message: 'Browser opened for authentication' };

    } catch (error) {
        console.error('Login initiation error:', error);
        throw error;
    }
});

// 3. Logout
ipcMain.handle('logout', async () => {
    if (tokenSet?.id_token) {
        const logoutUrl = openidClient.endSessionUrl({
            id_token_hint: tokenSet.id_token,
        });
        await shell.openExternal(logoutUrl);
        tokenSet = null; // Clear local tokens
        code_verifier = null; // Clear code verifier
        return { success: true };
    }
    return { success: false, message: 'No active session.' };
});