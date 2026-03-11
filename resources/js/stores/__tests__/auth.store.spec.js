import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';

const mocks = vi.hoisted(() => ({
    secureStorageAdapter: {
        get: vi.fn(),
        set: vi.fn(),
        delete: vi.fn(),
    },
    networkAdapter: {
        isConnected: vi.fn(),
    },
    systemAdapter: {
        getPlatform: vi.fn(),
    },
    apiClient: {
        me: vi.fn(),
        login: vi.fn(),
        logout: vi.fn(),
    },
}));

vi.mock('@/adapters', () => ({
    secureStorageAdapter: mocks.secureStorageAdapter,
    networkAdapter: mocks.networkAdapter,
    systemAdapter: mocks.systemAdapter,
}));

vi.mock('@/services/apiClient', () => ({
    apiClient: mocks.apiClient,
    setApiToken: vi.fn(),
}));

vi.mock('@/services/telemetryService', () => ({
    trackTelemetry: vi.fn(),
}));

import { useAuthStore } from '@/stores/auth';

function setSessionSnapshot(snapshot) {
    localStorage.setItem('nativephp_mobile_lab_session_v1', JSON.stringify(snapshot));
}

describe('auth store session durability', () => {
    beforeEach(() => {
        setActivePinia(createPinia());
        localStorage.clear();

        mocks.secureStorageAdapter.get.mockReset();
        mocks.secureStorageAdapter.set.mockReset();
        mocks.secureStorageAdapter.delete.mockReset();
        mocks.networkAdapter.isConnected.mockReset();
        mocks.systemAdapter.getPlatform.mockReset();
        mocks.apiClient.me.mockReset();
        mocks.apiClient.login.mockReset();
        mocks.apiClient.logout.mockReset();

        mocks.secureStorageAdapter.get.mockResolvedValue(null);
        mocks.secureStorageAdapter.set.mockResolvedValue(true);
        mocks.secureStorageAdapter.delete.mockResolvedValue(true);
        mocks.networkAdapter.isConnected.mockResolvedValue(true);
        mocks.systemAdapter.getPlatform.mockResolvedValue('android');
    });

    it('restores authenticated session snapshot while offline', async () => {
        setSessionSnapshot({
            mode: 'authenticated',
            session_state: 'verified',
            user: { id: 1, name: 'Demo', email: 'user@example.com' },
            last_verified_at: '2026-02-19T00:00:00.000Z',
            bootstrap_source: 'api',
        });
        mocks.secureStorageAdapter.get.mockResolvedValue('token-123');
        mocks.networkAdapter.isConnected.mockResolvedValue(false);

        const store = useAuthStore();
        await store.bootstrap();

        expect(store.mode).toBe('authenticated');
        expect(store.sessionState).toBe('restored_offline');
        expect(store.token).toBe('token-123');
        expect(store.user?.email).toBe('user@example.com');
    });

    it('downgrades to guest mode on confirmed 401 during bootstrap', async () => {
        setSessionSnapshot({
            mode: 'authenticated',
            session_state: 'verified',
            user: { id: 1, name: 'Demo', email: 'user@example.com' },
        });
        mocks.secureStorageAdapter.get.mockResolvedValue('token-401');
        mocks.networkAdapter.isConnected.mockResolvedValue(true);
        mocks.apiClient.me.mockRejectedValue(Object.assign(new Error('Unauthorized'), { status: 401 }));

        const store = useAuthStore();
        await store.bootstrap();

        expect(store.mode).toBe('guest');
        expect(store.sessionState).toBe('invalidated');
        expect(store.token).toBeNull();
    });
});
