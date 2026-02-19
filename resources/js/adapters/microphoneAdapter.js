import { nativeRuntime, safeNativeCall } from '@/adapters/nativeRuntime';

function waitForMicrophoneEvent(trigger, timeoutMs = 30000) {
    return new Promise((resolve, reject) => {
        let settled = false;

        const finish = (handler, payload) => {
            if (settled) {
                return;
            }

            settled = true;
            cleanup();
            handler(payload);
        };

        const onRecorded = (payload) => {
            finish(resolve, payload);
        };

        const onCancelled = () => {
            finish(() => reject(new Error('Recording cancelled.')));
        };

        const cleanup = () => {
            nativeRuntime.off(nativeRuntime.Events.Microphone.MicrophoneRecorded, onRecorded);
            nativeRuntime.off(nativeRuntime.Events.Microphone.MicrophoneCancelled, onCancelled);
            window.clearTimeout(timer);
        };

        nativeRuntime.on(nativeRuntime.Events.Microphone.MicrophoneRecorded, onRecorded);
        nativeRuntime.on(nativeRuntime.Events.Microphone.MicrophoneCancelled, onCancelled);

        const timer = window.setTimeout(() => {
            finish(() => reject(new Error('Timed out waiting for microphone event.')));
        }, timeoutMs);

        Promise.resolve(trigger()).catch((error) => {
            finish(() => reject(error));
        });
    });
}

export const microphoneAdapter = {
    async startRecording(id = null) {
        const nativeResult = await safeNativeCall(() => {
            if (id) {
                return nativeRuntime.microphone.record().id(id);
            }

            return nativeRuntime.microphone.record();
        }, null);

        if (nativeResult !== null) {
            return {
                ok: true,
                source: 'native',
            };
        }

        return {
            ok: false,
            source: 'web',
            reason: 'plugin_unavailable_in_browser',
        };
    },

    async pauseRecording() {
        return safeNativeCall(() => nativeRuntime.microphone.pause(), {
            success: false,
        });
    },

    async resumeRecording() {
        return safeNativeCall(() => nativeRuntime.microphone.resume(), {
            success: false,
        });
    },

    async getStatus() {
        return safeNativeCall(() => nativeRuntime.microphone.getStatus(), {
            status: 'unsupported',
        });
    },

    async stopRecording() {
        return safeNativeCall(
            async () => {
                const payload = await waitForMicrophoneEvent(() => nativeRuntime.microphone.stop());

                return {
                    ok: true,
                    source: 'native',
                    payload,
                    path: payload?.path || null,
                    mimeType: payload?.mimeType || 'audio/m4a',
                };
            },
            {
                ok: false,
                source: 'web',
                reason: 'plugin_unavailable_in_browser',
            }
        );
    },
};