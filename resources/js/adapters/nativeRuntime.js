import {
    Events,
    bridgeCall,
    browser,
    camera,
    device,
    dialog,
    file,
    microphone,
    network,
    off,
    on,
    secureStorage,
    share,
    system,
} from '#nativephp';

function userAgentIncludes(term) {
    return (navigator.userAgent || '').toLowerCase().includes(term);
}

export function looksLikeNativeRuntime() {
    if (typeof window === 'undefined') {
        return false;
    }

    if (window.location.protocol === 'php:') {
        return true;
    }

    if (userAgentIncludes('android') || userAgentIncludes('iphone') || userAgentIncludes('ipad')) {
        return true;
    }

    return false;
}

export async function safeNativeCall(callback, fallbackValue = null) {
    try {
        return await callback();
    } catch {
        return fallbackValue;
    }
}

export const nativeRuntime = {
    Events,
    bridgeCall,
    on,
    off,
    camera,
    microphone,
    file,
    secureStorage,
    network,
    device,
    system,
    share,
    dialog,
    browser,
};