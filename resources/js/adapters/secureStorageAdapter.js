import { nativeRuntime, safeNativeCall } from '@/adapters/nativeRuntime';

const PREFIX = 'nativephp_mobile_lab_';

function toKey(key) {
    return `${PREFIX}${key}`;
}

export const secureStorageAdapter = {
    async set(key, value) {
        const serialized = value === null ? null : String(value);

        const nativeResult = await safeNativeCall(
            () => nativeRuntime.secureStorage.set(toKey(key), serialized),
            null
        );

        if (nativeResult?.success) {
            return true;
        }

        if (serialized === null) {
            localStorage.removeItem(toKey(key));
        } else {
            localStorage.setItem(toKey(key), serialized);
        }

        return true;
    },

    async get(key) {
        const nativeResult = await safeNativeCall(() => nativeRuntime.secureStorage.get(toKey(key)), null);

        if (nativeResult && Object.prototype.hasOwnProperty.call(nativeResult, 'value')) {
            return nativeResult.value;
        }

        return localStorage.getItem(toKey(key));
    },

    async delete(key) {
        const nativeResult = await safeNativeCall(
            () => nativeRuntime.secureStorage.delete(toKey(key)),
            null
        );

        localStorage.removeItem(toKey(key));

        if (nativeResult && Object.prototype.hasOwnProperty.call(nativeResult, 'success')) {
            return Boolean(nativeResult.success);
        }

        return true;
    },
};