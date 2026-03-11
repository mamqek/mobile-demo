import axios from 'axios';

const DEFAULT_BASE_URL = 'http://127.0.0.1:8000/api/v1';

const baseURL = (import.meta.env.VITE_API_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, '');

const client = axios.create({
    baseURL,
    timeout: 20000,
    headers: {
        Accept: 'application/json',
    },
});

let unauthorizedHandler = null;

client.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error?.response?.status === 401 && typeof unauthorizedHandler === 'function') {
            unauthorizedHandler();
        }

        return Promise.reject(error);
    }
);

function extractErrorMessage(error, fallback = 'Request failed.') {
    if (!error) {
        return fallback;
    }

    const responseMessage = error?.response?.data?.message;
    if (responseMessage) {
        return responseMessage;
    }

    if (error?.message) {
        return error.message;
    }

    return fallback;
}

function toApiError(error, fallback = 'Request failed.') {
    const wrapped = new Error(extractErrorMessage(error, fallback));
    wrapped.status = error?.response?.status ?? null;
    wrapped.code = error?.code ?? null;
    wrapped.details = error?.response?.data ?? null;
    wrapped.isNetworkError = !error?.response;
    return wrapped;
}

export function setApiToken(token) {
    if (token) {
        client.defaults.headers.common.Authorization = `Bearer ${token}`;
        return;
    }

    delete client.defaults.headers.common.Authorization;
}

export function setUnauthorizedHandler(handler) {
    unauthorizedHandler = handler;
}

async function resolveUploadFile(file, filePath, fileName = 'attachment.bin') {
    if (file instanceof File || file instanceof Blob) {
        return {
            blob: file,
            fileName,
        };
    }

    if (typeof filePath === 'string' && filePath.length > 0) {
        const response = await fetch(filePath);
        if (!response.ok) {
            throw new Error(`Failed to read attachment path: ${filePath}`);
        }

        const blob = await response.blob();
        const safeName = fileName || filePath.split(/[\\/]/).pop() || 'attachment.bin';

        return {
            blob,
            fileName: safeName,
        };
    }

    throw new Error('Attachment file is required.');
}

export const apiClient = {
    baseURL,

    async login(payload) {
        try {
            const response = await client.post('/auth/login', payload);
            return response.data;
        } catch (error) {
            throw toApiError(error, 'Login failed.');
        }
    },

    async logout() {
        try {
            const response = await client.post('/auth/logout');
            return response.data;
        } catch (error) {
            throw toApiError(error, 'Logout failed.');
        }
    },

    async me() {
        try {
            const response = await client.get('/me');
            return response.data;
        } catch (error) {
            throw toApiError(error, 'Unable to load current user.');
        }
    },

    async listInspections() {
        try {
            const response = await client.get('/inspections');
            return response.data;
        } catch (error) {
            throw toApiError(error, 'Unable to fetch inspections.');
        }
    },

    async createInspection(payload) {
        try {
            const response = await client.post('/inspections', payload);
            return response.data;
        } catch (error) {
            throw toApiError(error, 'Unable to create inspection.');
        }
    },

    async uploadAttachment(inspectionId, payload) {
        try {
            const { blob, fileName } = await resolveUploadFile(
                payload.file,
                payload.filePath,
                payload.fileName
            );

            const form = new FormData();
            form.append('type', payload.type);
            form.append('file', blob, fileName);

            if (payload.meta !== undefined) {
                form.append('meta', JSON.stringify(payload.meta));
            }

            const response = await client.post(`/inspections/${inspectionId}/attachments`, form, {
                headers: {
                    'Content-Type': 'multipart/form-data',
                },
            });

            return response.data;
        } catch (error) {
            throw toApiError(error, 'Unable to upload attachment.');
        }
    },

    async syncBatch(operations) {
        try {
            const response = await client.post('/sync/batch', { operations });
            return response.data;
        } catch (error) {
            throw toApiError(error, 'Batch sync failed.');
        }
    },

    async sendTelemetry(payload) {
        try {
            const response = await client.post('/bench/telemetry', payload);
            return response.data;
        } catch (error) {
            throw toApiError(error, 'Telemetry upload failed.');
        }
    },
};
