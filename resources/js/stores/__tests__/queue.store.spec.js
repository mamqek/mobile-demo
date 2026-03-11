import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';

const mocks = vi.hoisted(() => ({
    apiClient: {
        syncBatch: vi.fn(),
    },
    networkAdapter: {
        isConnected: vi.fn(),
    },
    authStoreMock: {
        hasToken: false,
        forceLogout: vi.fn(),
    },
}));

vi.mock('@/services/apiClient', () => ({
    apiClient: mocks.apiClient,
}));

vi.mock('@/services/telemetryService', () => ({
    trackTelemetry: vi.fn(),
}));

vi.mock('@/adapters', () => ({
    networkAdapter: mocks.networkAdapter,
}));

vi.mock('@/stores/auth', () => ({
    useAuthStore: () => mocks.authStoreMock,
}));

import { useQueueStore } from '@/stores/queue';

describe('queue store auth blocking', () => {
    beforeEach(() => {
        setActivePinia(createPinia());
        localStorage.clear();

        mocks.apiClient.syncBatch.mockReset();
        mocks.networkAdapter.isConnected.mockReset();
        mocks.authStoreMock.forceLogout.mockReset();

        mocks.authStoreMock.hasToken = false;
        mocks.networkAdapter.isConnected.mockResolvedValue(true);
    });

    it('marks queue items as auth_required when guest tries to flush', async () => {
        const store = useQueueStore();
        store.initialize();
        store.enqueue(
            'upsert_inspection',
            { client_id: 'tmp-1', title: 'Guest queued item' },
            { requiresAuth: true }
        );

        const result = await store.flush();

        expect(result.flushed).toBe(0);
        expect(store.items[0].status).toBe('failed');
        expect(store.items[0].blocked_reason).toBe('auth_required');
        expect(mocks.apiClient.syncBatch).not.toHaveBeenCalled();
    });

    it('sends queue items when auth token is present', async () => {
        mocks.authStoreMock.hasToken = true;
        mocks.apiClient.syncBatch.mockResolvedValue({
            results: [{ client_id: 'tmp-2', status: 'ok', server_id: 'srv-2' }],
        });

        const store = useQueueStore();
        store.initialize();
        store.enqueue(
            'upsert_inspection',
            { client_id: 'tmp-2', title: 'Auth queued item' },
            { requiresAuth: true }
        );

        const result = await store.flush();

        expect(result.flushed).toBe(1);
        expect(store.items[0].status).toBe('sent');
        expect(store.items[0].blocked_reason).toBeNull();
    });
});
