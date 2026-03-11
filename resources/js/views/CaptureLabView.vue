<template>
    <section class="stack">
        <article class="card" v-if="!hasInspections">
            <h3>No Inspections Available</h3>
            <p class="muted">
                Capture uploads require a target inspection. In guest/offline mode, you can create a local sample inspection and continue testing immediately.
            </p>

            <div class="row wrap">
                <button class="btn" @click="createQuickInspection" :disabled="quickCreating">
                    {{ quickCreating ? 'Creating...' : 'Create Local Sample Inspection' }}
                </button>
                <RouterLink class="btn btn-outline" to="/inspection">Open Inspection Detail</RouterLink>
            </div>
        </article>

        <article class="card">
            <h2>Capture Lab</h2>
            <p class="muted">
                Benchmarks camera/audio/file workflows. Artifacts persist across tab switches and app restarts as metadata.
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
            <p class="muted">Persisted artifacts: <strong>{{ captureLabStore.artifactCount }}</strong></p>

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
                            <small class="muted">{{ artifact.source }} | {{ artifact.file_name || artifact.path || 'no-path' }}</small>
                        </div>
                        <span class="badge" :class="artifact.upload_state_class">{{ artifact.upload_state }}</span>
                    </div>

                    <p class="muted">
                        restorable: {{ artifact.restorable ? 'yes' : 'no' }} |
                        captured: {{ artifact.created_at }}
                    </p>

                    <p class="error" v-if="artifactInlineMessage(artifact)">{{ artifactInlineMessage(artifact) }}</p>

                    <div class="row wrap">
                        <button class="btn" @click="uploadArtifact(artifact)" :disabled="isUploadDisabled(artifact)">
                            {{ artifact.upload_state === 'uploading' ? 'Uploading...' : 'Upload' }}
                        </button>
                        <button class="btn btn-outline" @click="removeArtifact(artifact.id)">Remove</button>
                    </div>
                </div>
            </div>
        </article>
    </section>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { cameraAdapter, fileAdapter, microphoneAdapter } from '@/adapters';
import { useAuthStore } from '@/stores/auth';
import { useCaptureLabStore } from '@/stores/captureLab';
import { useInspectionsStore } from '@/stores/inspections';
import { trackTelemetry } from '@/services/telemetryService';
import { normalizeErrorMessage } from '@/utils/normalizeErrorMessage';

const NON_RESTORABLE_WEB_FILE_MESSAGE =
    'Web file handles cannot be restored after app restart. Re-capture or pick again.';

const authStore = useAuthStore();
const captureLabStore = useCaptureLabStore();
const inspectionsStore = useInspectionsStore();

const artifacts = computed(() => captureLabStore.artifacts);
const hasInspections = computed(() => inspectionsStore.items.length > 0);

const selectedInspectionId = computed({
    get: () => captureLabStore.selectedInspectionId || '',
    set: (value) => {
        captureLabStore.setSelectedInspection(value || null);
    },
});

const quickCreating = ref(false);
const errorMessage = ref('');
const statusMessage = ref('');
const recordingState = ref('idle');
const recordingStartedAt = ref(null);

const fileProbe = reactive({
    sourcePath: '',
    destinationPath: '',
});

const fileProbeResult = ref('');

onMounted(async () => {
    inspectionsStore.initializeCache();
    captureLabStore.initialize();

    if (inspectionsStore.items.length === 0 || authStore.isAuthenticated) {
        await inspectionsStore.fetchInspections();
    }

    captureLabStore.ensureSelectedInspection(inspectionsStore.items);
});

watch(
    () => inspectionsStore.items.map((inspection) => String(inspection.id)).join('|'),
    () => {
        captureLabStore.ensureSelectedInspection(inspectionsStore.items);
    }
);

function setStatus(message = '', error = '') {
    statusMessage.value = message;
    errorMessage.value = error;
}

function removeArtifact(id) {
    captureLabStore.removeArtifact(id);
}

function artifactInlineMessage(artifact) {
    if (!selectedInspectionId.value) {
        return 'Select an inspection before uploading.';
    }

    if (artifact.upload_state === 'needs_recapture') {
        return artifact.upload_error || NON_RESTORABLE_WEB_FILE_MESSAGE;
    }

    if (artifact.upload_state === 'failed' || artifact.upload_state === 'queued') {
        return artifact.upload_error || '';
    }

    return '';
}

function isUploadDisabled(artifact) {
    return !selectedInspectionId.value || artifact.upload_state === 'uploading' || artifact.upload_state === 'needs_recapture';
}

async function createQuickInspection() {
    quickCreating.value = true;
    setStatus();

    try {
        const result = await inspectionsStore.createSampleInspection('capture_lab_quick_create');
        captureLabStore.ensureSelectedInspection(inspectionsStore.items);
        captureLabStore.setSelectedInspection(result?.data?.id || null);
        setStatus(`Sample inspection created in ${result.mode} mode and selected.`);
    } catch (error) {
        setStatus('', normalizeErrorMessage(error, 'Unable to create sample inspection.'));
    } finally {
        quickCreating.value = false;
    }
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

        captureLabStore.addArtifact({
            kind: 'photo',
            source: result.source,
            file: result.file || null,
            path: result.path || null,
            fileName: result.fileName || 'captured-photo.jpg',
            mimeType: result.mimeType || 'image/jpeg',
            createdAtMs: Date.now(),
        });

        setStatus(`Photo captured in ${elapsed}ms.`);
    } catch (error) {
        setStatus('', normalizeErrorMessage(error, 'Photo capture failed.'));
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

        captureLabStore.addArtifact({
            kind: 'file',
            source: result.source,
            file: result.file || null,
            path: result.path || null,
            fileName: result.fileName || 'captured-video.mp4',
            mimeType: result.mimeType || 'video/mp4',
            createdAtMs: Date.now(),
        });

        setStatus(`Video captured in ${elapsed}ms.`);
    } catch (error) {
        setStatus('', normalizeErrorMessage(error, 'Video recording failed.'));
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

    captureLabStore.addArtifact({
        kind: 'audio',
        source: result.source,
        path: result.path || null,
        fileName: 'recording.m4a',
        mimeType: result.mimeType || 'audio/m4a',
        createdAtMs: Date.now(),
        meta: {
            recording_duration_ms: duration,
        },
    });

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

        captureLabStore.addArtifact({
            kind: 'file',
            source: 'web',
            file,
            fileName: file.name,
            mimeType: file.type || 'application/octet-stream',
            createdAtMs: Date.now(),
        });

        setStatus(`Picked ${file.name}.`);
    } catch (error) {
        setStatus('', normalizeErrorMessage(error, 'File picking failed.'));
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
        captureLabStore.setUploadState(artifact.id, 'failed', 'Select an inspection first before upload.');
        return;
    }

    if (artifact.upload_state === 'needs_recapture') {
        return;
    }

    const runtimeFile = captureLabStore.getRuntimeFile(artifact.id);
    if (artifact.source === 'web' && !runtimeFile) {
        captureLabStore.setUploadState(artifact.id, 'needs_recapture', NON_RESTORABLE_WEB_FILE_MESSAGE);
        return;
    }

    setStatus(`Uploading ${artifact.kind}...`);
    captureLabStore.setUploadState(artifact.id, 'uploading', null);
    const started = performance.now();

    try {
        const response = await inspectionsStore.uploadAttachment(selectedInspectionId.value, {
            type: toAttachmentType(artifact.kind),
            file: artifact.source === 'web' ? runtimeFile : null,
            filePath: artifact.path,
            fileName: artifact.file_name,
            source: artifact.source,
            meta: {
                artifact_id: artifact.id,
                kind: artifact.kind,
                source: artifact.source,
                restorable: artifact.restorable,
                artifact_path: artifact.path || null,
                captured_at: artifact.created_at,
                ...artifact.meta,
            },
        });

        const elapsed = Math.round(performance.now() - started);
        await trackTelemetry('attachment_upload_ms', elapsed, {
            kind: artifact.kind,
            mode: response.mode,
        });

        if (artifact.kind === 'photo') {
            await trackTelemetry('camera_capture_to_upload_ms', Date.now() - artifact.created_at_ms, {
                mode: response.mode,
            });
        }

        if (artifact.kind === 'audio') {
            await trackTelemetry('audio_record_to_upload_ms', Date.now() - artifact.created_at_ms, {
                mode: response.mode,
            });
        }

        if (response.mode === 'queued') {
            captureLabStore.setUploadState(
                artifact.id,
                'queued',
                'Upload queued locally. Sign in and flush queue to sync.'
            );
        } else {
            captureLabStore.setUploadState(artifact.id, 'uploaded', null);
        }

        setStatus(`${artifact.kind} upload ${response.mode} (${elapsed}ms).`);
    } catch (error) {
        const message = normalizeErrorMessage(error, 'Upload failed.');
        captureLabStore.setUploadState(artifact.id, 'failed', message);
        setStatus('', message);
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
