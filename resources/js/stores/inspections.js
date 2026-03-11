import { defineStore } from 'pinia';
import { apiClient } from '@/services/apiClient';
import { networkAdapter } from '@/adapters';
import { useQueueStore } from '@/stores/queue';
import { useAuthStore } from '@/stores/auth';
import { normalizeErrorMessage } from '@/utils/normalizeErrorMessage';

const STORAGE_KEY = 'nativephp_mobile_lab_inspections_cache_v1';

function safeParse(json, fallback) {
    try {
        return JSON.parse(json);
    } catch {
        return fallback;
    }
}

function buildTempId() {
    return `tmp-${Date.now()}-${Math.round(Math.random() * 1000)}`;
}

export const useInspectionsStore = defineStore('inspections', {
    state: () => ({
        items: [],
        initialized: false,
        loading: false,
        error: null,
        lastCreatedId: null,
    }),

    getters: {
        byId(state) {
            return (id) => state.items.find((item) => item.id === id) || null;
        },
    },

    actions: {
        initializeCache() {
            if (this.initialized) {
                return;
            }

            const raw = localStorage.getItem(STORAGE_KEY);
            const parsed = safeParse(raw, []);
            this.items = Array.isArray(parsed) ? parsed : [];
            this.initialized = true;
        },

        persistCache() {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(this.items));
        },

        clearLocalCache() {
            this.items = [];
            this.lastCreatedId = null;
            localStorage.removeItem(STORAGE_KEY);
        },

        async fetchInspections() {
            this.initializeCache();
            this.loading = true;
            this.error = null;
            const authStore = useAuthStore();

            if (!authStore.hasToken) {
                this.loading = false;
                return this.items;
            }

            try {
                const response = await apiClient.listInspections();
                this.items = response.data || [];
                this.persistCache();
                return this.items;
            } catch (error) {
                if (error?.status === 401) {
                    await authStore.forceLogout('Inspection fetch returned 401. Guest mode is still available.');
                }

                this.error = normalizeErrorMessage(error, 'Unable to fetch inspections.');
                return this.items;
            } finally {
                this.loading = false;
            }
        },

        async createInspection(payload) {
            this.initializeCache();
            this.error = null;

            const queueStore = useQueueStore();
            const authStore = useAuthStore();
            const online = await networkAdapter.isConnected();
            const canUseApi = online && authStore.hasToken;
            const clientId = payload.client_id || buildTempId();

            const requestPayload = {
                client_id: clientId,
                title: payload.title,
                notes: payload.notes || null,
                captured_at: payload.captured_at || new Date().toISOString(),
                device_info: payload.device_info || {},
                status: payload.status || 'draft',
            };

            if (!canUseApi) {
                queueStore.enqueue('upsert_inspection', requestPayload, { requiresAuth: true });

                const localRecord = {
                    id: clientId,
                    title: requestPayload.title,
                    status: 'draft',
                    updated_at: new Date().toISOString(),
                };

                this.items.unshift(localRecord);
                this.lastCreatedId = clientId;
                this.persistCache();

                return {
                    mode: 'queued',
                    data: localRecord,
                };
            }

            try {
                const response = await apiClient.createInspection(requestPayload);
                const created = {
                    id: response.data.id,
                    title: requestPayload.title,
                    status: response.data.status,
                    updated_at: new Date().toISOString(),
                };

                this.items.unshift(created);
                this.lastCreatedId = created.id;
                this.persistCache();

                return {
                    mode: 'online',
                    data: created,
                };
            } catch (error) {
                if (error?.status === 401) {
                    await authStore.forceLogout('Inspection create returned 401. Item stays available locally.');
                }

                this.error = normalizeErrorMessage(error, 'Unable to create inspection.');
                throw error;
            }
        },

        async uploadAttachment(inspectionId, payload) {
            this.error = null;

            const queueStore = useQueueStore();
            const authStore = useAuthStore();
            const online = await networkAdapter.isConnected();
            const canUseApi = online && authStore.hasToken;

            if (!canUseApi) {
                queueStore.enqueue('upload_attachment', {
                    inspection_id: inspectionId,
                    type: payload.type,
                    client_id: payload.client_id || buildTempId(),
                    payload: {
                        inspection_id: inspectionId,
                        type: payload.type,
                        file_name: payload.fileName || payload.file?.name || null,
                        source: payload.source || 'offline',
                    },
                }, { requiresAuth: true });

                return {
                    mode: 'queued',
                };
            }

            try {
                const response = await apiClient.uploadAttachment(inspectionId, payload);
                return {
                    mode: 'online',
                    data: response.data,
                };
            } catch (error) {
                if (error?.status === 401) {
                    await authStore.forceLogout('Attachment upload returned 401. Item was left in local flow.');
                }

                this.error = normalizeErrorMessage(error, 'Unable to upload attachment.');
                throw error;
            }
        },

        async createSampleInspection(source = 'capture_lab') {
            const timestamp = new Date();
            const readableStamp = timestamp.toISOString().replace('T', ' ').slice(0, 19);

            return this.createInspection({
                title: `Sample Inspection ${readableStamp}`,
                notes: 'Auto-generated from Capture Lab to unblock artifact upload testing.',
                captured_at: timestamp.toISOString(),
                device_info: {
                    source,
                    generated: true,
                },
            });
        },
    },
});
