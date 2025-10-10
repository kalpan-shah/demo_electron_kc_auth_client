// Keycloak Admin API Service
const https = require('https');
const http = require('http');

class KeycloakAdminAPI {
    constructor(config) {
        // Get base URL
        this.baseUrl = config.baseUrl || process.env.KC_BASE_URL;
        
        // If not provided, extract from KC_URL
        if (!this.baseUrl) {
            const kcUrl = config.serverUrl || process.env.KC_URL;
            if (kcUrl && kcUrl.includes('/realms/')) {
                this.baseUrl = kcUrl.split('/realms/')[0];
            } else {
                this.baseUrl = kcUrl;
            }
        }
        
        // Target realm for admin operations
        this.realm = config.targetRealm || process.env.ADMIN_TARGET_REALM || config.realm || process.env.REALM_NAME || 'master';
        this.accessToken = null;
        
        console.log('Keycloak Admin API initialized:');
        console.log('  Base URL:', this.baseUrl);
        console.log('  Target Realm (managing):', this.realm);
    }

    setAccessToken(token) {
        this.accessToken = token;
    }

    /**
     * Make HTTP request to Keycloak Admin API with retry logic
     */
    async makeRequest(method, endpoint, data = null, retryCount = 0, maxRetries = 2) {
        const url = new URL(`${this.baseUrl}/admin/realms/${this.realm}${endpoint}`);
        
        const options = {
            method: method,
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${this.accessToken}`
            }
        };

        return new Promise((resolve, reject) => {
            const protocol = url.protocol === 'https:' ? https : http;
            
            const req = protocol.request(url, options, (res) => {
                let responseData = '';

                res.on('data', (chunk) => {
                    responseData += chunk;
                });

                res.on('end', async () => {
                    try {
                        // Handle different status codes
                        if (res.statusCode >= 200 && res.statusCode < 300) {
                            // Success
                            if (responseData) {
                                resolve(JSON.parse(responseData));
                            } else {
                                resolve({ success: true });
                            }
                        } else if (res.statusCode === 204) {
                            // No content (success)
                            resolve({ success: true });
                        } else if (res.statusCode === 409) {
                            // Conflict (e.g., user already exists)
                            reject(new Error('Resource already exists'));
                        } else if (res.statusCode === 404) {
                            reject(new Error('Resource not found'));
                        } else if (res.statusCode === 400 && retryCount < maxRetries) {
                            // Retry on 400 errors (likely Cloudflare blocks)
                            console.log(`Retrying request (attempt ${retryCount + 1}/${maxRetries})...`);
                            
                            // Wait with exponential backoff (500ms, 1000ms, etc.)
                            await new Promise(wait => setTimeout(wait, 500 * (retryCount + 1)));
                            
                            try {
                                const result = await this.makeRequest(method, endpoint, data, retryCount + 1, maxRetries);
                                resolve(result);
                            } catch (retryError) {
                                reject(retryError);
                            }
                        } else {
                            // Error
                            const errorMsg = responseData || `Request failed with status ${res.statusCode}`;
                            reject(new Error(errorMsg));
                        }
                    } catch (error) {
                        reject(new Error(`Failed to parse response: ${error.message}`));
                    }
                });
            });

            req.on('error', async (error) => {
                // Retry on network errors as well
                if (retryCount < maxRetries) {
                    console.log(`Retrying request after error (attempt ${retryCount + 1}/${maxRetries})...`);
                    await new Promise(wait => setTimeout(wait, 500 * (retryCount + 1)));
                    
                    try {
                        const result = await this.makeRequest(method, endpoint, data, retryCount + 1, maxRetries);
                        resolve(result);
                    } catch (retryError) {
                        reject(retryError);
                    }
                } else {
                    reject(new Error(`Request error: ${error.message}`));
                }
            });

            // Write data if provided
            if (data) {
                req.write(JSON.stringify(data));
            }

            req.end();
        });
    }

    // ====================================
    // User Management
    // ====================================

    /**
     * Get all users
     */
    async getUsers(params = {}) {
        try {
            const queryParams = new URLSearchParams(params).toString();
            const endpoint = `/users${queryParams ? '?' + queryParams : ''}`;
            const users = await this.makeRequest('GET', endpoint);
            
            // Fetch roles for each user
            const usersWithRoles = await Promise.all(
                users.map(async (user) => {
                    try {
                        const roles = await this.getUserRoles(user.id);
                        return { ...user, roles: roles.map(r => r.name) };
                    } catch (error) {
                        console.error(`Error fetching roles for user ${user.id}:`, error);
                        return { ...user, roles: [] };
                    }
                })
            );
            
            return usersWithRoles;
        } catch (error) {
            console.error('Error getting users:', error);
            throw error;
        }
    }

    /**
     * Get user by ID
     */
    async getUserById(userId) {
        try {
            const user = await this.makeRequest('GET', `/users/${userId}`);
            const roles = await this.getUserRoles(userId);
            return { ...user, roles: roles.map(r => r.name) };
        } catch (error) {
            console.error('Error getting user:', error);
            throw error;
        }
    }

    /**
     * Create a new user
     */
    async createUser(userData, roles = []) {
        try {
            // Create user
            await this.makeRequest('POST', '/users', userData);
            
            // Find the created user
            const users = await this.makeRequest('GET', `/users?username=${userData.username}`);
            if (!users || users.length === 0) {
                throw new Error('User created but could not be found');
            }
            
            const user = users[0];
            
            // Assign roles if provided
            if (roles && roles.length > 0) {
                await this.assignRolesToUser(user.id, roles);
            }
            
            return user;
        } catch (error) {
            console.error('Error creating user:', error);
            throw error;
        }
    }

    /**
     * Update user
     */
    async updateUser(userId, userData, roles = null) {
        try {
            // Update user data
            await this.makeRequest('PUT', `/users/${userId}`, userData);
            
            // Update roles if provided
            if (roles !== null) {
                // Get current roles
                const currentRoles = await this.getUserRoles(userId);
                
                // Remove all current realm roles
                if (currentRoles.length > 0) {
                    await this.makeRequest('DELETE', `/users/${userId}/role-mappings/realm`, currentRoles);
                }
                
                // Assign new roles
                if (roles.length > 0) {
                    await this.assignRolesToUser(userId, roles);
                }
            }
            
            return { success: true };
        } catch (error) {
            console.error('Error updating user:', error);
            throw error;
        }
    }

    /**
     * Delete user
     */
    async deleteUser(userId) {
        try {
            await this.makeRequest('DELETE', `/users/${userId}`);
            return { success: true };
        } catch (error) {
            console.error('Error deleting user:', error);
            throw error;
        }
    }

    /**
     * Get user's roles
     */
    async getUserRoles(userId) {
        try {
            const roles = await this.makeRequest('GET', `/users/${userId}/role-mappings/realm`);
            return roles || [];
        } catch (error) {
            console.error('Error getting user roles:', error);
            return [];
        }
    }

    /**
     * Assign roles to user
     */
    async assignRolesToUser(userId, roleNames) {
        try {
            // Get all realm roles
            const allRoles = await this.getRoles();
            
            // Filter roles to assign
            const rolesToAssign = allRoles.filter(role => roleNames.includes(role.name));
            
            if (rolesToAssign.length === 0) {
                return { success: true, message: 'No roles to assign' };
            }
            
            // Assign roles
            await this.makeRequest('POST', `/users/${userId}/role-mappings/realm`, rolesToAssign);
            
            return { success: true };
        } catch (error) {
            console.error('Error assigning roles to user:', error);
            throw error;
        }
    }

    /**
     * Reset user password
     */
    async resetUserPassword(userId, password, temporary = true) {
        try {
            const credentialData = {
                type: 'password',
                value: password,
                temporary: temporary
            };
            
            await this.makeRequest('PUT', `/users/${userId}/reset-password`, credentialData);
            return { success: true };
        } catch (error) {
            console.error('Error resetting password:', error);
            throw error;
        }
    }

    // ====================================
    // Role Management
    // ====================================

    /**
     * Get all realm roles
     */
    async getRoles() {
        try {
            const roles = await this.makeRequest('GET', '/roles');
            return roles || [];
        } catch (error) {
            console.error('Error getting roles:', error);
            throw error;
        }
    }

    /**
     * Get role by name
     */
    async getRoleByName(roleName) {
        try {
            const role = await this.makeRequest('GET', `/roles/${roleName}`);
            return role;
        } catch (error) {
            console.error('Error getting role:', error);
            throw error;
        }
    }

    /**
     * Create a new role
     */
    async createRole(roleData) {
        try {
            await this.makeRequest('POST', '/roles', roleData);
            return { success: true };
        } catch (error) {
            console.error('Error creating role:', error);
            throw error;
        }
    }

    /**
     * Update role
     */
    async updateRole(roleName, roleData) {
        try {
            await this.makeRequest('PUT', `/roles/${roleName}`, roleData);
            return { success: true };
        } catch (error) {
            console.error('Error updating role:', error);
            throw error;
        }
    }

    /**
     * Delete role
     */
    async deleteRole(roleName) {
        try {
            await this.makeRequest('DELETE', `/roles/${roleName}`);
            return { success: true };
        } catch (error) {
            console.error('Error deleting role:', error);
            throw error;
        }
    }

    // ====================================
    // Client Management
    // ====================================

    /**
     * Get all clients
     */
    async getClients() {
        try {
            const clients = await this.makeRequest('GET', '/clients');
            return clients || [];
        } catch (error) {
            console.error('Error getting clients:', error);
            throw error;
        }
    }

    /**
     * Get client by ID
     */
    async getClientById(clientId) {
        try {
            const client = await this.makeRequest('GET', `/clients/${clientId}`);
            return client;
        } catch (error) {
            console.error('Error getting client:', error);
            throw error;
        }
    }

    /**
     * Create a new client
     */
    async createClient(clientData) {
        try {
            await this.makeRequest('POST', '/clients', clientData);
            return { success: true };
        } catch (error) {
            console.error('Error creating client:', error);
            throw error;
        }
    }

    /**
     * Update client
     */
    async updateClient(clientId, clientData) {
        try {
            await this.makeRequest('PUT', `/clients/${clientId}`, clientData);
            return { success: true };
        } catch (error) {
            console.error('Error updating client:', error);
            throw error;
        }
    }

    /**
     * Delete client
     */
    async deleteClient(clientId) {
        try {
            await this.makeRequest('DELETE', `/clients/${clientId}`);
            return { success: true };
        } catch (error) {
            console.error('Error deleting client:', error);
            throw error;
        }
    }

    /**
     * Get client secret
     */
    async getClientSecret(clientId) {
        try {
            const secret = await this.makeRequest('GET', `/clients/${clientId}/client-secret`);
            return secret;
        } catch (error) {
            console.error('Error getting client secret:', error);
            throw error;
        }
    }

    /**
     * Regenerate client secret
     */
    async regenerateClientSecret(clientId) {
        try {
            const secret = await this.makeRequest('POST', `/clients/${clientId}/client-secret`);
            return secret;
        } catch (error) {
            console.error('Error regenerating client secret:', error);
            throw error;
        }
    }

    // ====================================
    // Client-User Assignment
    // ====================================

    /**
     * Get users assigned to a client (via client roles)
     */
    async getClientUsers(clientId) {
        try {
            // Get all users
            const users = await this.getUsers();
            
            // Get client roles
            const client = await this.getClientById(clientId);
            const clientRoles = await this.getClientRoles(clientId);
            
            // Filter users who have any role from this client
            const clientUsers = [];
            for (const user of users) {
                const userClientRoles = await this.getUserClientRoles(user.id, clientId);
                if (userClientRoles.length > 0) {
                    clientUsers.push({
                        ...user,
                        clientRoles: userClientRoles.map(r => r.name)
                    });
                }
            }
            
            return clientUsers;
        } catch (error) {
            console.error('Error getting client users:', error);
            throw error;
        }
    }

    /**
     * Get client roles
     */
    async getClientRoles(clientId) {
        try {
            const roles = await this.makeRequest('GET', `/clients/${clientId}/roles`);
            return roles || [];
        } catch (error) {
            console.error('Error getting client roles:', error);
            throw error;
        }
    }

    /**
     * Create client role
     */
    async createClientRole(clientId, roleData) {
        try {
            await this.makeRequest('POST', `/clients/${clientId}/roles`, roleData);
            return { success: true };
        } catch (error) {
            console.error('Error creating client role:', error);
            throw error;
        }
    }

    /**
     * Get user's client roles
     */
    async getUserClientRoles(userId, clientId) {
        try {
            const roles = await this.makeRequest('GET', `/users/${userId}/role-mappings/clients/${clientId}`);
            return roles || [];
        } catch (error) {
            console.error('Error getting user client roles:', error);
            return [];
        }
    }

    /**
     * Assign client roles to user
     */
    async assignClientRolesToUser(userId, clientId, roles) {
        try {
            // roles should be array of role objects with id and name
            await this.makeRequest('POST', `/users/${userId}/role-mappings/clients/${clientId}`, roles);
            return { success: true };
        } catch (error) {
            console.error('Error assigning client roles to user:', error);
            throw error;
        }
    }

    /**
     * Remove client roles from user
     */
    async removeClientRolesFromUser(userId, clientId, roles) {
        try {
            await this.makeRequest('DELETE', `/users/${userId}/role-mappings/clients/${clientId}`, roles);
            return { success: true };
        } catch (error) {
            console.error('Error removing client roles from user:', error);
            throw error;
        }
    }

    // ====================================
    // Azure AD User Import
    // ====================================

    /**
     * Import users from Azure AD
     */
    async importFromAzureAD(azureConfig, users) {
        try {
            const results = {
                success: 0,
                failed: 0,
                skipped: 0,
                errors: []
            };

            for (const user of users) {
                try {
                    const username = user.userPrincipalName.replace("#EXT#", "_EXT_");
                    const email = user.mail || `${username}@placeholder.com`;

                    const userData = {
                        username: username,
                        email: email,
                        emailVerified: true,
                        enabled: true,
                        firstName: user.givenName || "Unknown",
                        lastName: user.surname || "Unknown",
                        attributes: {
                            department: [user.department || ""],
                            jobTitle: [user.jobTitle || ""],
                            azureObjectId: [user.id]
                        }
                    };

                    // Create user
                    try {
                        await this.makeRequest('POST', '/users', userData);
                        results.success++;
                        console.log(`✅ Created user ${username}`);

                        // Get created user ID
                        const createdUsers = await this.makeRequest('GET', `/users?username=${username}`);
                        if (createdUsers && createdUsers.length > 0) {
                            const userId = createdUsers[0].id;

                            // Link federated identity if Microsoft IdP exists
                            if (azureConfig.linkFederatedIdentity) {
                                try {
                                    const fedPayload = {
                                        identityProvider: azureConfig.idpAlias || "microsoft",
                                        userId: user.id,
                                        userName: username
                                    };
                                    await this.makeRequest('POST', `/users/${userId}/federated-identity/${azureConfig.idpAlias || "microsoft"}`, fedPayload);
                                    console.log(`🔗 Linked ${username} to Microsoft IdP`);
                                } catch (fedError) {
                                    if (fedError.message.includes('409')) {
                                        console.log(`ℹ️ ${username} already linked to Microsoft IdP`);
                                    } else {
                                        console.log(`⚠️ Could not link federated identity: ${fedError.message}`);
                                    }
                                }
                            }
                        }
                    } catch (createError) {
                        if (createError.message.includes('409') || createError.message.includes('already exists')) {
                            results.skipped++;
                            console.log(`ℹ️ User ${username} already exists`);
                        } else {
                            throw createError;
                        }
                    }
                } catch (error) {
                    results.failed++;
                    results.errors.push({
                        user: user.userPrincipalName,
                        error: error.message
                    });
                    console.error(`❌ Failed to import ${user.userPrincipalName}: ${error.message}`);
                }
            }

            return results;
        } catch (error) {
            console.error('Error importing from Azure AD:', error);
            throw error;
        }
    }

    // ====================================
    // Realm Settings
    // ====================================

    /**
     * Get realm settings
     */
    async getRealmSettings() {
        try {
            // Remove the /admin/realms/{realm} part since we're getting the realm itself
            const url = new URL(`${this.baseUrl}/admin/realms/${this.realm}`);
            
            const options = {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${this.accessToken}`
                }
            };

            return new Promise((resolve, reject) => {
                const protocol = url.protocol === 'https:' ? https : http;
                
                const req = protocol.request(url, options, (res) => {
                    let responseData = '';

                    res.on('data', (chunk) => {
                        responseData += chunk;
                    });

                    res.on('end', () => {
                        try {
                            if (res.statusCode >= 200 && res.statusCode < 300) {
                                resolve(JSON.parse(responseData));
                            } else {
                                reject(new Error(`Request failed with status ${res.statusCode}`));
                            }
                        } catch (error) {
                            reject(error);
                        }
                    });
                });

                req.on('error', reject);
                req.end();
            });
        } catch (error) {
            console.error('Error getting realm settings:', error);
            throw error;
        }
    }

    /**
     * Update realm settings
     */
    async updateRealmSettings(realmData) {
        try {
            const url = new URL(`${this.baseUrl}/admin/realms/${this.realm}`);
            
            const options = {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${this.accessToken}`
                }
            };

            return new Promise((resolve, reject) => {
                const protocol = url.protocol === 'https:' ? https : http;
                
                const req = protocol.request(url, options, (res) => {
                    let responseData = '';

                    res.on('data', (chunk) => {
                        responseData += chunk;
                    });

                    res.on('end', () => {
                        if (res.statusCode >= 200 && res.statusCode < 300 || res.statusCode === 204) {
                            resolve({ success: true });
                        } else {
                            reject(new Error(`Request failed with status ${res.statusCode}`));
                        }
                    });
                });

                req.on('error', reject);
                req.write(JSON.stringify(realmData));
                req.end();
            });
        } catch (error) {
            console.error('Error updating realm settings:', error);
            throw error;
        }
    }
}

module.exports = KeycloakAdminAPI;
