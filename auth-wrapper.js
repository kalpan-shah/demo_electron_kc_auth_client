const { shell } = require('electron');
const { Issuer, generators } = require('openid-client');
const express = require('express');
const keytar = require('keytar');

const SERVICE_NAME = 'TechCorp-App';
const ACCOUNT_NAME = 'user-tokens';

class AuthAPI {
    constructor() {
        this.openidClient = null;
        this.tokenSet = null;
        this.code_verifier = null;
        this.localServer = null;
        this.serverPort = 3000;

        this.keycloakConfig = {
            issuer: process.env.KC_URL,
            client_id: process.env.CLIENT_ID,
            scope: 'openid profile email offline_access',
            redirect_uri: "http://localhost:3000/callback",
        };
    }

    async init() {
        try {
            const keycloakIssuer = await Issuer.discover(this.keycloakConfig.issuer);
            
            this.openidClient = new keycloakIssuer.Client({
                client_id: this.keycloakConfig.client_id,
                redirect_uris: [this.keycloakConfig.redirect_uri],
                response_types: ['code'],
                token_endpoint_auth_method: 'none',
            });
            
            // Try auto-login with stored tokens
            await this.loadStoredTokens();
            return true;
        } catch (error) {
            console.error('Failed to initialize Keycloak:', error);
            throw error;
        }
    }

    // Token Storage
    async storeTokens(tokenSet) {
        try {
            if (tokenSet.refresh_token) {
                await keytar.setPassword(SERVICE_NAME, ACCOUNT_NAME, tokenSet.refresh_token);
            }
            this.tokenSet = tokenSet;
            this.scheduleTokenRefresh();
        } catch (error) {
            console.error('Failed to store tokens:', error);
        }
    }

    async loadStoredTokens() {
        try {
            const refreshToken = await keytar.getPassword(SERVICE_NAME, ACCOUNT_NAME);
            if (refreshToken) {
                return await this.refreshTokens(refreshToken);
            }
            return false;
        } catch (error) {
            console.error('Failed to load tokens:', error);
            return false;
        }
    }

    async clearStoredTokens() {
        try {
            await keytar.deletePassword(SERVICE_NAME, ACCOUNT_NAME);
            this.tokenSet = null;
        } catch (error) {
            console.error('Failed to clear tokens:', error);
        }
    }

    // Token Refresh
    async refreshTokens(refreshToken = null) {
        const tokenToUse = refreshToken || (this.tokenSet ? this.tokenSet.refresh_token : null);
        if (!tokenToUse) return false;

        try {
            const newTokenSet = await this.openidClient.refresh(tokenToUse);
            await this.storeTokens(newTokenSet);
            return true;
        } catch (error) {
            console.error('Token refresh failed:', error);
            await this.clearStoredTokens();
            return false;
        }
    }

    scheduleTokenRefresh() {
        if (!this.tokenSet || !this.tokenSet.expires_at) return;

        const expiresAt = this.tokenSet.expires_at * 1000;
        const now = Date.now();
        const refreshTime = Math.max(expiresAt - now - 300000, 30000);

        setTimeout(async () => {
            await this.refreshTokens();
        }, refreshTime);
    }

    isTokenValid() {
        if (!this.tokenSet || !this.tokenSet.expires_at) return false;
        return Date.now() < (this.tokenSet.expires_at * 1000 - 60000);
    }

    // Authentication
    async login() {
        try {
            this.code_verifier = generators.codeVerifier();
            const code_challenge = generators.codeChallenge(this.code_verifier);

            const authUrl = this.openidClient.authorizationUrl({
                scope: this.keycloakConfig.scope,
                code_challenge,
                code_challenge_method: 'S256',
            });

            const app = express();

            return new Promise((resolve, reject) => {
                this.localServer = app.listen(this.serverPort, () => {
                    console.log('Auth server listening on port 3000');
                });

                app.get('/callback', async (req, res) => {
                    try {
                        const params = this.openidClient.callbackParams(req);
                        this.tokenSet = await this.openidClient.callback(
                            this.keycloakConfig.redirect_uri, 
                            params, 
                            { code_verifier: this.code_verifier }
                        );

                        await this.storeTokens(this.tokenSet);
                        const userInfo = await this.openidClient.userinfo(this.tokenSet.access_token);
                        
                        res.send(`
                            <html><body style="text-align: center; padding: 50px; font-family: Arial;">
                                <h1 style="color: green;">✅ Authentication Successful</h1>
                                <p>You can close this window and return to the app.</p>
                                <script>setTimeout(() => window.close(), 2000);</script>
                            </body></html>
                        `);

                        this.localServer.close();
                        this.localServer = null;
                        
                        resolve(userInfo);
                    } catch (error) {
                        res.status(400).send(`
                            <html><body style="text-align: center; padding: 50px; font-family: Arial;">
                                <h1 style="color: red;">❌ Authentication Failed</h1>
                                <p>Please try again.</p>
                            </body></html>
                        `);
                        this.localServer.close();
                        this.localServer = null;
                        reject(error);
                    }
                });

                shell.openExternal(authUrl);
            });

        } catch (error) {
            console.error('Login error:', error);
            throw error;
        }
    }

    async logout() {
        try {
            if (this.tokenSet?.id_token) {
                const logoutUrl = this.openidClient.endSessionUrl({
                    id_token_hint: this.tokenSet.id_token,
                });
                await shell.openExternal(logoutUrl);
            }
            await this.clearStoredTokens();
            return { success: true, message: "👋 Logged out successfully" };
        } catch (error) {
            console.error('Logout error:', error);
            await this.clearStoredTokens();
            return { success: false, message: "Logout failed" };
        }
    }

    // User Info
    getAccessToken() {
        return this.tokenSet?.access_token;
    }

    async getUserInfo() {
        if (!this.tokenSet) return null;

        try {
            const token = this.getAccessToken();
            const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64').toString());
            const userInfo = await this.openidClient.userinfo(this.tokenSet.access_token);

            const realmRoles = payload.realm_access?.roles || [];
            const clientRoles = payload.resource_access?.[this.keycloakConfig.client_id]?.roles || [];
            const allRoles = [...realmRoles, ...clientRoles];
            
            const isAdmin = allRoles.some(role => 
                ['super-admin', 'system-admin', 'admin', 'administrator'].includes(role.toLowerCase())
            );

            return {
                ...userInfo,
                realmRoles,
                clientRoles,
                allRoles,
                isAdmin,
                department: payload.department || 'Not specified',
                tokenExpiry: this.tokenSet.expires_at ? new Date(this.tokenSet.expires_at * 1000).toISOString() : null
            };
        } catch (error) {
            console.error('Error getting user info:', error);
            return {
                name: 'Unknown',
                email: 'unknow@example.com',
                preferred_username: 'unknown',
                realmRoles: [],
                clientRoles: [],
                allRoles: [],
                isAdmin: false,
                department: 'Not specified'
            };
        }
    }

    async getTokenStatus() {
        if (!this.tokenSet) {
            return { hasTokens: false, isValid: false, message: 'No tokens available' };
        }
        
        return {
            hasTokens: true,
            isValid: this.isTokenValid(),
            expiresAt: this.tokenSet.expires_at ? new Date(this.tokenSet.expires_at * 1000) : null,
            refreshAvailable: !!this.tokenSet.refresh_token,
            message: this.isTokenValid() ? 'Tokens are valid' : 'Tokens have expired'
        };
    }

    async manualRefresh() {
        return await this.refreshTokens();
    }
}

module.exports = { AuthAPI };