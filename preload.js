const { contextBridge, ipcRenderer } = require('electron');

// Expose protected methods that allow the renderer process to use
// the ipcRenderer without exposing the entire object
contextBridge.exposeInMainWorld('electronAPI', {
    // Authentication methods
    login: () => ipcRenderer.invoke('login'),
    logout: () => ipcRenderer.invoke('logout'),
    getSession: () => ipcRenderer.invoke('get-session'),
    getAccessToken: () => ipcRenderer.invoke('get-access-token'),
    
    // RBAC methods
    hasRole: (role) => ipcRenderer.invoke('has-role', role),
    hasAnyRole: (roles) => ipcRenderer.invoke('has-any-role', roles),
    hasAllRoles: (roles) => ipcRenderer.invoke('has-all-roles', roles),
    getRoles: () => ipcRenderer.invoke('get-roles'),
    
    // Token management
    refreshToken: () => ipcRenderer.invoke('refresh-token'),
    isTokenExpired: () => ipcRenderer.invoke('is-token-expired'),
    
    // Token refresh control
    startTokenRefresh: () => ipcRenderer.send('start-token-refresh'),
    stopTokenRefresh: () => ipcRenderer.send('stop-token-refresh'),
    
    // Keycloak Admin API
    keycloakAdmin: {
        // User Management
        getUsers: (params) => ipcRenderer.invoke('admin-get-users', params),
        getUserById: (userId) => ipcRenderer.invoke('admin-get-user', userId),
        createUser: (userData, roles) => ipcRenderer.invoke('admin-create-user', userData, roles),
        updateUser: (userId, userData, roles) => ipcRenderer.invoke('admin-update-user', userId, userData, roles),
        deleteUser: (userId) => ipcRenderer.invoke('admin-delete-user', userId),
        resetUserPassword: (userId, password, temporary) => ipcRenderer.invoke('admin-reset-password', userId, password, temporary),
        
        // Role Management
        getRoles: () => ipcRenderer.invoke('admin-get-roles'),
        getRoleByName: (roleName) => ipcRenderer.invoke('admin-get-role', roleName),
        createRole: (roleData) => ipcRenderer.invoke('admin-create-role', roleData),
        updateRole: (roleName, roleData) => ipcRenderer.invoke('admin-update-role', roleName, roleData),
        deleteRole: (roleName) => ipcRenderer.invoke('admin-delete-role', roleName),
        
        // Client Management
        getClients: () => ipcRenderer.invoke('admin-get-clients'),
        getClientById: (clientId) => ipcRenderer.invoke('admin-get-client', clientId),
        createClient: (clientData) => ipcRenderer.invoke('admin-create-client', clientData),
        updateClient: (clientId, clientData) => ipcRenderer.invoke('admin-update-client', clientId, clientData),
        deleteClient: (clientId) => ipcRenderer.invoke('admin-delete-client', clientId),
        
        // Client-User Assignment
        getClientUsers: (clientId) => ipcRenderer.invoke('admin-get-client-users', clientId),
        getClientRoles: (clientId) => ipcRenderer.invoke('admin-get-client-roles', clientId),
        createClientRole: (clientId, roleData) => ipcRenderer.invoke('admin-create-client-role', clientId, roleData),
        assignClientRoles: (userId, clientId, roles) => ipcRenderer.invoke('admin-assign-client-roles', userId, clientId, roles),
        removeClientRoles: (userId, clientId, roles) => ipcRenderer.invoke('admin-remove-client-roles', userId, clientId, roles),
        
        // Azure AD Import
        importAzureUsers: (azureConfig, users) => ipcRenderer.invoke('admin-import-azure-users', azureConfig, users),
        
        // Realm Settings
        getRealmSettings: () => ipcRenderer.invoke('admin-get-realm-settings'),
        updateRealmSettings: (realmData) => ipcRenderer.invoke('admin-update-realm-settings', realmData)
    },
    
    // Event listeners
    onAuthSuccess: (callback) => {
        ipcRenderer.on('auth-success', (event, user) => callback(user));
    },
    onAuthLogout: (callback) => {
        ipcRenderer.on('auth-logout', () => callback());
    },
    onTokenRefreshed: (callback) => {
        ipcRenderer.on('token-refreshed', (event, data) => callback(data));
    },
    onTokenRefreshFailed: (callback) => {
        ipcRenderer.on('token-refresh-failed', () => callback());
    },
    
    // Remove listeners
    removeAuthSuccessListener: () => {
        ipcRenderer.removeAllListeners('auth-success');
    },
    removeAuthLogoutListener: () => {
        ipcRenderer.removeAllListeners('auth-logout');
    },
    removeTokenRefreshedListener: () => {
        ipcRenderer.removeAllListeners('token-refreshed');
    },
    removeTokenRefreshFailedListener: () => {
        ipcRenderer.removeAllListeners('token-refresh-failed');
    }
});