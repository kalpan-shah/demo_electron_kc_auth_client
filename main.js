// --- dependencies ---
const { AuthAPI } = require('sphere-vault-auth');
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const KeycloakAdminAPI = require('./keycloak-admin-api');

require('dotenv').config();

let auth = null;
let mainWindow = null;
let keycloakAdmin = null;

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
            width: 1200,
            height: 800,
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
        
        // Initialize Keycloak Admin API
        keycloakAdmin = new KeycloakAdminAPI({
            baseUrl: process.env.KC_BASE_URL,
            targetRealm: process.env.ADMIN_TARGET_REALM || process.env.REALM_NAME || 'Glide-Multi'
        });
        
        createMainWindow();

        app.on('activate', () => {
            if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
        });
    });
}

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});

// ============================================
// IPC Handlers for Authentication and RBAC
// ============================================

// Login handler
ipcMain.handle('login', async () => {
    try {
        const userWithRoles = await auth.login();
        console.log("Login response:", userWithRoles);
        
        // Focus main window
        if (mainWindow) {
            if (mainWindow.isMinimized()) mainWindow.restore();
            mainWindow.focus();
            mainWindow.webContents.send('auth-success', userWithRoles);
        }
        
        return {
            success: true,
            user: userWithRoles
        };
    } catch (error) {
        console.error('Login error:', error);
        return {
            success: false,
            error: error.message
        };
    }
});

// Logout handler
ipcMain.handle('logout', async () => {
    try {
        const result = await auth.logout();
        
        if (mainWindow) {
            mainWindow.webContents.send('auth-logout');
        }
        
        return result;
    } catch (error) {
        console.error('Logout error:', error);
        return {
            success: false,
            error: error.message
        };
    }
});

// Get current session
ipcMain.handle('get-session', async () => {
    try {
        const session = auth.getSession();
        return {
            success: true,
            session: session
        };
    } catch (error) {
        return {
            success: false,
            session: null
        };
    }
});

// Check if user has specific role
ipcMain.handle('has-role', async (event, role) => {
    return auth.hasRole(role);
});

// Check if user has any of the roles
ipcMain.handle('has-any-role', async (event, roles) => {
    return auth.hasAnyRole(roles);
});

// Check if user has all roles
ipcMain.handle('has-all-roles', async (event, roles) => {
    return auth.hasAllRoles(roles);
});

// Get all user roles
ipcMain.handle('get-roles', async () => {
    return auth.getRoles();
});

// Refresh token
ipcMain.handle('refresh-token', async () => {
    try {
        const result = await auth.refreshToken();
        return {
            success: true,
            roles: result.roles
        };
    } catch (error) {
        console.error('Token refresh error:', error);
        return {
            success: false,
            error: error.message
        };
    }
});

// Check if token is expired
ipcMain.handle('is-token-expired', async () => {
    return auth.isTokenExpired();
});

// Get access token (for API calls)
ipcMain.handle('get-access-token', async () => {
    return auth.getAccessToken();
});

// ============================================
// Keycloak Admin API Handlers
// ============================================

// Middleware to check admin access and set token
async function ensureAdminAccess() {
    const accessToken = auth.getAccessToken();
    if (!accessToken) {
        throw new Error('Not authenticated');
    }
    
    if (!auth.hasRole('admin')) {
        throw new Error('Admin access required');
    }
    
    keycloakAdmin.setAccessToken(accessToken);
    return true;
}

// User Management Handlers
ipcMain.handle('admin-get-users', async (event, params) => {
    try {
        await ensureAdminAccess();
        return await keycloakAdmin.getUsers(params);
    } catch (error) {
        console.error('Admin API Error:', error);
        throw error;
    }
});

ipcMain.handle('admin-get-user', async (event, userId) => {
    try {
        await ensureAdminAccess();
        return await keycloakAdmin.getUserById(userId);
    } catch (error) {
        console.error('Admin API Error:', error);
        throw error;
    }
});

ipcMain.handle('admin-create-user', async (event, userData, roles) => {
    try {
        await ensureAdminAccess();
        return await keycloakAdmin.createUser(userData, roles);
    } catch (error) {
        console.error('Admin API Error:', error);
        throw error;
    }
});

ipcMain.handle('admin-update-user', async (event, userId, userData, roles) => {
    try {
        await ensureAdminAccess();
        return await keycloakAdmin.updateUser(userId, userData, roles);
    } catch (error) {
        console.error('Admin API Error:', error);
        throw error;
    }
});

ipcMain.handle('admin-delete-user', async (event, userId) => {
    try {
        await ensureAdminAccess();
        return await keycloakAdmin.deleteUser(userId);
    } catch (error) {
        console.error('Admin API Error:', error);
        throw error;
    }
});

ipcMain.handle('admin-reset-password', async (event, userId, password, temporary) => {
    try {
        await ensureAdminAccess();
        return await keycloakAdmin.resetUserPassword(userId, password, temporary);
    } catch (error) {
        console.error('Admin API Error:', error);
        throw error;
    }
});

// Role Management Handlers
ipcMain.handle('admin-get-roles', async () => {
    try {
        await ensureAdminAccess();
        return await keycloakAdmin.getRoles();
    } catch (error) {
        console.error('Admin API Error:', error);
        throw error;
    }
});

ipcMain.handle('admin-get-role', async (event, roleName) => {
    try {
        await ensureAdminAccess();
        return await keycloakAdmin.getRoleByName(roleName);
    } catch (error) {
        console.error('Admin API Error:', error);
        throw error;
    }
});

ipcMain.handle('admin-create-role', async (event, roleData) => {
    try {
        await ensureAdminAccess();
        return await keycloakAdmin.createRole(roleData);
    } catch (error) {
        console.error('Admin API Error:', error);
        throw error;
    }
});

ipcMain.handle('admin-update-role', async (event, roleName, roleData) => {
    try {
        await ensureAdminAccess();
        return await keycloakAdmin.updateRole(roleName, roleData);
    } catch (error) {
        console.error('Admin API Error:', error);
        throw error;
    }
});

ipcMain.handle('admin-delete-role', async (event, roleName) => {
    try {
        await ensureAdminAccess();
        return await keycloakAdmin.deleteRole(roleName);
    } catch (error) {
        console.error('Admin API Error:', error);
        throw error;
    }
});

// Client Management Handlers
ipcMain.handle('admin-get-clients', async () => {
    try {
        await ensureAdminAccess();
        return await keycloakAdmin.getClients();
    } catch (error) {
        console.error('Admin API Error:', error);
        throw error;
    }
});

ipcMain.handle('admin-get-client', async (event, clientId) => {
    try {
        await ensureAdminAccess();
        return await keycloakAdmin.getClientById(clientId);
    } catch (error) {
        console.error('Admin API Error:', error);
        throw error;
    }
});

ipcMain.handle('admin-create-client', async (event, clientData) => {
    try {
        await ensureAdminAccess();
        return await keycloakAdmin.createClient(clientData);
    } catch (error) {
        console.error('Admin API Error:', error);
        throw error;
    }
});

ipcMain.handle('admin-update-client', async (event, clientId, clientData) => {
    try {
        await ensureAdminAccess();
        return await keycloakAdmin.updateClient(clientId, clientData);
    } catch (error) {
        console.error('Admin API Error:', error);
        throw error;
    }
});

ipcMain.handle('admin-delete-client', async (event, clientId) => {
    try {
        await ensureAdminAccess();
        return await keycloakAdmin.deleteClient(clientId);
    } catch (error) {
        console.error('Admin API Error:', error);
        throw error;
    }
});

// Client-User Assignment Handlers
ipcMain.handle('admin-get-client-users', async (event, clientId) => {
    try {
        await ensureAdminAccess();
        return await keycloakAdmin.getClientUsers(clientId);
    } catch (error) {
        console.error('Admin API Error:', error);
        throw error;
    }
});

ipcMain.handle('admin-get-client-roles', async (event, clientId) => {
    try {
        await ensureAdminAccess();
        return await keycloakAdmin.getClientRoles(clientId);
    } catch (error) {
        console.error('Admin API Error:', error);
        throw error;
    }
});

ipcMain.handle('admin-create-client-role', async (event, clientId, roleData) => {
    try {
        await ensureAdminAccess();
        return await keycloakAdmin.createClientRole(clientId, roleData);
    } catch (error) {
        console.error('Admin API Error:', error);
        throw error;
    }
});

ipcMain.handle('admin-assign-client-roles', async (event, userId, clientId, roles) => {
    try {
        await ensureAdminAccess();
        return await keycloakAdmin.assignClientRolesToUser(userId, clientId, roles);
    } catch (error) {
        console.error('Admin API Error:', error);
        throw error;
    }
});

ipcMain.handle('admin-remove-client-roles', async (event, userId, clientId, roles) => {
    try {
        await ensureAdminAccess();
        return await keycloakAdmin.removeClientRolesFromUser(userId, clientId, roles);
    } catch (error) {
        console.error('Admin API Error:', error);
        throw error;
    }
});

// Azure AD Import Handler
ipcMain.handle('admin-import-azure-users', async (event, azureConfig, users) => {
    try {
        await ensureAdminAccess();
        return await keycloakAdmin.importFromAzureAD(azureConfig, users);
    } catch (error) {
        console.error('Admin API Error:', error);
        throw error;
    }
});

// Application Management Handlers (Removed - using clients instead)
// Applications are now managed as Clients in Keycloak

// Realm Settings Handlers
ipcMain.handle('admin-get-realm-settings', async () => {
    try {
        await ensureAdminAccess();
        return await keycloakAdmin.getRealmSettings();
    } catch (error) {
        console.error('Admin API Error:', error);
        throw error;
    }
});

ipcMain.handle('admin-update-realm-settings', async (event, realmData) => {
    try {
        await ensureAdminAccess();
        return await keycloakAdmin.updateRealmSettings(realmData);
    } catch (error) {
        console.error('Admin API Error:', error);
        throw error;
    }
});

// Setup token refresh timer
let tokenRefreshInterval = null;

const setupTokenRefresh = () => {
    // Clear existing interval if any
    if (tokenRefreshInterval) {
        clearInterval(tokenRefreshInterval);
    }
    
    // Check token expiry every 5 minutes
    tokenRefreshInterval = setInterval(async () => {
        if (auth.isTokenExpired(300)) { // 5 minutes buffer
            try {
                console.log('Token expiring soon, refreshing...');
                await auth.refreshToken();
                
                // Notify renderer process
                if (mainWindow) {
                    mainWindow.webContents.send('token-refreshed', {
                        roles: auth.getRoles()
                    });
                }
            } catch (error) {
                console.error('Auto token refresh failed:', error);
                
                // Notify renderer to re-authenticate
                if (mainWindow) {
                    mainWindow.webContents.send('token-refresh-failed');
                }
            }
        }
    }, 5 * 60 * 1000); // Check every 5 minutes
};

// Start token refresh after successful login
ipcMain.on('start-token-refresh', () => {
    setupTokenRefresh();
});

// Stop token refresh on logout
ipcMain.on('stop-token-refresh', () => {
    if (tokenRefreshInterval) {
        clearInterval(tokenRefreshInterval);
        tokenRefreshInterval = null;
    }
});

// Clean up on app quit
app.on('before-quit', () => {
    if (tokenRefreshInterval) {
        clearInterval(tokenRefreshInterval);
    }
});