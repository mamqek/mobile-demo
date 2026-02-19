import { defineStore } from 'pinia';
import { apiClient } from '@/services/apiClient';
import { networkAdapter } from '@/adapters';
import { useQueueStore } from '@/stores/queue';

function buildTempId() {
    return `tmp-${Date.now()}-${Math.round(Math.random() * 1000)}`;
}

export const useInspectionsStore = defineStore('inspections', {
    state: () => ({
        items: [],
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
        async fetchInspections() {
            this.loading = true;
            this.error = null;

            try {
                const response = await apiClient.listInspections();
                this.items = response.data || [];
                return this.items;
            } catch (error) {
                this.error = error?.message || 'Unable to fetch inspections.';
                return [];
            } finally {
                this.loading = false;
            }
        },

        async createInspection(payload) {
            this.error = null;

            const queueStore = useQueueStore();
            const online = await networkAdapter.isConnected();
            const clientId = payload.client_id || buildTempId();

            const requestPayload = {
                client_id: clientId,
                title: payload.title,
                notes: payload.notes || null,
                captured_at: payload.captured_at || new Date().toISOString(),
                device_info: payload.device_info || {},
                status: payload.status || 'draft',
            };

            if (!online) {
                queueStore.enqueue('upsert_inspection', requestPayload);

                const localRecord = {
                    id: clientId,
                    title: requestPayload.title,
                    status: 'draft',
                    updated_at: new Date().toISOString(),
                };

                this.items.unshift(localRecord);
                this.lastCreatedId = clientId;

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

                return {
                    mode: 'online',
                    data: created,
                };
            } catch (error) {
                this.error = error?.message || 'Unable to create inspection.';
                throw error;
            }
        },

        async uploadAttachment(inspectionId, payload) {
            this.error = null;

            const queueStore = useQueueStore();
            const online = await networkAdapter.isConnected();

            if (!online) {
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
                });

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
                this.error = error?.message || 'Unable to upload attachment.';
                throw error;
            }
        },
    },
});