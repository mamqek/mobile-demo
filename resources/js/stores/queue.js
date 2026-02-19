import { defineStore } from 'pinia';
import { apiClient } from '@/services/apiClient';
import { trackTelemetry } from '@/services/telemetryService';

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
            this.items = Array.isArray(parsed) ? parsed : [];
            this.initialized = true;
        },

        persist() {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(this.items));
        },

        enqueue(op, payload) {
            this.initialize();

            const item = {
                id: buildId(),
                op,
                payload,
                status: 'pending',
                retry_count: 0,
                created_at: nowIso(),
                next_retry_at: nowIso(),
                last_error: null,
            };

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
            item.sent_at = nowIso();
            this.persist();
        },

        markFailed(itemId, message) {
            const item = this.items.find((entry) => entry.id === itemId);
            if (!item) {
                return;
            }

            item.status = 'failed';
            item.retry_count += 1;
            item.last_error = message || 'Unknown queue error';
            item.next_retry_at = new Date(Date.now() + nextRetryDelay(item.retry_count)).toISOString();
            this.persist();
        },

        retryNow(itemId) {
            const item = this.items.find((entry) => entry.id === itemId);
            if (!item) {
                return;
            }

            item.status = 'pending';
            item.next_retry_at = nowIso();
            this.persist();
        },

        clearSent() {
            this.items = this.items.filter((item) => item.status !== 'sent');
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

            try {
                const operations = candidates.map((item) => {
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

                for (const item of candidates) {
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
                    flushed: operations.length,
                    skipped: false,
                };
            } catch (error) {
                const message = error?.message || 'Queue flush failed.';
                this.lastFlushError = message;

                for (const item of candidates) {
                    this.markFailed(item.id, message);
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