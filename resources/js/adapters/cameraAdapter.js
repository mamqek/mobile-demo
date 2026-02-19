import { nativeRuntime, safeNativeCall } from '@/adapters/nativeRuntime';

function pickFromInput({ accept, capture = null }) {
    return new Promise((resolve) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = accept;
        if (capture) {
            input.capture = capture;
        }

        input.addEventListener('change', () => {
            const file = input.files?.[0] || null;
            resolve(file);
        });

        input.click();
    });
}

function waitForNativeEvent(successEvent, cancelEvent, trigger, filter = null, timeoutMs = 25000) {
    return new Promise((resolve, reject) => {
        let settled = false;

        const done = (handler, payload) => {
            if (settled) {
                return;
            }

            settled = true;
            cleanup();
            handler(payload);
        };

        const onSuccess = (payload) => {
            if (typeof filter === 'function' && !filter(payload)) {
                return;
            }

            done(resolve, payload);
        };

        const onCancel = (payload) => {
            if (typeof filter === 'function' && !filter(payload)) {
                return;
            }

            done(() => reject(new Error('Cancelled by user.')), payload);
        };

        const cleanup = () => {
            nativeRuntime.off(successEvent, onSuccess);
            if (cancelEvent) {
                nativeRuntime.off(cancelEvent, onCancel);
            }
            window.clearTimeout(timer);
        };

        nativeRuntime.on(successEvent, onSuccess);
        if (cancelEvent) {
            nativeRuntime.on(cancelEvent, onCancel);
        }

        const timer = window.setTimeout(() => {
            done(() => reject(new Error('Timed out waiting for native response.')));
        }, timeoutMs);

        Promise.resolve(trigger()).catch((error) => {
            done(() => reject(error));
        });
    });
}

function eventMatchesId(payload, id) {
    if (!id) {
        return true;
    }

    if (!payload || typeof payload !== 'object') {
        return true;
    }

    if (!Object.prototype.hasOwnProperty.call(payload, 'id')) {
        return true;
    }

    return payload.id === id;
}

export const cameraAdapter = {
    async capturePhoto() {
        const requestId = `photo-${Date.now()}`;

        const nativeResult = await safeNativeCall(
            async () => {
                const payload = await waitForNativeEvent(
                    nativeRuntime.Events.Camera.PhotoTaken,
                    nativeRuntime.Events.Camera.PhotoCancelled,
                    () => nativeRuntime.camera.getPhoto().id(requestId),
                    (eventPayload) => eventMatchesId(eventPayload, requestId)
                );

                return {
                    ok: true,
                    source: 'native',
                    path: payload?.path || null,
                    payload,
                };
            },
            null
        );

        if (nativeResult?.ok) {
            return nativeResult;
        }

        const file = await pickFromInput({ accept: 'image/*', capture: 'environment' });
        if (!file) {
            return {
                ok: false,
                source: 'web',
                error: 'No file selected.',
            };
        }

        return {
            ok: true,
            source: 'web',
            file,
            fileName: file.name,
            mimeType: file.type,
        };
    },

    async recordVideo(maxDuration = 20) {
        const requestId = `video-${Date.now()}`;

        const nativeResult = await safeNativeCall(
            async () => {
                const payload = await waitForNativeEvent(
                    nativeRuntime.Events.Camera.VideoRecorded,
                    nativeRuntime.Events.Camera.VideoCancelled,
                    () => nativeRuntime.camera.recordVideo().id(requestId).maxDuration(maxDuration),
                    (eventPayload) => eventMatchesId(eventPayload, requestId)
                );

                return {
                    ok: true,
                    source: 'native',
                    path: payload?.path || null,
                    payload,
                };
            },
            null
        );

        if (nativeResult?.ok) {
            return nativeResult;
        }

        const file = await pickFromInput({ accept: 'video/*', capture: 'environment' });
        if (!file) {
            return {
                ok: false,
                source: 'web',
                error: 'No video selected.',
            };
        }

        return {
            ok: true,
            source: 'web',
            file,
            fileName: file.name,
            mimeType: file.type,
        };
    },

    async pickGalleryMedia() {
        const requestId = `gallery-${Date.now()}`;

        const nativeResult = await safeNativeCall(
            async () => {
                const payload = await waitForNativeEvent(
                    nativeRuntime.Events.Gallery.MediaSelected,
                    null,
                    () => nativeRuntime.camera.pickImages().all().multiple(false).id(requestId),
                    (eventPayload) => eventMatchesId(eventPayload, requestId)
                );

                return {
                    ok: true,
                    source: 'native',
                    payload,
                };
            },
            null
        );

        if (nativeResult?.ok) {
            return nativeResult;
        }

        const file = await pickFromInput({ accept: 'image/*,video/*' });
        if (!file) {
            return {
                ok: false,
                source: 'web',
                error: 'No media selected.',
            };
        }

        return {
            ok: true,
            source: 'web',
            file,
            fileName: file.name,
            mimeType: file.type,
        };
    },
};