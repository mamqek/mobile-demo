import { nativeRuntime, safeNativeCall } from '@/adapters/nativeRuntime';

function fallbackPlatform() {
    const ua = (navigator.userAgent || '').toLowerCase();
    if (ua.includes('android')) {
        return 'android';
    }

    if (ua.includes('iphone') || ua.includes('ipad') || ua.includes('ios')) {
        return 'ios';
    }

    return 'web';
}

export const systemAdapter = {
    async getPlatform() {
        const isAndroid = await safeNativeCall(() => nativeRuntime.system.isAndroid(), false);
        if (isAndroid) {
            return 'android';
        }

        const isIos = await safeNativeCall(() => nativeRuntime.system.isIos(), false);
        if (isIos) {
            return 'ios';
        }

        return fallbackPlatform();
    },

    async openAppSettings() {
        const result = await safeNativeCall(
            () => nativeRuntime.bridgeCall('System.OpenAppSettings', {}),
            null
        );

        if (result && Object.prototype.hasOwnProperty.call(result, 'success')) {
            return Boolean(result.success);
        }

        return false;
    },

    subscribeLifecycle(callback) {
        const startedAt = new Date().toISOString();
        callback({
            event: 'start',
            at: startedAt,
        });

        const visibilityListener = () => {
            const event = document.visibilityState === 'hidden' ? 'pause' : 'resume';
            callback({ event, at: new Date().toISOString() });
        };

        const blurListener = () => {
            callback({ event: 'pause', at: new Date().toISOString() });
        };

        const focusListener = () => {
            callback({ event: 'resume', at: new Date().toISOString() });
        };

        const stopListener = () => {
            callback({ event: 'stop', at: new Date().toISOString() });
        };

        document.addEventListener('visibilitychange', visibilityListener);
        window.addEventListener('blur', blurListener);
        window.addEventListener('focus', focusListener);
        window.addEventListener('beforeunload', stopListener);

        return () => {
            document.removeEventListener('visibilitychange', visibilityListener);
            window.removeEventListener('blur', blurListener);
            window.removeEventListener('focus', focusListener);
            window.removeEventListener('beforeunload', stopListener);
        };
    },
};