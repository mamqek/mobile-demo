function unsupported(feature, extra = {}) {
    return {
        feature,
        supported: false,
        configured: false,
        reason: 'plugin_not_installed',
        message: `${feature} is not available in the base benchmark build.`,
        next_steps: [
            `Install the NativePHP ${feature} plugin package.`,
            'Add required environment configuration and credentials.',
            'Rebuild and rerun the native app.',
        ],
        ...extra,
    };
}

export const geolocationAdapter = {
    async check() {
        return unsupported('geolocation');
    },
};

export const pushAdapter = {
    async check() {
        const provider = String(import.meta.env.VITE_PUSH_PROVIDER || 'none').toLowerCase();

        // Extension marker:
        // Replace this branch with real provider registration/token handlers
        // once the push plugin (for example Firebase) is installed.
        if (provider === 'none') {
            return unsupported('push', {
                reason: 'provider_not_configured',
                message: 'Push provider is disabled (VITE_PUSH_PROVIDER=none).',
                next_steps: [
                    'Set VITE_PUSH_PROVIDER to your push provider (for example: firebase).',
                    'Install the corresponding NativePHP push plugin.',
                    'Provide provider credentials and rebuild native app.',
                ],
            });
        }

        return unsupported('push', {
            reason: 'provider_configured_plugin_missing',
            message: `Push provider "${provider}" is configured, but plugin wiring is not installed in this benchmark.`,
            next_steps: [
                `Install NativePHP plugin support for ${provider}.`,
                'Configure native platform credentials (Android/iOS).',
                'Implement registration and token refresh handlers in adapters.',
            ],
        });
    },
};

export const scannerAdapter = {
    async check() {
        return unsupported('scanner');
    },
};
