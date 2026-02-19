import { nativeRuntime, safeNativeCall } from '@/adapters/nativeRuntime';

function normalizeStatus(result) {
    if (result && typeof result.connected === 'boolean') {
        return {
            connected: result.connected,
            type: result.type || 'unknown',
            isExpensive: Boolean(result.isExpensive),
            isConstrained: Boolean(result.isConstrained),
        };
    }

    return {
        connected: navigator.onLine,
        type: navigator.onLine ? 'unknown' : 'offline',
        isExpensive: false,
        isConstrained: false,
    };
}

export const networkAdapter = {
    async getStatus() {
        const nativeStatus = await safeNativeCall(() => nativeRuntime.network.status(), null);
        return normalizeStatus(nativeStatus);
    },

    async isConnected() {
        const status = await this.getStatus();
        return status.connected;
    },

    subscribe(callback, intervalMs = 3000) {
        let last = null;
        let disposed = false;

        const emit = async () => {
            if (disposed) {
                return;
            }

            const status = await this.getStatus();
            const serialized = JSON.stringify(status);

            if (serialized !== last) {
                last = serialized;
                callback(status);
            }
        };

        const onlineListener = () => {
            void emit();
        };

        const offlineListener = () => {
            void emit();
        };

        window.addEventListener('online', onlineListener);
        window.addEventListener('offline', offlineListener);

        const timer = window.setInterval(() => {
            void emit();
        }, intervalMs);

        void emit();

        return () => {
            disposed = true;
            window.removeEventListener('online', onlineListener);
            window.removeEventListener('offline', offlineListener);
            window.clearInterval(timer);
        };
    },
};