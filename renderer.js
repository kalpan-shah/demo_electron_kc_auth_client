// Application state
let currentUser = null;
let userRoles = [];

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
    console.log('App initialized');
    
    // Check if already logged in
    try {
        const sessionResult = await window.electronAPI.getSession();
        if (sessionResult.success && sessionResult.session) {
            handleAuthSuccess(sessionResult.session.userInfo);
        }
    } catch (error) {
        console.log('No active session');
    }

    // Setup event listeners
    setupEventListeners();
});

function setupEventListeners() {
    // Login button
    const loginBtn = document.getElementById('loginBtn');
    const logoutBtn = document.getElementById('logoutBtn');

    if (loginBtn) {
        loginBtn.addEventListener('click', async () => {
            try {
                loginBtn.disabled = true;
                loginBtn.textContent = 'Logging in...';
                
                const result = await window.electronAPI.login();
                
                if (result.success) {
                    // handleAuthSuccess will be called via the event listener
                    console.log('Login successful');
                } else {
                    alert('Login failed: ' + result.error);
                    loginBtn.disabled = false;
                    loginBtn.textContent = 'Login with Keycloak';
                }
            } catch (error) {
                console.error('Login error:', error);
                alert('Login error: ' + error.message);
                loginBtn.disabled = false;
                loginBtn.textContent = 'Login with Keycloak';
            }
        });
    }

    if (logoutBtn) {
        logoutBtn.addEventListener('click', async () => {
            try {
                await window.electronAPI.logout();
                window.electronAPI.stopTokenRefresh();
                handleLogout();
            } catch (error) {
                console.error('Logout error:', error);
            }
        });
    }

    // Auth success event
    window.electronAPI.onAuthSuccess((user) => {
        console.log('Auth success event received:', user);
        handleAuthSuccess(user);
    });

    // Auth logout event
    window.electronAPI.onAuthLogout(() => {
        handleLogout();
    });

    // Token refreshed event
    window.electronAPI.onTokenRefreshed((data) => {
        console.log('Token refreshed, roles updated:', data.roles);
        userRoles = data.roles;
        updateRolesDisplay();
    });

    // Token refresh failed event
    window.electronAPI.onTokenRefreshFailed(() => {
        alert('Session expired. Please login again.');
        handleLogout();
    });
}

async function handleAuthSuccess(user) {
    console.log('Handling auth success for user:', user);
    currentUser = user;
    
    // Get roles
    userRoles = user.roles || await window.electronAPI.getRoles();
    console.log('User roles:', userRoles);
    
    // Update UI
    const loginBtn = document.getElementById('loginBtn');
    const logoutBtn = document.getElementById('logoutBtn');
    const adminDashboardBtn = document.getElementById('adminDashboardBtn');
    
    if (loginBtn) loginBtn.style.display = 'none';
    if (logoutBtn) logoutBtn.style.display = 'inline-block';
    
    // Show admin dashboard button if user has admin role
    if (adminDashboardBtn && userRoles.includes('admin')) {
        adminDashboardBtn.style.display = 'inline-block';
        adminDashboardBtn.onclick = () => {
            window.location.href = 'admin-dashboard.html';
        };
    }
    
    // Show user info
    const userInfoEl = document.getElementById('userInfo');
    if (userInfoEl) userInfoEl.classList.add('active');
    const userNameEl = document.getElementById('userName');
    const userEmailEl = document.getElementById('userEmail');
    if (userNameEl) userNameEl.textContent = user.name || user.preferred_username || 'N/A';
    if (userEmailEl) userEmailEl.textContent = user.email || 'N/A';
    
    // Display roles
    updateRolesDisplay();
    
    // Show/hide sections based on roles
    await updateUIBasedOnRoles();
    
    // Start token refresh
    window.electronAPI.startTokenRefresh();
}

function updateRolesDisplay() {
    const rolesContainer = document.getElementById('userRoles');
    if (!rolesContainer) return;
    rolesContainer.innerHTML = '';
    
    if (!userRoles || userRoles.length === 0) {
        rolesContainer.innerHTML = '<span style="color: #999;">No roles assigned</span>';
    } else {
        userRoles.forEach(role => {
            const badge = document.createElement('span');
            badge.className = 'role-badge';
            badge.textContent = role;
            rolesContainer.appendChild(badge);
        });
    }
}

async function updateUIBasedOnRoles() {
    // Hide all sections first
    const adminSection = document.getElementById('adminSection');
    const managerSection = document.getElementById('managerSection');
    const userSection = document.getElementById('userSection');
    const viewerSection = document.getElementById('viewerSection');
    const accessDenied = document.getElementById('accessDenied');

    if (adminSection) adminSection.classList.remove('active');
    if (managerSection) managerSection.classList.remove('active');
    if (userSection) userSection.classList.remove('active');
    if (viewerSection) viewerSection.classList.remove('active');
    if (accessDenied) accessDenied.style.display = 'none';
    
    let hasAccess = false;
    
    // Show sections based on roles
    if (await window.electronAPI.hasRole('admin')) {
        if (adminSection) adminSection.classList.add('active');
        hasAccess = true;
    }
    
    if (await window.electronAPI.hasRole('manager')) {
        if (managerSection) managerSection.classList.add('active');
        hasAccess = true;
    }
    
    if (await window.electronAPI.hasRole('user')) {
        if (userSection) userSection.classList.add('active');
        hasAccess = true;
    }
    
    if (await window.electronAPI.hasRole('viewer')) {
        if (viewerSection) viewerSection.classList.add('active');
        hasAccess = true;
    }
    
    // Show access denied if no roles
    if (!hasAccess && accessDenied) {
        accessDenied.style.display = 'block';
    }
}

function handleLogout() {
    currentUser = null;
    userRoles = [];
    
    // Update UI
    const loginBtn = document.getElementById('loginBtn');
    const logoutBtn = document.getElementById('logoutBtn');
    const adminDashboardBtn = document.getElementById('adminDashboardBtn');
    
    if (loginBtn) {
        loginBtn.style.display = 'inline-block';
        loginBtn.disabled = false;
        loginBtn.textContent = 'Login with Keycloak';
    }
    if (logoutBtn) logoutBtn.style.display = 'none';
    if (adminDashboardBtn) adminDashboardBtn.style.display = 'none';
    
    // Hide user info and sections
    const userInfoEl = document.getElementById('userInfo');
    if (userInfoEl) userInfoEl.classList.remove('active');
    const adminSection = document.getElementById('adminSection');
    const managerSection = document.getElementById('managerSection');
    const userSection = document.getElementById('userSection');
    const viewerSection = document.getElementById('viewerSection');
    const accessDenied = document.getElementById('accessDenied');
    if (adminSection) adminSection.classList.remove('active');
    if (managerSection) managerSection.classList.remove('active');
    if (userSection) userSection.classList.remove('active');
    if (viewerSection) viewerSection.classList.remove('active');
    if (accessDenied) accessDenied.style.display = 'none';
}