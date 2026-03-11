import { defineStore } from 'pinia';
import { networkAdapter, secureStorageAdapter, systemAdapter } from '@/adapters';
import { apiClient, setApiToken } from '@/services/apiClient';
import { trackTelemetry } from '@/services/telemetryService';
import { normalizeErrorMessage } from '@/utils/normalizeErrorMessage';

const TOKEN_KEY = 'auth_token';
const SESSION_SNAPSHOT_KEY = 'nativephp_mobile_lab_session_v1';
const ALLOW_GUEST_MODE = String(import.meta.env.VITE_ALLOW_GUEST_MODE || 'true') !== 'false';

function safeParse(json, fallback) {
    try {
        return JSON.parse(json);
    } catch {
        return fallback;
    }
}

function readSnapshot() {
    const raw = localStorage.getItem(SESSION_SNAPSHOT_KEY);
    if (!raw) {
        return null;
    }

    const parsed = safeParse(raw, null);
    if (!parsed || typeof parsed !== 'object') {
        return null;
    }

    return parsed;
}

function writeSnapshot(snapshot) {
    localStorage.setItem(SESSION_SNAPSHOT_KEY, JSON.stringify(snapshot));
}

function clearSnapshot() {
    localStorage.removeItem(SESSION_SNAPSHOT_KEY);
}

export const useAuthStore = defineStore('auth', {
    state: () => ({
        token: null,
        user: null,
        mode: 'guest',
        sessionState: 'none',
        lastVerifiedAt: null,
        bootstrapSource: 'none',
        bootstrapped: false,
        loading: false,
        error: null,
    }),

    getters: {
        isAuthenticated(state) {
            return state.mode === 'authenticated' && Boolean(state.token);
        },
        hasToken(state) {
            return Boolean(state.token);
        },
        isGuest(state) {
            return state.mode !== 'authenticated';
        },
        sessionSnapshot(state) {
            return {
                mode: state.mode,
                session_state: state.sessionState,
                token_present: Boolean(state.token),
                user: state.user,
                last_verified_at: state.lastVerifiedAt,
                bootstrap_source: state.bootstrapSource,
                updated_at: new Date().toISOString(),
            };
        },
    },

    actions: {
        persistSnapshot() {
            writeSnapshot({
                mode: this.mode,
                session_state: this.sessionState,
                token_present: Boolean(this.token),
                user: this.user,
                last_verified_at: this.lastVerifiedAt,
                bootstrap_source: this.bootstrapSource,
                updated_at: new Date().toISOString(),
            });
        },

        applyGuestMode({
            error = null,
            sessionState = 'none',
            bootstrapSource = 'guest',
            clearToken = false,
        } = {}) {
            this.mode = 'guest';
            this.sessionState = sessionState;
            this.bootstrapSource = bootstrapSource;
            this.error = error;

            if (clearToken) {
                this.token = null;
                this.user = null;
                this.lastVerifiedAt = null;
                setApiToken(null);
            }

            this.persistSnapshot();
        },

        async clearLocalSession() {
            this.token = null;
            this.user = null;
            this.mode = 'guest';
            this.sessionState = 'none';
            this.lastVerifiedAt = null;
            this.bootstrapSource = 'local_clear';
            this.error = null;
            setApiToken(null);
            await secureStorageAdapter.delete(TOKEN_KEY);
            clearSnapshot();
        },

        async bootstrap() {
            if (this.bootstrapped) {
                return;
            }

            this.loading = true;
            this.error = null;

            try {
                const snapshot = readSnapshot();
                if (snapshot?.user) {
                    this.user = snapshot.user;
                    this.mode = snapshot.mode === 'authenticated' ? 'authenticated' : 'guest';
                    this.sessionState = snapshot.session_state || 'none';
                    this.lastVerifiedAt = snapshot.last_verified_at || null;
                    this.bootstrapSource = 'snapshot';
                }

                const storedToken = await secureStorageAdapter.get(TOKEN_KEY);
                if (!storedToken) {
                    this.applyGuestMode({
                        error: null,
                        sessionState: 'none',
                        bootstrapSource: snapshot ? 'snapshot_no_token' : 'empty',
                        clearToken: true,
                    });
                    return;
                }

                this.token = storedToken;
                this.mode = 'authenticated';
                setApiToken(storedToken);

                const isConnected = await networkAdapter.isConnected();
                if (!isConnected) {
                    this.sessionState = 'restored_offline';
                    this.bootstrapSource = this.user ? 'offline_snapshot' : 'offline_token_only';
                    this.error = 'Session restored in offline mode. API verification will happen when online.';
                    this.persistSnapshot();
                    return;
                }

                try {
                    const user = await apiClient.me();
                    this.user = user;
                    this.mode = 'authenticated';
                    this.sessionState = 'verified';
                    this.lastVerifiedAt = new Date().toISOString();
                    this.bootstrapSource = 'api';
                    this.error = null;
                    this.persistSnapshot();
                } catch (error) {
                    if (error?.status === 401) {
                        await this.forceLogout('Saved token is invalid (401). Continuing in guest mode.');
                        return;
                    }

                    this.mode = 'authenticated';
                    this.sessionState = 'restored_offline';
                    this.bootstrapSource = this.user ? 'api_error_with_snapshot' : 'api_error_token_only';
                    this.error = normalizeErrorMessage(
                        error,
                        'Could not verify session with API. Using local session snapshot.'
                    );
                    this.persistSnapshot();
                }
            } catch (error) {
                this.applyGuestMode({
                    error: normalizeErrorMessage(error, 'Unable to restore session.'),
                    sessionState: 'invalidated',
                    bootstrapSource: 'bootstrap_error',
                    clearToken: true,
                });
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
                this.mode = 'authenticated';
                this.sessionState = 'verified';
                this.lastVerifiedAt = new Date().toISOString();
                this.bootstrapSource = 'login';
                this.error = null;

                setApiToken(response.token);
                await secureStorageAdapter.set(TOKEN_KEY, response.token);
                this.persistSnapshot();

                const endedAt = performance.now();
                await trackTelemetry('login_rtt_ms', Math.round(endedAt - startedAt), {
                    platform,
                    email,
                });

                return true;
            } catch (error) {
                this.error = normalizeErrorMessage(error, 'Login failed.');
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
                await this.clearLocalSession();
                this.loading = false;
            }
        },

        async continueAsGuest() {
            if (!ALLOW_GUEST_MODE) {
                this.error = 'Guest mode is disabled by environment configuration.';
                return false;
            }

            await this.clearLocalSession();
            this.bootstrapSource = 'manual_guest';
            this.persistSnapshot();
            return true;
        },

        async forceLogout(reason = 'Session expired. Please login again.') {
            this.error = reason;
            this.mode = 'guest';
            this.sessionState = 'invalidated';
            this.bootstrapSource = 'force_logout';
            this.lastVerifiedAt = null;
            this.token = null;
            this.user = null;
            setApiToken(null);
            await secureStorageAdapter.delete(TOKEN_KEY);
            this.persistSnapshot();
        },
    },
});
