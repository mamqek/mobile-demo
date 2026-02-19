import { nativeRuntime, safeNativeCall } from '@/adapters/nativeRuntime';

export const browserAdapter = {
    async openExternal(url) {
        const success = await safeNativeCall(() => nativeRuntime.browser.open(url), false);
        if (success) {
            return true;
        }

        window.open(url, '_blank', 'noopener,noreferrer');
        return true;
    },

    async openInApp(url) {
        const success = await safeNativeCall(() => nativeRuntime.browser.inApp(url), false);
        if (success) {
            return true;
        }

        window.open(url, '_blank', 'noopener,noreferrer');
        return true;
    },

    async openAuth(url) {
        const success = await safeNativeCall(() => nativeRuntime.browser.auth(url), false);
        if (success) {
            return true;
        }

        window.open(url, '_blank', 'noopener,noreferrer');
        return true;
    },
};