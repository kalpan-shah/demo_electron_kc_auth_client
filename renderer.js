const loginView = document.getElementById('login-view');
const userView = document.getElementById('user-view');
const adminView = document.getElementById('admin-view');
const errorView = document.getElementById('error-view');
const loginBtn = document.getElementById('loginBtn');
const logoutBtn = document.getElementById('logoutBtn');
const refreshBtn = document.getElementById('refreshBtn');
const adminBtn = document.getElementById('adminBtn');
const backToDashboardBtn = document.getElementById('backToDashboardBtn');
const loginLoading = document.getElementById('loginLoading');
const accessResultDiv = document.getElementById('accessResult');
const userDetailsDiv = document.getElementById('userDetails');
const tokenStatusDiv = document.getElementById('tokenStatus');
const adminContentDiv = document.getElementById('adminContent');
const errorMessageDiv = document.getElementById('errorMessage');

// Check auth status on load
window.addEventListener('DOMContentLoaded', async () => {
    try {
        console.log('🔍 Checking authentication status...');
        const authStatus = await window.electronAPI.checkAuthStatus();
        console.log('Auth status:', authStatus);
        
        if (authStatus.isAuthenticated) {
            console.log('✅ User is authenticated, showing dashboard');
            showUserView();
            await loadUserInfo();
        } else {
            console.log('🔐 User needs to login');
            showLoginView();
        }
    } catch (error) {
        console.error('Error checking auth status:', error);
        showLoginView();
    }
});

// Login
loginBtn.addEventListener('click', async () => {
    try {
        loginLoading.style.display = 'inline-block';
        loginBtn.disabled = true;
        
        console.log('🚀 Starting login process...');
        const userInfo = await window.electronAPI.login();
        console.log('✅ Login successful, user info:', userInfo);
        
        showUserView();
        displayUserInfo(userInfo);
    } catch (error) {
        console.error('❌ Login failed:', error);
        showError('Login failed: ' + error.message);
    } finally {
        loginLoading.style.display = 'none';
        loginBtn.disabled = false;
    }
});

// Logout
logoutBtn.addEventListener('click', async () => {
    const result = await window.electronAPI.logout();
    alert(result.message);
    showLoginView();
});

// Refresh tokens
refreshBtn.addEventListener('click', async () => {
    try {
        refreshBtn.disabled = true;
        refreshBtn.innerHTML = '🔄 Refreshing...';
        
        const result = await window.electronAPI.refreshTokens();
        if (result) {
            alert('✅ Tokens refreshed successfully');
            await loadUserInfo();
        } else {
            alert('❌ Token refresh failed');
        }
    } catch (error) {
        alert('Refresh failed: ' + error.message);
    } finally {
        refreshBtn.disabled = false;
        refreshBtn.innerHTML = '🔄 Refresh Tokens';
    }
});

// Admin button
adminBtn.addEventListener('click', () => {
    console.log('👑 Admin button clicked, showing admin view');
    showAdminView();
});

// Back to dashboard
backToDashboardBtn.addEventListener('click', () => {
    console.log('← Back to dashboard clicked');
    showUserView();
});

// View management
function showLoginView() {
    console.log('Showing login view');
    loginView.classList.remove('hidden');
    userView.classList.add('hidden');
    adminView.classList.add('hidden');
    errorView.classList.add('hidden');
}

function showUserView() {
    console.log('Showing user view');
    loginView.classList.add('hidden');
    userView.classList.remove('hidden');
    adminView.classList.add('hidden');
    errorView.classList.add('hidden');
}

function showAdminView() {
    console.log('Showing admin view');
    loginView.classList.add('hidden');
    userView.classList.add('hidden');
    adminView.classList.remove('hidden');
    errorView.classList.add('hidden');
}

function showError(message) {
    console.error('Showing error:', message);
    loginView.classList.add('hidden');
    userView.classList.add('hidden');
    adminView.classList.add('hidden');
    errorView.classList.remove('hidden');
    errorMessageDiv.textContent = message;
}

// Load user info
async function loadUserInfo() {
    try {
        console.log('🔄 Loading user info...');
        const userInfo = await window.electronAPI.getUserInfo();
        console.log('User info loaded:', userInfo);
        
        if (userInfo) {
            displayUserInfo(userInfo);
        } else {
            console.warn('No user info returned');
        }
    } catch (error) {
        console.error('Error loading user info:', error);
    }
}

// Safe array join function
function safeJoin(array, separator = ', ') {
    if (!array || !Array.isArray(array)) {
        return 'None';
    }
    return array.length > 0 ? array.join(separator) : 'None';
}

// Extract roles from user info object
function extractRoles(userInfo) {
    console.log('🔍 Extracting roles from user info:', userInfo);
    
    // Extract realm roles
    const realmRoles = userInfo.realm_access?.roles || [];
    
    // Extract client roles - try different possible locations
    const clientRoles = userInfo.clientRoles || 
                       userInfo.resource_access?.['electron-app']?.roles || 
                       userInfo.resource_access?.['realm-management']?.roles || 
                       [];
    
    // Combine all roles
    const allRoles = [...realmRoles, ...clientRoles];
    
    console.log('📊 Extracted roles:', { realmRoles, clientRoles, allRoles });
    
    return {
        realmRoles,
        clientRoles,
        allRoles
    };
}

// Enhanced admin detection
function checkAdminAccess(roles) {
    if (!roles || !Array.isArray(roles)) {
        console.log('❌ No roles array provided for admin check');
        return false;
    }
    
    const adminPatterns = [
        'super-admin', 'system-admin', 'admin', 'administrator',
        'super_admin', 'system_admin', 'it-admin', 'hr-admin',
        'finance-admin', 'sales-admin', 'manager', 'superadmin'
    ];
    
    const isAdmin = roles.some(role => 
        adminPatterns.some(pattern => 
            role.toLowerCase().includes(pattern.toLowerCase())
        )
    );
    
    console.log('🔐 Admin check:', { roles, isAdmin });
    return isAdmin;
}

// Get admin level
function getAdminLevel(roles) {
    if (!roles || !Array.isArray(roles)) return 'USER';
    
    if (roles.some(role => role.toLowerCase().includes('super-admin') || role.toLowerCase().includes('superadmin'))) {
        return 'SUPER ADMIN';
    } else if (roles.some(role => role.toLowerCase().includes('system-admin'))) {
        return 'SYSTEM ADMIN';
    } else if (roles.some(role => role.toLowerCase().includes('admin'))) {
        return 'ADMINISTRATOR';
    } else if (roles.some(role => role.toLowerCase().includes('manager'))) {
        return 'MANAGER';
    }
    return 'USER';
}

// Display user information
function displayUserInfo(userInfo) {
    console.log('🎨 Displaying user info:', userInfo);
    
    // Extract roles from the user info object
    const { realmRoles, clientRoles, allRoles } = extractRoles(userInfo);
    
    // Safe checks for all properties
    const name = userInfo.name || 'N/A';
    const email = userInfo.email || 'N/A';
    const username = userInfo.preferred_username || 'N/A';
    const department = userInfo.department || 'Not specified';
    
    // Enhanced admin detection
    const isAdmin = checkAdminAccess(allRoles);
    const adminLevel = getAdminLevel(allRoles);
    
    console.log('👑 Admin status:', { isAdmin, adminLevel, allRoles });

    // Access result - Different styling for admin vs user
    accessResultDiv.innerHTML = `
        <div class="emoji pulse">${isAdmin ? '👑' : '👤'}</div>
        <div class="access-card ${isAdmin ? 'access-granted' : ''}">
            <div class="access-level" style="color: ${isAdmin ? '#27ae60' : '#3498db'};">
                ${isAdmin ? adminLevel : 'USER'} ACCESS
                <span class="status-badge ${isAdmin ? 'status-valid' : 'status-valid'}">
                    ${isAdmin ? adminLevel : 'USER'}
                </span>
            </div>
            <div class="access-message">
                ${isAdmin ? 
                    `🎉 Welcome ${adminLevel}! You have administrative privileges.` : 
                    '👋 Welcome! You have standard user access.'
                }
            </div>
            ${isAdmin ? `
                <div style="margin-top: 15px; padding: 10px; background: #d4edda; border-radius: 5px; border-left: 4px solid #28a745;">
                    <strong>🛡️ Admin Privileges:</strong> 
                    User Management • Role Management • System Access
                </div>
            ` : ''}
        </div>
    `;

    // User details
    userDetailsDiv.innerHTML = `
        <h3>👤 User Information</h3>
        <p><strong>Name:</strong> ${name}</p>
        <p><strong>Email:</strong> ${email}</p>
        <p><strong>Username:</strong> ${username}</p>
        <p><strong>Department:</strong> ${department}</p>
        <p><strong>Realm Roles:</strong> ${safeJoin(realmRoles)}</p>
        <p><strong>Client Roles:</strong> ${safeJoin(clientRoles)}</p>
        <p><strong>All Roles:</strong> ${safeJoin(allRoles)}</p>
        <p><strong>Admin Level:</strong> <span style="color: ${isAdmin ? '#27ae60' : '#666'}; font-weight: bold;">${adminLevel}</span></p>
    `;

    // Show/hide admin button
    console.log('🔄 Setting admin button visibility:', isAdmin);
    if (isAdmin) {
        adminBtn.style.display = 'inline-block';
        adminBtn.style.visibility = 'visible';
        console.log('✅ Admin button should be visible now');
    } else {
        adminBtn.style.display = 'none';
        console.log('❌ Admin button hidden - user is not admin');
    }

    // Update token status
    updateTokenStatus();
}

// Update token information
async function updateTokenStatus() {
    try {
        const tokenStatus = await window.electronAPI.getTokenStatus();
        
        let statusHtml = '<h3>🔐 Token Information</h3>';
        
        if (tokenStatus && tokenStatus.hasTokens) {
            statusHtml += `
                <p><strong>Status:</strong> <span class="status-badge ${tokenStatus.isValid ? 'status-valid' : 'status-invalid'}">${tokenStatus.isValid ? 'Valid' : 'Expired'}</span></p>
                <p><strong>Expires:</strong> ${tokenStatus.expiresAt ? tokenStatus.expiresAt.toLocaleString() : 'Unknown'}</p>
                <p><strong>Refresh Token:</strong> ${tokenStatus.refreshAvailable ? 'Available' : 'Not available'}</p>
                <p><strong>Message:</strong> ${tokenStatus.message || 'No message'}</p>
            `;
        } else {
            statusHtml += '<p>No active tokens</p>';
        }
        
        tokenStatusDiv.innerHTML = statusHtml;
    } catch (error) {
        console.error('Error updating token status:', error);
        tokenStatusDiv.innerHTML = '<p>Error loading token information</p>';
    }
}

// Admin functions
async function showUserList() {
    try {
        const userInfo = await window.electronAPI.getUserInfo();
        if (!userInfo) {
            adminContentDiv.innerHTML = '<p>Error: No user information available</p>';
            return;
        }

        const { realmRoles, clientRoles, allRoles } = extractRoles(userInfo);
        const isAdmin = checkAdminAccess(allRoles);
        const adminLevel = getAdminLevel(allRoles);

        adminContentDiv.innerHTML = `
            <div class="user-info">
                <h3>📋 User Management</h3>
                <p><strong>Admin Access:</strong> You can manage users in the system</p>
                
                <div style="margin-top: 15px; padding: 15px; background: white; border-radius: 8px; border: 2px solid #3498db;">
                    <h4 style="color: #2c3e50; margin-bottom: 15px;">👥 Current User Session</h4>
                    <div style="display: flex; flex-direction: column; gap: 10px;">
                        <div style="padding: 8px; background: #f8f9fa; border-radius: 5px;">
                            <div class="info-label">Username</div>
                            <div class="info-value">${userInfo.preferred_username || 'N/A'}</div>
                        </div>
                        <div style="padding: 8px; background: #f8f9fa; border-radius: 5px;">
                            <div class="info-label">Email</div>
                            <div class="info-value">${userInfo.email || 'N/A'}</div>
                        </div>
                        <div style="padding: 8px; background: #f8f9fa; border-radius: 5px;">
                            <div class="info-label">Admin Level</div>
                            <div class="info-value" style="color: #27ae60; font-weight: bold;">${adminLevel}</div>
                        </div>
                        <div style="padding: 8px; background: #f8f9fa; border-radius: 5px;">
                            <div class="info-label">Department</div>
                            <div class="info-value">${userInfo.department || 'Not specified'}</div>
                        </div>
                    </div>
                </div>

                <div style="margin-top: 20px; padding: 15px; background: #e8f4fc; border-radius: 8px;">
                    <h4 style="color: #2c3e50; margin-bottom: 10px;">🛠️ Available Actions</h4>
                    <div style="display: flex; gap: 10px; flex-wrap: wrap;">
                        <button class="btn" style="background: #27ae60; padding: 10px 15px; font-size: 0.9em;">➕ Add User</button>
                        <button class="btn" style="background: #3498db; padding: 10px 15px; font-size: 0.9em;">✏️ Edit Roles</button>
                        <button class="btn" style="background: #e74c3c; padding: 10px 15px; font-size: 0.9em;">🚫 Deactivate User</button>
                    </div>
                </div>
            </div>
        `;
    } catch (error) {
        console.error('Error showing user list:', error);
        adminContentDiv.innerHTML = '<p>Error loading user information</p>';
    }
}

async function showRoleList() {
    try {
        const userInfo = await window.electronAPI.getUserInfo();
        if (!userInfo) {
            adminContentDiv.innerHTML = '<p>Error: No user information available</p>';
            return;
        }

        const { realmRoles, clientRoles, allRoles } = extractRoles(userInfo);
        
        adminContentDiv.innerHTML = `
            <div class="user-info">
                <h3>🎭 Role Management</h3>
                <p><strong>Available roles from your Keycloak realm:</strong></p>
                
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-top: 15px;">
                    <div style="padding: 15px; background: white; border-radius: 8px; border: 2px solid #3498db;">
                        <h4 style="color: #2c3e50; margin-bottom: 10px;">🏛️ Realm Roles</h4>
                        <div style="max-height: 200px; overflow-y: auto;">
                            ${realmRoles.length > 0 ? 
                                realmRoles.map(role => `
                                    <div style="padding: 8px; margin: 5px 0; background: #f8f9fa; border-radius: 5px; border-left: 4px solid #3498db;">
                                        ${role}
                                    </div>
                                `).join('') : 
                                '<div style="padding: 10px; text-align: center; color: #666;">No realm roles assigned</div>'
                            }
                        </div>
                    </div>
                    
                    <div style="padding: 15px; background: white; border-radius: 8px; border: 2px solid #2ecc71;">
                        <h4 style="color: #2c3e50; margin-bottom: 10px;">📱 Client Roles</h4>
                        <div style="max-height: 200px; overflow-y: auto;">
                            ${clientRoles.length > 0 ? 
                                clientRoles.map(role => `
                                    <div style="padding: 8px; margin: 5px 0; background: #f8f9fa; border-radius: 5px; border-left: 4px solid #2ecc71;">
                                        ${role}
                                    </div>
                                `).join('') : 
                                '<div style="padding: 10px; text-align: center; color: #666;">No client roles assigned</div>'
                            }
                        </div>
                    </div>
                </div>

                <div style="margin-top: 20px; padding: 15px; background: #fff3cd; border-radius: 8px;">
                    <h4 style="color: #2c3e50; margin-bottom: 10px;">📊 Role Statistics</h4>
                    <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px;">
                        <div style="text-align: center; padding: 10px; background: white; border-radius: 5px;">
                            <div style="font-size: 1.5em; font-weight: bold; color: #3498db;">${realmRoles.length}</div>
                            <div style="font-size: 0.8em; color: #666;">Realm Roles</div>
                        </div>
                        <div style="text-align: center; padding: 10px; background: white; border-radius: 5px;">
                            <div style="font-size: 1.5em; font-weight: bold; color: #2ecc71;">${clientRoles.length}</div>
                            <div style="font-size: 0.8em; color: #666;">Client Roles</div>
                        </div>
                        <div style="text-align: center; padding: 10px; background: white; border-radius: 5px;">
                            <div style="font-size: 1.5em; font-weight: bold; color: #9b59b6;">${allRoles.length}</div>
                            <div style="font-size: 0.8em; color: #666;">Total Roles</div>
                        </div>
                    </div>
                </div>
            </div>
        `;
    } catch (error) {
        console.error('Error showing role list:', error);
        adminContentDiv.innerHTML = '<p>Error loading role information</p>';
    }
}