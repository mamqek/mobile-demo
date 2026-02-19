import { nativeRuntime, safeNativeCall } from '@/adapters/nativeRuntime';

function parseJsonPayload(raw, fallback = {}) {
    if (!raw || typeof raw !== 'string') {
        return fallback;
    }

    try {
        return JSON.parse(raw);
    } catch {
        return fallback;
    }
}

function browserFallbackInfo() {
    return {
        name: navigator.userAgent,
        model: 'web-browser',
        platform: navigator.platform || 'web',
        operatingSystem: 'web',
        osVersion: navigator.appVersion || 'unknown',
        manufacturer: 'unknown',
        isVirtual: false,
        memUsed: 0,
        webViewVersion: navigator.appVersion || 'unknown',
    };
}

export const deviceAdapter = {
    async vibrate() {
        const nativeResult = await safeNativeCall(() => nativeRuntime.device.vibrate(), null);

        if (nativeResult?.success) {
            return true;
        }

        if (navigator.vibrate) {
            navigator.vibrate(40);
            return true;
        }

        return false;
    },

    async flashlight() {
        return await safeNativeCall(() => nativeRuntime.device.flashlight(), {
            success: false,
            state: false,
        });
    },

    async getId() {
        const nativeResult = await safeNativeCall(() => nativeRuntime.device.getId(), null);
        if (nativeResult?.id) {
            return nativeResult.id;
        }

        return `${navigator.userAgent}-${navigator.language}`;
    },

    async getInfo() {
        const nativeResult = await safeNativeCall(() => nativeRuntime.device.getInfo(), null);

        if (nativeResult?.info) {
            return parseJsonPayload(nativeResult.info, browserFallbackInfo());
        }

        return browserFallbackInfo();
    },

    async getBatteryInfo() {
        const nativeResult = await safeNativeCall(() => nativeRuntime.device.getBatteryInfo(), null);

        if (nativeResult?.info) {
            return parseJsonPayload(nativeResult.info, {
                batteryLevel: null,
                isCharging: null,
            });
        }

        return {
            batteryLevel: null,
            isCharging: null,
        };
    },
};