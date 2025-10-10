// Optimized Admin Dashboard Renderer
// ====================================
// State Management
// ====================================
const state = {
    currentUser: null,
    usersData: [],
    rolesData: [],
    clientsData: [],
    azureUsers: [],
    isLoading: {
        users: false,
        roles: false,
        clients: false,
        azure: false
    }
};

// ====================================
// Utility Functions
// ====================================

// Debounce function to prevent multiple rapid calls
function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

// Set button loading state
function setButtonLoading(button, isLoading) {
    if (isLoading) {
        button.disabled = true;
        button.classList.add('loading');
        button.dataset.originalText = button.textContent;
        button.textContent = button.textContent + '  '; // Space for spinner
    } else {
        button.disabled = false;
        button.classList.remove('loading');
        if (button.dataset.originalText) {
            button.textContent = button.dataset.originalText;
        }
    }
}

// Show alert message
function showAlert(message, type = 'info') {
    const alertDiv = document.getElementById('alertMessage');
    alertDiv.className = `alert alert-${type} show`;
    alertDiv.textContent = message;
    
    // Auto-hide after 5 seconds
    setTimeout(() => hideAlert(), 5000);
}

// Hide alert message
function hideAlert() {
    const alertDiv = document.getElementById('alertMessage');
    alertDiv.className = 'alert';
}

// Open modal
function openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.classList.add('active');
        document.body.style.overflow = 'hidden';
    }
}

// Close modal
function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.classList.remove('active');
        document.body.style.overflow = 'auto';
    }
}

// ====================================
// Initialization
// ====================================
document.addEventListener('DOMContentLoaded', async () => {
    await checkAdminAuth();
    setupEventListeners();
    await loadDashboardData();
});

// Check admin authentication
async function checkAdminAuth() {
    try {
        const session = await window.electronAPI.getSession();
        
        if (!session.success || !session.session) {
            redirectToLogin();
            return;
        }

        state.currentUser = session.session.userInfo;
        
        // Check if user has admin role
        const hasAdminRole = await window.electronAPI.hasRole('admin');
        if (!hasAdminRole) {
            showAlert('You do not have admin access', 'error');
            setTimeout(() => {
                window.location.href = 'index.html';
            }, 2000);
            return;
        }

        // Update header with user info
        document.getElementById('adminUserName').textContent = state.currentUser.name || state.currentUser.preferred_username;
        document.getElementById('adminUserEmail').textContent = state.currentUser.email;

    } catch (error) {
        console.error('Auth check error:', error);
        redirectToLogin();
    }
}

function redirectToLogin() {
    showAlert('Please login first', 'error');
    setTimeout(() => {
        window.location.href = 'index.html';
    }, 2000);
}

// ====================================
// Event Listeners Setup
// ====================================
function setupEventListeners() {
    // Sidebar navigation with event delegation
    document.querySelectorAll('.menu-item').forEach(item => {
        item.addEventListener('click', function() {
            const sectionName = this.dataset.section;
            showSection(sectionName, this);
        });
    });

    // Modal close buttons with event delegation
    document.querySelectorAll('[data-close]').forEach(btn => {
        btn.addEventListener('click', function() {
            closeModal(this.dataset.close);
        });
    });

    // Close modal when clicking outside
    document.querySelectorAll('.modal').forEach(modal => {
        modal.addEventListener('click', function(e) {
            if (e.target === this) {
                closeModal(this.id);
            }
        });
    });

    // Search with debounce
    const userSearch = document.getElementById('userSearch');
    if (userSearch) {
        userSearch.addEventListener('input', debounce(searchUsers, 300));
    }

    // Add User Button
    const addUserBtn = document.getElementById('addUserBtn');
    if (addUserBtn) {
        addUserBtn.addEventListener('click', openAddUserModal);
    }

    // Add Role Button
    const addRoleBtn = document.getElementById('addRoleBtn');
    if (addRoleBtn) {
        addRoleBtn.addEventListener('click', openAddRoleModal);
    }

    // Add Client Button
    const addClientBtn = document.getElementById('addClientBtn');
    if (addClientBtn) {
        addClientBtn.addEventListener('click', openAddClientModal);
    }

    // Azure buttons
    const fetchAzureBtn = document.getElementById('fetchAzureUsersBtn');
    if (fetchAzureBtn) {
        fetchAzureBtn.addEventListener('click', fetchAzureUsers);
    }

    const importAzureBtn = document.getElementById('importAzureUsersBtn');
    if (importAzureBtn) {
        importAzureBtn.addEventListener('click', importAzureUsers);
    }

    const assignUserBtn = document.getElementById('assignUserToClientBtn');
    if (assignUserBtn) {
        assignUserBtn.addEventListener('click', assignUserToClient);
    }

    const assignUserToRoleBtn = document.getElementById('assignUserToRoleBtn');
    if (assignUserToRoleBtn) {
        assignUserToRoleBtn.addEventListener('click', assignUserToRole);
    }

    // Form submissions
    setupFormListeners();
}

function setupFormListeners() {
    // Add User Form
    const addUserForm = document.getElementById('addUserForm');
    if (addUserForm) {
        addUserForm.addEventListener('submit', handleAddUser);
    }

    // Edit User Form
    const editUserForm = document.getElementById('editUserForm');
    if (editUserForm) {
        editUserForm.addEventListener('submit', handleEditUser);
    }

    // Add Role Form
    const addRoleForm = document.getElementById('addRoleForm');
    if (addRoleForm) {
        addRoleForm.addEventListener('submit', handleAddRole);
    }

    // Add Client Form
    const addClientForm = document.getElementById('addClientForm');
    if (addClientForm) {
        addClientForm.addEventListener('submit', handleAddClient);
    }
}

// ====================================
// Navigation
// ====================================
function showSection(sectionName, menuItem) {
    // Hide all sections
    document.querySelectorAll('.section').forEach(section => {
        section.classList.remove('active');
    });
    
    // Remove active class from all menu items
    document.querySelectorAll('.menu-item').forEach(item => {
        item.classList.remove('active');
    });
    
    // Show selected section
    const section = document.getElementById(sectionName);
    if (section) {
        section.classList.add('active');
    }
    
    // Add active class to clicked menu item
    if (menuItem) {
        menuItem.classList.add('active');
    }

    // Hide alert when switching sections
    hideAlert();
}

// ====================================
// Dashboard Data Loading
// ====================================
async function loadDashboardData() {
    // Load all data in parallel for better performance
    await Promise.allSettled([
        loadUsers(),
        loadRoles(),
        loadClients()
    ]);
    updateStats();
}

function updateStats() {
    document.getElementById('totalUsers').textContent = state.usersData.length;
    document.getElementById('totalRoles').textContent = state.rolesData.length;
    document.getElementById('totalClients').textContent = state.clientsData.length;
}

// ====================================
// User Management
// ====================================
async function loadUsers() {
    if (state.isLoading.users) return;
    
    state.isLoading.users = true;
    try {
        const users = await window.electronAPI.keycloakAdmin.getUsers();
        state.usersData = users;
        displayUsers(users);
    } catch (error) {
        console.error('Error loading users:', error);
        const tbody = document.getElementById('usersTableBody');
        tbody.innerHTML = `
            <tr><td colspan="6" class="empty-state">
                <div class="empty-state-icon">⚠️</div>
                <p>Error loading users. Please check your permissions and try again.</p>
            </td></tr>
        `;
    } finally {
        state.isLoading.users = false;
    }
}

function displayUsers(users) {
    const tbody = document.getElementById('usersTableBody');
    
    if (!users || users.length === 0) {
        tbody.innerHTML = `
            <tr><td colspan="6" class="empty-state">
                <div class="empty-state-icon">👥</div>
                <p>No users found</p>
            </td></tr>
        `;
        return;
    }

    tbody.innerHTML = users.map(user => `
        <tr>
            <td><strong>${escapeHtml(user.username)}</strong></td>
            <td>${escapeHtml(user.firstName || '')} ${escapeHtml(user.lastName || '')}</td>
            <td>${escapeHtml(user.email || 'N/A')}</td>
            <td>
                ${(user.roles || []).map(role => `<span class="badge badge-primary">${escapeHtml(role)}</span>`).join(' ')}
            </td>
            <td>
                <span class="badge ${user.enabled ? 'badge-success' : 'badge-danger'}">
                    ${user.enabled ? 'Active' : 'Disabled'}
                </span>
            </td>
            <td>
                <button class="btn action-btn btn-edit-user" data-user-id="${user.id}">Edit</button>
                <button class="btn btn-danger action-btn btn-delete-user" data-user-id="${user.id}" data-username="${escapeHtml(user.username)}">Delete</button>
            </td>
        </tr>
    `).join('');
    
    // Add event listeners using event delegation
    attachUserButtonListeners();
}

function searchUsers() {
    const searchTerm = document.getElementById('userSearch').value.toLowerCase();
    const filteredUsers = state.usersData.filter(user => 
        (user.username || '').toLowerCase().includes(searchTerm) ||
        (user.email || '').toLowerCase().includes(searchTerm) ||
        (user.firstName || '').toLowerCase().includes(searchTerm) ||
        (user.lastName || '').toLowerCase().includes(searchTerm)
    );
    displayUsers(filteredUsers);
}

// Attach event listeners for user buttons
function attachUserButtonListeners() {
    // Edit user buttons
    document.querySelectorAll('.btn-edit-user').forEach(btn => {
        btn.addEventListener('click', function(e) {
            e.preventDefault();
            e.stopPropagation();
            const userId = this.dataset.userId;
            editUser(userId);
        }, { once: true });
    });
    
    // Delete user buttons
    document.querySelectorAll('.btn-delete-user').forEach(btn => {
        btn.addEventListener('click', function(e) {
            e.preventDefault();
            e.stopPropagation();
            const userId = this.dataset.userId;
            const username = this.dataset.username;
            deleteUser(userId, username);
        }, { once: true });
    });
}

async function openAddUserModal() {
    await loadRolesForSelection('userRolesList');
    openModal('addUserModal');
}

async function editUser(userId) {
    try {
        const user = await window.electronAPI.keycloakAdmin.getUserById(userId);
        
        document.getElementById('editUserId').value = user.id;
        document.getElementById('editUsername').value = user.username;
        document.getElementById('editEmail').value = user.email || '';
        document.getElementById('editFirstName').value = user.firstName || '';
        document.getElementById('editLastName').value = user.lastName || '';
        document.getElementById('editUserEnabled').value = user.enabled.toString();
        
        await loadRolesForSelection('editUserRolesList', user.roles);
        openModal('editUserModal');
    } catch (error) {
        console.error('Error loading user:', error);
        showAlert('Failed to load user data', 'error');
    }
}

async function deleteUser(userId, username) {
    if (!confirm(`Are you sure you want to delete user "${username}"?`)) {
        return;
    }

    try {
        await window.electronAPI.keycloakAdmin.deleteUser(userId);
        showAlert('User deleted successfully', 'success');
        await loadUsers();
        updateStats();
    } catch (error) {
        console.error('Error deleting user:', error);
        showAlert('Failed to delete user: ' + error.message, 'error');
    }
}

async function handleAddUser(e) {
    e.preventDefault();
    const submitBtn = document.getElementById('createUserBtn');
    setButtonLoading(submitBtn, true);
    
    try {
        const userData = {
            username: document.getElementById('newUsername').value.trim(),
            email: document.getElementById('newEmail').value.trim(),
            firstName: document.getElementById('newFirstName').value.trim(),
            lastName: document.getElementById('newLastName').value.trim(),
            enabled: true,
            credentials: [{
                type: 'password',
                value: document.getElementById('newPassword').value,
                temporary: true
            }]
        };

        // Get selected roles
        const selectedRoles = Array.from(document.querySelectorAll('#userRolesList input:checked'))
            .map(cb => cb.value);

        await window.electronAPI.keycloakAdmin.createUser(userData, selectedRoles);
        showAlert('User created successfully', 'success');
        closeModal('addUserModal');
        document.getElementById('addUserForm').reset();
        await loadUsers();
        updateStats();
    } catch (error) {
        console.error('Error creating user:', error);
        showAlert('Failed to create user: ' + error.message, 'error');
    } finally {
        setButtonLoading(submitBtn, false);
    }
}

async function handleEditUser(e) {
    e.preventDefault();
    const submitBtn = document.getElementById('updateUserBtn');
    
    // Prevent multiple simultaneous submissions
    if (submitBtn.disabled) {
        return;
    }
    
    setButtonLoading(submitBtn, true);
    
    try {
        const userId = document.getElementById('editUserId').value;
        const userData = {
            email: document.getElementById('editEmail').value.trim(),
            firstName: document.getElementById('editFirstName').value.trim(),
            lastName: document.getElementById('editLastName').value.trim(),
            enabled: document.getElementById('editUserEnabled').value === 'true'
        };

        const selectedRoles = Array.from(document.querySelectorAll('#editUserRolesList input:checked'))
            .map(cb => cb.value);

        await window.electronAPI.keycloakAdmin.updateUser(userId, userData, selectedRoles);
        showAlert('User updated successfully', 'success');
        closeModal('editUserModal');
        await loadUsers();
    } catch (error) {
        console.error('Error updating user:', error);
        
        // Check if it's a Cloudflare error
        if (error.message && error.message.includes('cloudflare')) {
            showAlert('Request blocked by Cloudflare. Please try again or check your Keycloak permissions.', 'error');
        } else {
            showAlert('Failed to update user: ' + error.message, 'error');
        }
        
        // Re-enable button so user can retry
        setButtonLoading(submitBtn, false);
        throw error; // Re-throw to prevent closing modal
    } finally {
        // Only disable loading state on success
        if (!submitBtn.disabled) {
            setButtonLoading(submitBtn, false);
        }
    }
}

// ====================================
// Role Management
// ====================================
async function loadRoles() {
    if (state.isLoading.roles) return;
    
    state.isLoading.roles = true;
    try {
        const roles = await window.electronAPI.keycloakAdmin.getRoles();
        state.rolesData = roles;
        displayRoles(roles);
    } catch (error) {
        console.error('Error loading roles:', error);
        const tbody = document.getElementById('rolesTableBody');
        tbody.innerHTML = `
            <tr><td colspan="4" class="empty-state">
                <div class="empty-state-icon">⚠️</div>
                <p>Error loading roles</p>
            </td></tr>
        `;
    } finally {
        state.isLoading.roles = false;
    }
}

function displayRoles(roles) {
    const tbody = document.getElementById('rolesTableBody');
    
    if (!roles || roles.length === 0) {
        tbody.innerHTML = `
            <tr><td colspan="4" class="empty-state">
                <div class="empty-state-icon">🎭</div>
                <p>No roles found</p>
            </td></tr>
        `;
        return;
    }

    tbody.innerHTML = roles.map(role => `
        <tr>
            <td><strong>${escapeHtml(role.name)}</strong></td>
            <td>${escapeHtml(role.description || 'No description')}</td>
            <td><span class="badge badge-primary">${role.composite ? 'Composite' : 'Standard'}</span></td>
            <td>
                <button class="btn action-btn btn-add-users-to-role" data-role-id="${role.id}" data-role-name="${escapeHtml(role.name)}">Add Users</button>
                <button class="btn btn-danger action-btn btn-delete-role" data-role-id="${role.id}" data-role-name="${escapeHtml(role.name)}">Delete</button>
            </td>
        </tr>
    `).join('');
    
    // Add event listeners using event delegation
    attachRoleButtonListeners();
}

async function openAddRoleModal() {
    openModal('addRoleModal');
}

// Attach event listeners for role buttons
function attachRoleButtonListeners() {
    // Add users to role buttons
    document.querySelectorAll('.btn-add-users-to-role').forEach(btn => {
        btn.addEventListener('click', function(e) {
            e.preventDefault();
            e.stopPropagation();
            const roleId = this.dataset.roleId;
            const roleName = this.dataset.roleName;
            manageRoleUsers(roleId, roleName);
        }, { once: true });
    });
    
    // Delete role buttons
    document.querySelectorAll('.btn-delete-role').forEach(btn => {
        btn.addEventListener('click', function(e) {
            e.preventDefault();
            e.stopPropagation();
            const roleId = this.dataset.roleId;
            const roleName = this.dataset.roleName;
            deleteRole(roleId, roleName);
        }, { once: true });
    });
}

async function deleteRole(roleId, roleName) {
    if (!confirm(`Are you sure you want to delete role "${roleName}"?`)) {
        return;
    }

    try {
        await window.electronAPI.keycloakAdmin.deleteRole(roleId);
        showAlert('Role deleted successfully', 'success');
        await loadRoles();
        updateStats();
    } catch (error) {
        console.error('Error deleting role:', error);
        showAlert('Failed to delete role: ' + error.message, 'error');
    }
}

async function handleAddRole(e) {
    e.preventDefault();
    const submitBtn = document.getElementById('createRoleBtn');
    setButtonLoading(submitBtn, true);
    
    try {
        const roleData = {
            name: document.getElementById('newRoleName').value.trim(),
            description: document.getElementById('newRoleDescription').value.trim()
        };

        await window.electronAPI.keycloakAdmin.createRole(roleData);
        showAlert('Role created successfully', 'success');
        closeModal('addRoleModal');
        document.getElementById('addRoleForm').reset();
        await loadRoles();
        updateStats();
    } catch (error) {
        console.error('Error creating role:', error);
        showAlert('Failed to create role: ' + error.message, 'error');
    } finally {
        setButtonLoading(submitBtn, false);
    }
}

async function loadRolesForSelection(containerId, selectedRoles = []) {
    const container = document.getElementById(containerId);
    
    if (!state.rolesData || state.rolesData.length === 0) {
        await loadRoles();
    }

    if (!state.rolesData || state.rolesData.length === 0) {
        container.innerHTML = '<p style="color: #666; padding: 10px;">No roles available</p>';
        return;
    }

    container.innerHTML = state.rolesData.map(role => {
        const checked = selectedRoles.includes(role.name) ? 'checked' : '';
        return `
            <div class="multi-select-item">
                <input type="checkbox" 
                       id="${containerId}_${role.name}" 
                       value="${escapeHtml(role.name)}"
                       ${checked}>
                <label for="${containerId}_${role.name}">${escapeHtml(role.name)}</label>
            </div>
        `;
    }).join('');
}

// ====================================
// Client Management
// ====================================
async function loadClients() {
    if (state.isLoading.clients) return;
    
    state.isLoading.clients = true;
    try {
        const clients = await window.electronAPI.keycloakAdmin.getClients();
        state.clientsData = clients;
        displayClients(clients);
    } catch (error) {
        console.error('Error loading clients:', error);
        const tbody = document.getElementById('clientsTableBody');
        tbody.innerHTML = `
            <tr><td colspan="5" class="empty-state">
                <div class="empty-state-icon">⚠️</div>
                <p>Error loading clients</p>
            </td></tr>
        `;
    } finally {
        state.isLoading.clients = false;
    }
}

function displayClients(clients) {
    const tbody = document.getElementById('clientsTableBody');
    
    if (!clients || clients.length === 0) {
        tbody.innerHTML = `
            <tr><td colspan="5" class="empty-state">
                <div class="empty-state-icon">🔑</div>
                <p>No clients found</p>
            </td></tr>
        `;
        return;
    }

    tbody.innerHTML = clients.map(client => `
        <tr>
            <td><strong>${escapeHtml(client.clientId)}</strong></td>
            <td>${escapeHtml(client.name || 'N/A')}</td>
            <td><span class="badge badge-primary">${escapeHtml(client.protocol || 'openid-connect')}</span></td>
            <td>
                <span class="badge ${client.enabled ? 'badge-success' : 'badge-danger'}">
                    ${client.enabled ? 'Yes' : 'No'}
                </span>
            </td>
            <td>
                <button class="btn action-btn btn-manage-client-users" data-client-id="${client.id}" data-client-name="${escapeHtml(client.clientId)}">Manage Users</button>
                <button class="btn btn-danger action-btn btn-delete-client" data-client-id="${client.id}" data-client-name="${escapeHtml(client.clientId)}">Delete</button>
            </td>
        </tr>
    `).join('');
    
    // Add event listeners using event delegation
    attachClientButtonListeners();
}

async function openAddClientModal() {
    openModal('addClientModal');
}

// Attach event listeners for client buttons
function attachClientButtonListeners() {
    // Manage client users buttons
    document.querySelectorAll('.btn-manage-client-users').forEach(btn => {
        btn.addEventListener('click', function(e) {
            e.preventDefault();
            e.stopPropagation();
            const clientId = this.dataset.clientId;
            const clientName = this.dataset.clientName;
            manageClientUsers(clientId, clientName);
        }, { once: true });
    });
    
    // Delete client buttons
    document.querySelectorAll('.btn-delete-client').forEach(btn => {
        btn.addEventListener('click', function(e) {
            e.preventDefault();
            e.stopPropagation();
            const clientId = this.dataset.clientId;
            const clientName = this.dataset.clientName;
            deleteClient(clientId, clientName);
        }, { once: true });
    });
}

async function deleteClient(clientId, clientName) {
    if (!confirm(`Are you sure you want to delete client "${clientName}"?`)) {
        return;
    }

    try {
        await window.electronAPI.keycloakAdmin.deleteClient(clientId);
        showAlert('Client deleted successfully', 'success');
        await loadClients();
        updateStats();
    } catch (error) {
        console.error('Error deleting client:', error);
        showAlert('Failed to delete client: ' + error.message, 'error');
    }
}

async function handleAddClient(e) {
    e.preventDefault();
    const submitBtn = document.getElementById('createClientBtn');
    setButtonLoading(submitBtn, true);
    
    try {
        const redirectUris = document.getElementById('newClientRedirectUris').value
            .split('\n')
            .map(uri => uri.trim())
            .filter(uri => uri.length > 0);

        const clientData = {
            clientId: document.getElementById('newClientId').value.trim(),
            name: document.getElementById('newClientName').value.trim(),
            protocol: document.getElementById('newClientProtocol').value,
            rootUrl: document.getElementById('newClientRootUrl').value.trim(),
            redirectUris: redirectUris,
            enabled: true
        };

        await window.electronAPI.keycloakAdmin.createClient(clientData);
        showAlert('Client created successfully', 'success');
        closeModal('addClientModal');
        document.getElementById('addClientForm').reset();
        await loadClients();
        updateStats();
    } catch (error) {
        console.error('Error creating client:', error);
        showAlert('Failed to create client: ' + error.message, 'error');
    } finally {
        setButtonLoading(submitBtn, false);
    }
}

// ====================================
// Role User Management
// ====================================
async function manageRoleUsers(roleId, roleName) {
    document.getElementById('manageRoleId').value = roleId;
    document.getElementById('roleNameDisplay').textContent = `Role: ${roleName}`;
    
    // Load users for selection
    const userSelect = document.getElementById('selectUserForRole');
    userSelect.innerHTML = '<option value="">-- Select User --</option>';
    
    if (state.usersData.length === 0) {
        await loadUsers();
    }
    
    state.usersData.forEach(user => {
        const option = document.createElement('option');
        option.value = user.id;
        option.textContent = `${user.username} (${user.email || 'no email'})`;
        userSelect.appendChild(option);
    });
    
    // Load current users with this role
    await loadRoleUsers(roleId);
    
    openModal('manageRoleUsersModal');
}

async function loadRoleUsers(roleId) {
    const listDiv = document.getElementById('roleUsersList');
    listDiv.innerHTML = '<p style="color: #666;">Loading...</p>';
    
    try {
        // Get all users and filter those with this role
        const allUsers = await window.electronAPI.keycloakAdmin.getUsers();
        const roleUsers = [];
        
        for (const user of allUsers) {
            const userRoles = user.realmRoles || user.roles || [];
            const roleName = state.rolesData.find(r => r.id === roleId)?.name;
            if (roleName && userRoles.includes(roleName)) {
                roleUsers.push(user);
            }
        }
        
        if (!roleUsers || roleUsers.length === 0) {
            listDiv.innerHTML = '<p style="color: #666;">No users assigned to this role</p>';
            return;
        }
        
        listDiv.innerHTML = roleUsers.map(user => `
            <div style="display: flex; justify-content: space-between; align-items: center; padding: 10px; border-bottom: 1px solid #ddd;">
                <div>
                    <strong>${escapeHtml(user.username)}</strong>
                    <br>
                    <small style="color: #666;">${escapeHtml(user.email || '')}</small>
                </div>
                <button class="btn btn-danger action-btn btn-remove-role-from-user" data-user-id="${user.id}" data-role-id="${roleId}">Remove</button>
            </div>
        `).join('');
        
        // Add event listeners
        document.querySelectorAll('.btn-remove-role-from-user').forEach(btn => {
            btn.addEventListener('click', function(e) {
                e.preventDefault();
                e.stopPropagation();
                const userId = this.dataset.userId;
                const roleId = this.dataset.roleId;
                removeRoleFromUser(roleId, userId);
            }, { once: true });
        });
    } catch (error) {
        console.error('Error loading role users:', error);
        listDiv.innerHTML = '<p style="color: #dc3545;">Error loading users</p>';
    }
}

async function assignUserToRole() {
    const btn = document.getElementById('assignUserToRoleBtn');
    setButtonLoading(btn, true);
    
    try {
        const roleId = document.getElementById('manageRoleId').value;
        const userId = document.getElementById('selectUserForRole').value;
        
        if (!userId) {
            showAlert('Please select a user', 'error');
            setButtonLoading(btn, false);
            return;
        }
        
        const roleName = state.rolesData.find(r => r.id === roleId)?.name;
        if (!roleName) {
            showAlert('Role not found', 'error');
            setButtonLoading(btn, false);
            return;
        }
        
        await window.electronAPI.keycloakAdmin.assignRoles(userId, [roleName]);
        showAlert('User assigned to role successfully', 'success');
        await loadRoleUsers(roleId);
        await loadRoles(); // Refresh role counts
    } catch (error) {
        console.error('Error assigning user to role:', error);
        showAlert('Failed to assign user: ' + error.message, 'error');
    } finally {
        setButtonLoading(btn, false);
    }
}

async function removeRoleFromUser(roleId, userId) {
    if (!confirm('Are you sure you want to remove this role from the user?')) {
        return;
    }
    
    try {
        const roleName = state.rolesData.find(r => r.id === roleId)?.name;
        if (!roleName) {
            showAlert('Role not found', 'error');
            return;
        }
        
        // Get current user roles and remove this one
        const user = await window.electronAPI.keycloakAdmin.getUserById(userId);
        const updatedRoles = (user.roles || []).filter(r => r !== roleName);
        
        await window.electronAPI.keycloakAdmin.updateUser(userId, {}, updatedRoles);
        showAlert('Role removed from user successfully', 'success');
        await loadRoleUsers(roleId);
        await loadRoles(); // Refresh role counts
    } catch (error) {
        console.error('Error removing role from user:', error);
        showAlert('Failed to remove role: ' + error.message, 'error');
    }
}

// ====================================
// Client User Management
// ====================================
async function manageClientUsers(clientId, clientName) {
    document.getElementById('manageClientId').value = clientId;
    document.getElementById('clientNameDisplay').textContent = `Client: ${clientName}`;
    
    // Load users and roles for selection
    const userSelect = document.getElementById('selectUserForClient');
    userSelect.innerHTML = '<option value="">-- Select User --</option>';
    
    if (state.usersData.length === 0) {
        await loadUsers();
    }
    
    state.usersData.forEach(user => {
        const option = document.createElement('option');
        option.value = user.id;
        option.textContent = `${user.username} (${user.email || 'no email'})`;
        userSelect.appendChild(option);
    });
    
    // Load client roles
    try {
        const roles = await window.electronAPI.keycloakAdmin.getClientRoles(clientId);
        const roleSelect = document.getElementById('selectClientRoleForUser');
        roleSelect.innerHTML = '<option value="">-- Select Role --</option>';
        
        roles.forEach(role => {
            const option = document.createElement('option');
            option.value = role.id;
            option.textContent = role.name;
            roleSelect.appendChild(option);
        });
    } catch (error) {
        console.error('Error loading client roles:', error);
    }
    
    // Load current client users
    await loadClientUsers(clientId);
    
    openModal('manageClientUsersModal');
}

async function loadClientUsers(clientId) {
    const listDiv = document.getElementById('clientUsersList');
    listDiv.innerHTML = '<p style="color: #666;">Loading...</p>';
    
    try {
        const users = await window.electronAPI.keycloakAdmin.getClientUsers(clientId);
        
        if (!users || users.length === 0) {
            listDiv.innerHTML = '<p style="color: #666;">No users assigned to this client</p>';
            return;
        }
        
        listDiv.innerHTML = users.map(user => `
            <div style="display: flex; justify-content: space-between; align-items: center; padding: 10px; border-bottom: 1px solid #ddd;">
                <div>
                    <strong>${escapeHtml(user.username)}</strong>
                    <br>
                    <small style="color: #666;">${escapeHtml(user.email || '')}</small>
                </div>
                <button class="btn btn-danger action-btn" onclick="removeUserFromClient('${clientId}', '${user.id}')">Remove</button>
            </div>
        `).join('');
    } catch (error) {
        console.error('Error loading client users:', error);
        listDiv.innerHTML = '<p style="color: #dc3545;">Error loading users</p>';
    }
}

async function assignUserToClient() {
    const btn = document.getElementById('assignUserToClientBtn');
    setButtonLoading(btn, true);
    
    try {
        const clientId = document.getElementById('manageClientId').value;
        const userId = document.getElementById('selectUserForClient').value;
        const roleId = document.getElementById('selectClientRoleForUser').value;
        
        if (!userId || !roleId) {
            showAlert('Please select both user and role', 'error');
            return;
        }
        
        await window.electronAPI.keycloakAdmin.assignClientRoles(clientId, userId, [roleId]);
        showAlert('User assigned successfully', 'success');
        await loadClientUsers(clientId);
    } catch (error) {
        console.error('Error assigning user:', error);
        showAlert('Failed to assign user: ' + error.message, 'error');
    } finally {
        setButtonLoading(btn, false);
    }
}

async function removeUserFromClient(clientId, userId) {
    if (!confirm('Are you sure you want to remove this user from the client?')) {
        return;
    }
    
    try {
        await window.electronAPI.keycloakAdmin.removeClientRoles(clientId, userId);
        showAlert('User removed successfully', 'success');
        await loadClientUsers(clientId);
    } catch (error) {
        console.error('Error removing user:', error);
        showAlert('Failed to remove user: ' + error.message, 'error');
    }
}

// ====================================
// Azure AD Import
// ====================================
async function fetchAzureUsers() {
    const btn = document.getElementById('fetchAzureUsersBtn');
    setButtonLoading(btn, true);
    
    try {
        const tenantId = document.getElementById('azureTenantId').value.trim();
        const clientId = document.getElementById('azureClientId').value.trim();
        const clientSecret = document.getElementById('azureClientSecret').value.trim();
        
        if (!tenantId || !clientId || !clientSecret) {
            showAlert('Please fill in all Azure AD credentials', 'error');
            return;
        }
        
        // Call Microsoft Graph API to get users
        const response = await fetch(`https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded'
            },
            body: new URLSearchParams({
                client_id: clientId,
                client_secret: clientSecret,
                scope: 'https://graph.microsoft.com/.default',
                grant_type: 'client_credentials'
            })
        });
        
        if (!response.ok) {
            throw new Error('Failed to authenticate with Azure AD');
        }
        
        const authData = await response.json();
        const accessToken = authData.access_token;
        
        // Fetch users from Graph API
        const usersResponse = await fetch('https://graph.microsoft.com/v1.0/users', {
            headers: {
                'Authorization': `Bearer ${accessToken}`
            }
        });
        
        if (!usersResponse.ok) {
            throw new Error('Failed to fetch users from Azure AD');
        }
        
        const usersData = await usersResponse.json();
        state.azureUsers = usersData.value;
        
        displayAzureUsers(state.azureUsers);
        document.getElementById('azureUsersCard').style.display = 'block';
        document.getElementById('azureUserCount').textContent = `${state.azureUsers.length} users fetched`;
        showAlert(`Successfully fetched ${state.azureUsers.length} users from Azure AD`, 'success');
    } catch (error) {
        console.error('Error fetching Azure users:', error);
        showAlert('Failed to fetch Azure users: ' + error.message, 'error');
    } finally {
        setButtonLoading(btn, false);
    }
}

function displayAzureUsers(users) {
    const tbody = document.getElementById('azureUsersTableBody');
    
    if (!users || users.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; color: #666;">No users found</td></tr>';
        return;
    }
    
    tbody.innerHTML = users.map(user => `
        <tr>
            <td>${escapeHtml(user.userPrincipalName || user.mail || 'N/A')}</td>
            <td>${escapeHtml(user.displayName || 'N/A')}</td>
            <td>${escapeHtml(user.mail || 'N/A')}</td>
            <td>${escapeHtml(user.department || 'N/A')}</td>
            <td>${escapeHtml(user.jobTitle || 'N/A')}</td>
        </tr>
    `).join('');
}

async function importAzureUsers() {
    const btn = document.getElementById('importAzureUsersBtn');
    setButtonLoading(btn, true);
    
    try {
        const linkFederated = document.getElementById('linkFederatedIdentity').checked;
        const idpAlias = document.getElementById('idpAlias').value.trim() || 'microsoft';
        
        const results = {
            success: 0,
            failed: 0,
            errors: []
        };
        
        for (const azureUser of state.azureUsers) {
            try {
                const userData = {
                    username: azureUser.userPrincipalName || azureUser.mail,
                    email: azureUser.mail,
                    firstName: azureUser.givenName || '',
                    lastName: azureUser.surname || '',
                    enabled: true
                };
                
                await window.electronAPI.keycloakAdmin.importFromAzureAD(
                    userData,
                    azureUser.id,
                    linkFederated ? idpAlias : null
                );
                
                results.success++;
            } catch (error) {
                results.failed++;
                results.errors.push(`${azureUser.displayName}: ${error.message}`);
            }
        }
        
        // Show results
        const resultsDiv = document.getElementById('importResults');
        resultsDiv.innerHTML = `
            <p style="color: ${results.success > 0 ? '#28a745' : '#666'};">✅ Successfully imported: ${results.success} users</p>
            <p style="color: ${results.failed > 0 ? '#dc3545' : '#666'};">❌ Failed: ${results.failed} users</p>
            ${results.errors.length > 0 ? `
                <details style="margin-top: 10px;">
                    <summary style="cursor: pointer; color: #dc3545;">View errors</summary>
                    <ul style="margin-top: 10px; padding-left: 20px;">
                        ${results.errors.map(err => `<li>${escapeHtml(err)}</li>`).join('')}
                    </ul>
                </details>
            ` : ''}
        `;
        
        document.getElementById('importResultsCard').style.display = 'block';
        showAlert(`Import complete: ${results.success} users imported`, 'success');
        await loadUsers();
        updateStats();
    } catch (error) {
        console.error('Error importing users:', error);
        showAlert('Failed to import users: ' + error.message, 'error');
    } finally {
        setButtonLoading(btn, false);
    }
}

// ====================================
// Utility Functions
// ====================================
function escapeHtml(text) {
    if (!text) return '';
    const map = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    };
    return text.toString().replace(/[&<>"']/g, m => map[m]);
}

function handleLogout() {
    if (confirm('Are you sure you want to logout?')) {
        window.location.href = 'index.html';
    }
}

// Make functions globally accessible
window.editUser = editUser;
window.deleteUser = deleteUser;
window.deleteRole = deleteRole;
window.deleteClient = deleteClient;
window.manageClientUsers = manageClientUsers;
window.removeUserFromClient = removeUserFromClient;
window.handleLogout = handleLogout;
