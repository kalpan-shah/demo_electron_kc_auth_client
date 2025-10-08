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
        const authStatus = await window.electronAPI.checkAuthStatus();
        if (authStatus.isAuthenticated) {
            showUserView();
            await loadUserInfo();
        } else {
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
        
        const userInfo = await window.electronAPI.login();
        showUserView();
        displayUserInfo(userInfo);
    } catch (error) {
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
    showAdminView();
});

// Back to dashboard
backToDashboardBtn.addEventListener('click', () => {
    showUserView();
});

// View management
function showLoginView() {
    loginView.classList.remove('hidden');
    userView.classList.add('hidden');
    adminView.classList.add('hidden');
    errorView.classList.add('hidden');
}

function showUserView() {
    loginView.classList.add('hidden');
    userView.classList.remove('hidden');
    adminView.classList.add('hidden');
    errorView.classList.add('hidden');
}

function showAdminView() {
    loginView.classList.add('hidden');
    userView.classList.add('hidden');
    adminView.classList.remove('hidden');
    errorView.classList.add('hidden');
}

function showError(message) {
    loginView.classList.add('hidden');
    userView.classList.add('hidden');
    adminView.classList.add('hidden');
    errorView.classList.remove('hidden');
    errorMessageDiv.textContent = message;
}

// Load user info
async function loadUserInfo() {
    try {
        const userInfo = await window.electronAPI.getUserInfo();
        if (userInfo) {
            displayUserInfo(userInfo);
        }
    } catch (error) {
        console.error('Error loading user info:', error);
    }
}

// Display user information
function displayUserInfo(userInfo) {
    const isAdmin = userInfo.isAdmin;
    
    // Access result
    accessResultDiv.innerHTML = `
        <div class="emoji pulse">${isAdmin ? '👑' : '👤'}</div>
        <div class="access-card ${isAdmin ? 'access-granted' : ''}">
            <div class="access-level" style="color: ${isAdmin ? '#27ae60' : '#3498db'};">
                ${isAdmin ? 'ADMIN' : 'USER'} ACCESS
                <span class="status-badge ${isAdmin ? 'status-valid' : 'status-valid'}">
                    ${isAdmin ? 'ADMIN' : 'USER'}
                </span>
            </div>
            <div class="access-message">
                ${isAdmin ? 
                    '🎉 Welcome Admin! You have administrative privileges.' : 
                    '👋 Welcome! You have standard user access.'
                }
            </div>
        </div>
    `;

    // User details
    userDetailsDiv.innerHTML = `
        <h3>👤 User Information</h3>
        <p><strong>Name:</strong> ${userInfo.name || 'N/A'}</p>
        <p><strong>Email:</strong> ${userInfo.email || 'N/A'}</p>
        <p><strong>Username:</strong> ${userInfo.preferred_username || 'N/A'}</p>
        <p><strong>Department:</strong> ${userInfo.department}</p>
        <p><strong>Roles:</strong> ${userInfo.allRoles.join(', ') || 'None'}</p>
    `;

    // Show/hide admin button
    adminBtn.style.display = isAdmin ? 'inline-block' : 'none';

    // Update token status
    updateTokenStatus();
}

// Update token information
async function updateTokenStatus() {
    try {
        const tokenStatus = await window.electronAPI.getTokenStatus();
        
        let statusHtml = '<h3>🔐 Token Information</h3>';
        
        if (tokenStatus.hasTokens) {
            statusHtml += `
                <p><strong>Status:</strong> <span class="status-badge ${tokenStatus.isValid ? 'status-valid' : 'status-invalid'}">${tokenStatus.isValid ? 'Valid' : 'Expired'}</span></p>
                <p><strong>Expires:</strong> ${tokenStatus.expiresAt ? tokenStatus.expiresAt.toLocaleString() : 'Unknown'}</p>
                <p><strong>Refresh Token:</strong> ${tokenStatus.refreshAvailable ? 'Available' : 'Not available'}</p>
                <p><strong>Message:</strong> ${tokenStatus.message}</p>
            `;
        } else {
            statusHtml += '<p>No active tokens</p>';
        }
        
        tokenStatusDiv.innerHTML = statusHtml;
    } catch (error) {
        tokenStatusDiv.innerHTML = '<p>Error loading token information</p>';
    }
}

// Admin functions
async function showUserList() {
    try {
        const userInfo = await window.electronAPI.getUserInfo();
        adminContentDiv.innerHTML = `
            <div class="user-info">
                <h3>📋 Available Users (from your realm)</h3>
                <p><strong>Your access level allows viewing users in the realm.</strong></p>
                <p>In a real application, this would fetch the actual user list from Keycloak.</p>
                <div style="margin-top: 15px; padding: 10px; background: white; border-radius: 5px;">
                    <p><strong>Sample Users (based on your realm):</strong></p>
                    <ul style="text-align: left; margin: 10px 0;">
                        <li>Users with roles: ${userInfo.allRoles.join(', ') || 'None'}</li>
                        <li>Realm: techcorp</li>
                        <li>Client: ${process.env.CLIENT_ID || 'electron-app'}</li>
                    </ul>
                </div>
            </div>
        `;
    } catch (error) {
        adminContentDiv.innerHTML = '<p>Error loading user information</p>';
    }
}

async function showRoleList() {
    try {
        const userInfo = await window.electronAPI.getUserInfo();
        adminContentDiv.innerHTML = `
            <div class="user-info">
                <h3>🎭 Available Roles</h3>
                <p><strong>Realm Roles:</strong></p>
                <ul style="text-align: left; margin: 10px 0;">
                    ${userInfo.realmRoles.map(role => `<li>${role}</li>`).join('') || '<li>No realm roles</li>'}
                </ul>
                <p><strong>Client Roles:</strong></p>
                <ul style="text-align: left; margin: 10px 0;">
                    ${userInfo.clientRoles.map(role => `<li>${role}</li>`).join('') || '<li>No client roles</li>'}
                </ul>
                <p><strong>All Roles:</strong> ${userInfo.allRoles.join(', ') || 'None'}</p>
            </div>
        `;
    } catch (error) {
        adminContentDiv.innerHTML = '<p>Error loading role information</p>';
    }
}