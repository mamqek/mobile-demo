import { defineStore } from 'pinia';
import { secureStorageAdapter, systemAdapter } from '@/adapters';
import { apiClient, setApiToken } from '@/services/apiClient';
import { trackTelemetry } from '@/services/telemetryService';

const TOKEN_KEY = 'auth_token';

export const useAuthStore = defineStore('auth', {
    state: () => ({
        token: null,
        user: null,
        bootstrapped: false,
        loading: false,
        error: null,
    }),

    getters: {
        isAuthenticated(state) {
            return Boolean(state.token && state.user);
        },
    },

    actions: {
        async bootstrap() {
            if (this.bootstrapped) {
                return;
            }

            this.loading = true;
            this.error = null;

            try {
                const storedToken = await secureStorageAdapter.get(TOKEN_KEY);
                if (!storedToken) {
                    this.token = null;
                    this.user = null;
                    setApiToken(null);
                    return;
                }

                this.token = storedToken;
                setApiToken(storedToken);

                const user = await apiClient.me();
                this.user = user;
            } catch (error) {
                this.token = null;
                this.user = null;
                setApiToken(null);
                await secureStorageAdapter.delete(TOKEN_KEY);
                this.error = error?.message || 'Unable to restore session.';
            } finally {
                this.loading = false;
                this.bootstrapped = true;
            }
        },

        async login({ email, password, deviceName }) {
            this.loading = true;
            this.error = null;

            const startedAt = performance.now();

            try {
                const platform = await systemAdapter.getPlatform();

                const response = await apiClient.login({
                    email,
                    password,
                    device_name: deviceName || `${platform}-device`,
                });

                this.token = response.token;
                this.user = response.user;

                setApiToken(response.token);
                await secureStorageAdapter.set(TOKEN_KEY, response.token);

                const endedAt = performance.now();
                await trackTelemetry('login_rtt_ms', Math.round(endedAt - startedAt), {
                    platform,
                    email,
                });

                return true;
            } catch (error) {
                this.error = error?.message || 'Login failed.';
                return false;
            } finally {
                this.loading = false;
            }
        },

        async logout() {
            this.loading = true;

            try {
                if (this.token) {
                    await apiClient.logout();
                }
            } catch {
                // local cleanup still happens even if API logout fails
            } finally {
                this.token = null;
                this.user = null;
                this.error = null;
                setApiToken(null);
                await secureStorageAdapter.delete(TOKEN_KEY);
                this.loading = false;
            }
        },

        async forceLogout(reason = 'Session expired. Please login again.') {
            this.error = reason;
            this.token = null;
            this.user = null;
            setApiToken(null);
            await secureStorageAdapter.delete(TOKEN_KEY);
        },
    },
});