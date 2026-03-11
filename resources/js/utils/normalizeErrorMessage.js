export function normalizeErrorMessage(error, fallback = 'Unexpected error.') {
    if (!error) {
        return fallback;
    }

    if (typeof error === 'string') {
        return error;
    }

    if (typeof error?.message === 'string' && error.message.length > 0) {
        return error.message;
    }

    if (typeof error?.error === 'string' && error.error.length > 0) {
        return error.error;
    }

    if (typeof error?.response?.data?.message === 'string') {
        return error.response.data.message;
    }

    try {
        const serialized = JSON.stringify(error);
        return serialized && serialized !== '{}' ? serialized : fallback;
    } catch {
        return fallback;
    }
}
