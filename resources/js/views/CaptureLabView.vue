<template>
    <section class="stack">
        <article class="card">
            <h2>Capture Lab</h2>
            <p class="muted">
                Exercises camera, microphone, picker/file I/O, and attachment upload. Measurements are recorded to telemetry.
            </p>

            <label>
                Target Inspection
                <select v-model="selectedInspectionId">
                    <option disabled value="">Select inspection</option>
                    <option v-for="inspection in inspectionsStore.items" :key="inspection.id" :value="inspection.id">
                        {{ inspection.title }} ({{ inspection.id }})
                    </option>
                </select>
            </label>

            <div class="row wrap">
                <button class="btn" @click="capturePhoto">Capture Photo</button>
                <button class="btn btn-outline" @click="recordVideo">Record Video</button>
                <button class="btn btn-outline" @click="pickFile">Pick File</button>
            </div>

            <div class="row wrap">
                <button class="btn" @click="startAudio" :disabled="recordingState === 'recording'">Start Audio</button>
                <button class="btn btn-outline" @click="pauseAudio" :disabled="recordingState !== 'recording'">Pause Audio</button>
                <button class="btn btn-outline" @click="resumeAudio" :disabled="recordingState !== 'paused'">Resume Audio</button>
                <button class="btn btn-outline" @click="stopAudio" :disabled="recordingState === 'idle'">Stop Audio</button>
            </div>

            <p class="muted">Audio state: <strong>{{ recordingState }}</strong></p>

            <p class="error" v-if="errorMessage">{{ errorMessage }}</p>
            <p class="muted" v-if="statusMessage">{{ statusMessage }}</p>
        </article>

        <article class="card">
            <h3>File Move/Copy Probe</h3>
            <p class="muted">Use native paths when running on device.</p>

            <div class="stack">
                <label>
                    Source Path
                    <input v-model="fileProbe.sourcePath" type="text" placeholder="/path/to/source.file" />
                </label>
                <label>
                    Destination Path
                    <input v-model="fileProbe.destinationPath" type="text" placeholder="/path/to/destination.file" />
                </label>

                <div class="row wrap">
                    <button class="btn btn-outline" @click="copyPath">Copy Path</button>
                    <button class="btn btn-outline" @click="movePath">Move Path</button>
                </div>
            </div>

            <pre class="code-block" v-if="fileProbeResult">{{ fileProbeResult }}</pre>
        </article>

        <article class="card">
            <h3>Captured Artifacts</h3>
            <p class="muted" v-if="artifacts.length === 0">No artifacts yet.</p>

            <div class="list" v-else>
                <div class="list-item stack" v-for="artifact in artifacts" :key="artifact.id">
                    <div class="row between">
                        <div>
                            <strong>{{ artifact.kind.toUpperCase() }}</strong>
                            <small class="muted">{{ artifact.source }} | {{ artifact.fileName || artifact.path || 'no-path' }}</small>
                        </div>
                        <span class="badge" :class="artifact.uploadStateClass">{{ artifact.uploadState }}</span>
                    </div>

                    <div class="row wrap">
                        <button class="btn" @click="uploadArtifact(artifact)">Upload</button>
                        <button class="btn btn-outline" @click="removeArtifact(artifact.id)">Remove</button>
                    </div>
                </div>
            </div>
        </article>
    </section>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import {
    cameraAdapter,
    fileAdapter,
    microphoneAdapter,
} from '@/adapters';
import { useInspectionsStore } from '@/stores/inspections';
import { trackTelemetry } from '@/services/telemetryService';

const inspectionsStore = useInspectionsStore();

const selectedInspectionId = ref('');
const artifacts = ref([]);
const errorMessage = ref('');
const statusMessage = ref('');
const recordingState = ref('idle');
const recordingStartedAt = ref(null);

const fileProbe = reactive({
    sourcePath: '',
    destinationPath: '',
});

const fileProbeResult = ref('');

const uploadStateClassMap = {
    ready: 'badge',
    uploaded: 'badge-ok',
    queued: 'badge-warn',
    failed: 'badge-warn',
};

onMounted(async () => {
    if (inspectionsStore.items.length === 0) {
        await inspectionsStore.fetchInspections();
    }

    if (inspectionsStore.items.length > 0) {
        selectedInspectionId.value = inspectionsStore.items[0].id;
    }
});

function makeArtifact({ kind, source, file = null, path = null, fileName = null, mimeType = null, meta = {} }) {
    const id = crypto.randomUUID ? crypto.randomUUID() : `artifact-${Date.now()}-${Math.random()}`;

    return {
        id,
        kind,
        source,
        file,
        path,
        fileName,
        mimeType,
        createdAt: new Date().toISOString(),
        createdAtMs: Date.now(),
        meta,
        uploadState: 'ready',
        uploadStateClass: uploadStateClassMap.ready,
    };
}

function setStatus(message = '', error = '') {
    statusMessage.value = message;
    errorMessage.value = error;
}

function removeArtifact(id) {
    artifacts.value = artifacts.value.filter((artifact) => artifact.id !== id);
}

async function capturePhoto() {
    setStatus('Opening camera...');
    const started = performance.now();

    try {
        const result = await cameraAdapter.capturePhoto();
        if (!result.ok) {
            setStatus('', result.error || 'Photo capture was cancelled.');
            return;
        }

        const elapsed = Math.round(performance.now() - started);
        await trackTelemetry('camera_capture_ms', elapsed, {
            source: result.source,
        });

        artifacts.value.unshift(
            makeArtifact({
                kind: 'photo',
                source: result.source,
                file: result.file || null,
                path: result.path || null,
                fileName: result.fileName || 'captured-photo.jpg',
                mimeType: result.mimeType || 'image/jpeg',
            })
        );

        setStatus(`Photo captured in ${elapsed}ms.`);
    } catch (error) {
        setStatus('', error?.message || 'Photo capture failed.');
    }
}

async function recordVideo() {
    setStatus('Opening video recorder...');
    const started = performance.now();

    try {
        const result = await cameraAdapter.recordVideo(20);
        if (!result.ok) {
            setStatus('', result.error || 'Video recording was cancelled.');
            return;
        }

        const elapsed = Math.round(performance.now() - started);
        await trackTelemetry('video_record_ms', elapsed, {
            source: result.source,
        });

        artifacts.value.unshift(
            makeArtifact({
                kind: 'file',
                source: result.source,
                file: result.file || null,
                path: result.path || null,
                fileName: result.fileName || 'captured-video.mp4',
                mimeType: result.mimeType || 'video/mp4',
            })
        );

        setStatus(`Video captured in ${elapsed}ms.`);
    } catch (error) {
        setStatus('', error?.message || 'Video recording failed.');
    }
}

async function startAudio() {
    setStatus('Starting audio recording...');

    const result = await microphoneAdapter.startRecording(`audio-${Date.now()}`);
    if (!result.ok) {
        setStatus('', 'Microphone recording is available only in native runtime.');
        return;
    }

    recordingState.value = 'recording';
    recordingStartedAt.value = Date.now();
    setStatus('Recording audio...');
}

async function pauseAudio() {
    await microphoneAdapter.pauseRecording();
    recordingState.value = 'paused';
    setStatus('Audio paused.');
}

async function resumeAudio() {
    await microphoneAdapter.resumeRecording();
    recordingState.value = 'recording';
    setStatus('Audio resumed.');
}

async function stopAudio() {
    setStatus('Stopping audio recording...');

    const result = await microphoneAdapter.stopRecording();
    if (!result.ok) {
        recordingState.value = 'idle';
        setStatus('', result.reason || 'Unable to stop recording.');
        return;
    }

    const duration = recordingStartedAt.value ? Date.now() - recordingStartedAt.value : 0;
    recordingState.value = 'idle';
    recordingStartedAt.value = null;

    artifacts.value.unshift(
        makeArtifact({
            kind: 'audio',
            source: result.source,
            path: result.path,
            fileName: 'recording.m4a',
            mimeType: result.mimeType || 'audio/m4a',
            meta: {
                recording_duration_ms: duration,
            },
        })
    );

    await trackTelemetry('audio_record_ms', duration, {
        source: result.source,
    });

    setStatus(`Audio recorded (${duration}ms).`);
}

async function pickFile() {
    setStatus('Opening file picker...');

    try {
        const file = await fileAdapter.pickFile();
        if (!file) {
            setStatus('', 'No file selected.');
            return;
        }

        artifacts.value.unshift(
            makeArtifact({
                kind: 'file',
                source: 'web',
                file,
                fileName: file.name,
                mimeType: file.type || 'application/octet-stream',
            })
        );

        setStatus(`Picked ${file.name}.`);
    } catch (error) {
        setStatus('', error?.message || 'File picking failed.');
    }
}

function toAttachmentType(kind) {
    if (kind === 'photo') {
        return 'photo';
    }

    if (kind === 'audio') {
        return 'audio';
    }

    return 'file';
}

async function uploadArtifact(artifact) {
    if (!selectedInspectionId.value) {
        setStatus('', 'Select an inspection first.');
        return;
    }

    setStatus(`Uploading ${artifact.kind}...`);

    const started = performance.now();
    artifact.uploadState = 'uploading';
    artifact.uploadStateClass = 'badge';

    try {
        const response = await inspectionsStore.uploadAttachment(selectedInspectionId.value, {
            type: toAttachmentType(artifact.kind),
            file: artifact.file,
            filePath: artifact.path,
            fileName: artifact.fileName,
            meta: {
                kind: artifact.kind,
                source: artifact.source,
                captured_at: artifact.createdAt,
                ...artifact.meta,
            },
        });

        const elapsed = Math.round(performance.now() - started);
        await trackTelemetry('attachment_upload_ms', elapsed, {
            kind: artifact.kind,
            mode: response.mode,
        });

        if (artifact.kind === 'photo') {
            await trackTelemetry('camera_capture_to_upload_ms', Date.now() - artifact.createdAtMs, {
                mode: response.mode,
            });
        }

        if (artifact.kind === 'audio') {
            await trackTelemetry('audio_record_to_upload_ms', Date.now() - artifact.createdAtMs, {
                mode: response.mode,
            });
        }

        artifact.uploadState = response.mode === 'online' ? 'uploaded' : 'queued';
        artifact.uploadStateClass =
            response.mode === 'online' ? uploadStateClassMap.uploaded : uploadStateClassMap.queued;

        setStatus(`${artifact.kind} upload ${response.mode} (${elapsed}ms).`);
    } catch (error) {
        artifact.uploadState = 'failed';
        artifact.uploadStateClass = uploadStateClassMap.failed;
        setStatus('', error?.message || 'Upload failed.');
    }
}

async function copyPath() {
    if (!fileProbe.sourcePath || !fileProbe.destinationPath) {
        setStatus('', 'Provide both source and destination path.');
        return;
    }

    const result = await fileAdapter.copyPath(fileProbe.sourcePath, fileProbe.destinationPath);
    fileProbeResult.value = JSON.stringify(result, null, 2);
}

async function movePath() {
    if (!fileProbe.sourcePath || !fileProbe.destinationPath) {
        setStatus('', 'Provide both source and destination path.');
        return;
    }

    const result = await fileAdapter.movePath(fileProbe.sourcePath, fileProbe.destinationPath);
    fileProbeResult.value = JSON.stringify(result, null, 2);
}
</script>