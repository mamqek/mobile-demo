import { defineStore } from 'pinia';
import { apiClient } from '@/services/apiClient';
import { trackTelemetry } from '@/services/telemetryService';
import { useAuthStore } from '@/stores/auth';
import { networkAdapter } from '@/adapters';
import { normalizeErrorMessage } from '@/utils/normalizeErrorMessage';

const STORAGE_KEY = 'nativephp_mobile_lab_sync_queue_v1';
const RETRY_BASE_MS = 1500;
const RETRY_MAX_MS = 60000;

function nowIso() {
    return new Date().toISOString();
}

function safeParse(json, fallback) {
    try {
        return JSON.parse(json);
    } catch {
        return fallback;
    }
}

function buildId() {
    return crypto.randomUUID ? crypto.randomUUID() : `q-${Date.now()}-${Math.random()}`;
}

function nextRetryDelay(retryCount) {
    return Math.min(RETRY_BASE_MS * 2 ** retryCount, RETRY_MAX_MS);
}

function normalizeQueueItem(item) {
    return {
        id: item?.id || buildId(),
        op: item?.op || 'unknown',
        payload: item?.payload || {},
        status: item?.status || 'pending',
        retry_count: Number.isFinite(item?.retry_count) ? item.retry_count : 0,
        created_at: item?.created_at || nowIso(),
        next_retry_at: item?.next_retry_at || nowIso(),
        last_error: item?.last_error || null,
        sent_at: item?.sent_at || null,
        requires_auth: typeof item?.requires_auth === 'boolean' ? item.requires_auth : true,
        blocked_reason: item?.blocked_reason || null,
    };
}

export const useQueueStore = defineStore('queue', {
    state: () => ({
        items: [],
        initialized: false,
        flushing: false,
        lastFlushAt: null,
        lastFlushError: null,
    }),

    getters: {
        pendingItems(state) {
            return state.items.filter((item) => item.status === 'pending' || item.status === 'failed');
        },

        pendingCount() {
            return this.pendingItems.length;
        },
    },

    actions: {
        initialize() {
            if (this.initialized) {
                return;
            }

            const raw = localStorage.getItem(STORAGE_KEY);
            const parsed = safeParse(raw, []);
            this.items = Array.isArray(parsed) ? parsed.map((item) => normalizeQueueItem(item)) : [];
            this.initialized = true;
        },

        persist() {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(this.items));
        },

        enqueue(op, payload, options = {}) {
            this.initialize();

            const item = normalizeQueueItem({
                id: buildId(),
                op,
                payload,
                status: 'pending',
                retry_count: 0,
                created_at: nowIso(),
                next_retry_at: nowIso(),
                last_error: null,
                requires_auth: options.requiresAuth ?? true,
                blocked_reason: null,
            });

            this.items.unshift(item);
            this.persist();
            return item;
        },

        markSent(itemId) {
            const item = this.items.find((entry) => entry.id === itemId);
            if (!item) {
                return;
            }

            item.status = 'sent';
            item.last_error = null;
            item.blocked_reason = null;
            item.sent_at = nowIso();
            this.persist();
        },

        markFailed(itemId, message, blockedReason = null) {
            const item = this.items.find((entry) => entry.id === itemId);
            if (!item) {
                return;
            }

            item.status = 'failed';
            item.last_error = message || 'Unknown queue error';
            item.blocked_reason = blockedReason;

            if (blockedReason) {
                item.next_retry_at = nowIso();
            } else {
                item.retry_count += 1;
                item.next_retry_at = new Date(Date.now() + nextRetryDelay(item.retry_count)).toISOString();
            }

            this.persist();
        },

        retryNow(itemId) {
            const item = this.items.find((entry) => entry.id === itemId);
            if (!item) {
                return;
            }

            item.status = 'pending';
            item.next_retry_at = nowIso();
            item.blocked_reason = null;
            item.last_error = null;
            this.persist();
        },

        clearSent() {
            this.items = this.items.filter((item) => item.status !== 'sent');
            this.persist();
        },

        clearAllLocal() {
            this.items = [];
            this.lastFlushAt = null;
            this.lastFlushError = null;
            this.persist();
        },

        async flush() {
            this.initialize();

            if (this.flushing) {
                return {
                    flushed: 0,
                    skipped: true,
                };
            }

            const candidates = this.items.filter((item) => {
                if (item.status === 'pending') {
                    return true;
                }

                if (item.status === 'failed' && item.next_retry_at) {
                    return new Date(item.next_retry_at).getTime() <= Date.now();
                }

                return false;
            });

            if (candidates.length === 0) {
                return {
                    flushed: 0,
                    skipped: false,
                };
            }

            this.flushing = true;
            this.lastFlushError = null;
            const started = performance.now();
            const authStore = useAuthStore();

            try {
                const connected = await networkAdapter.isConnected();
                if (!connected) {
                    const message = 'Offline: queue flush deferred until connectivity is restored.';
                    this.lastFlushError = message;

                    for (const item of candidates) {
                        this.markFailed(item.id, message, 'offline');
                    }

                    return {
                        flushed: 0,
                        skipped: false,
                        blocked: candidates.length,
                    };
                }

                const authBlocked = candidates.filter(
                    (item) => item.requires_auth && !authStore.hasToken
                );
                const blockedIds = new Set(authBlocked.map((item) => item.id));

                for (const item of authBlocked) {
                    this.markFailed(
                        item.id,
                        'Authentication required before this queue item can sync.',
                        'auth_required'
                    );
                }

                const ready = candidates.filter((item) => !blockedIds.has(item.id));
                if (ready.length === 0) {
                    this.lastFlushError = 'Queue has auth-required items. Sign in to continue sync.';
                    return {
                        flushed: 0,
                        skipped: false,
                        blocked: authBlocked.length,
                    };
                }

                const operations = ready.map((item) => {
                    const payload = item.payload || {};

                    return {
                        op: item.op,
                        client_id: payload.client_id || item.id,
                        inspection_id: payload.inspection_id || null,
                        payload,
                    };
                });

                const response = await apiClient.syncBatch(operations);
                const resultMap = new Map(
                    (response.results || []).map((result) => [result.client_id, result])
                );

                for (const item of ready) {
                    const clientId = item.payload?.client_id || item.id;
                    const syncResult = resultMap.get(clientId);

                    if (syncResult?.status === 'ok') {
                        this.markSent(item.id);
                    } else {
                        this.markFailed(item.id, 'Server returned non-ok status');
                    }
                }

                this.lastFlushAt = nowIso();

                const duration = Math.round(performance.now() - started);
                await trackTelemetry('queue_flush_latency_ms', duration, {
                    operation_count: operations.length,
                });

                return {
                    flushed: ready.length,
                    skipped: false,
                };
            } catch (error) {
                const message = normalizeErrorMessage(error, 'Queue flush failed.');
                this.lastFlushError = message;

                if (error?.status === 401) {
                    for (const item of candidates) {
                        this.markFailed(
                            item.id,
                            'Authentication required before this queue item can sync.',
                            'auth_required'
                        );
                    }

                    await authStore.forceLogout('API returned 401 during queue sync. Continuing in guest mode.');
                } else {
                    for (const item of candidates) {
                        this.markFailed(item.id, message);
                    }
                }

                return {
                    flushed: 0,
                    skipped: false,
                    error: message,
                };
            } finally {
                this.flushing = false;
            }
        },
    },
});
