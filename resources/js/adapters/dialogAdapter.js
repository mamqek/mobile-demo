import { nativeRuntime, safeNativeCall } from '@/adapters/nativeRuntime';

export const dialogAdapter = {
    async alert(title, message) {
        const nativeResult = await safeNativeCall(() => nativeRuntime.dialog.alert(title, message), null);
        if (nativeResult !== null) {
            return true;
        }

        window.alert(`${title}\n\n${message}`);
        return true;
    },

    async toast(message, duration = 'long') {
        const nativeResult = await safeNativeCall(
            () => nativeRuntime.dialog.toast(message, duration),
            null
        );

        if (nativeResult?.success) {
            return true;
        }

        console.info(`Toast: ${message}`);
        return true;
    },

    async confirm(title, message) {
        // Native dialog button callbacks are async events; for deterministic control flow,
        // use browser confirm in this benchmark app.
        return window.confirm(`${title}\n\n${message}`);
    },
};