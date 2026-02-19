function unsupported() {
    return {
        supported: false,
        reason: 'plugin_not_installed',
    };
}

export const geolocationAdapter = {
    async check() {
        return unsupported();
    },
};

export const pushAdapter = {
    async check() {
        return unsupported();
    },
};

export const scannerAdapter = {
    async check() {
        return unsupported();
    },
};
