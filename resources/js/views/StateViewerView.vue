<template>
    <section class="stack">
        <article class="card">
            <h2>State Viewer</h2>
            <p class="muted">
                Inspect local benchmark state: session snapshot, queue cache, inspection cache, runtime signals, and telemetry.
            </p>
            <div class="row wrap">
                <button class="btn" @click="refreshSnapshot">Refresh Snapshot</button>
                <button class="btn btn-outline" @click="exportSnapshot">Export JSON Report</button>
                <button class="btn btn-outline" @click="clearLocalCaches">Clear Local Caches</button>
            </div>
            <p class="muted" v-if="lastRefreshedAt">Last refreshed: {{ lastRefreshedAt }}</p>
            <p class="error" v-if="actionError">{{ actionError }}</p>
        </article>

        <article class="card">
            <h3>Auth Session</h3>
            <ul class="plain-list">
                <li>mode: <code>{{ snapshot.auth.mode }}</code></li>
                <li>session_state: <code>{{ snapshot.auth.sessionState }}</code></li>
                <li>token: <code>{{ snapshot.auth.tokenMasked }}</code></li>
                <li>bootstrap_source: <code>{{ snapshot.auth.bootstrapSource }}</code></li>
                <li>last_verified_at: <code>{{ snapshot.auth.lastVerifiedAt || 'n/a' }}</code></li>
                <li>user: <code>{{ snapshot.auth.user ? snapshot.auth.user.email : 'none' }}</code></li>
            </ul>
        </article>

        <article class="card">
            <h3>Queue Snapshot</h3>
            <p class="muted">
                Shows pending/failed/sent operations and blocked reasons, which helps validate offline/auth retry behavior.
            </p>
            <ul class="plain-list">
                <li>total: <code>{{ snapshot.queue.total }}</code></li>
                <li>pending: <code>{{ snapshot.queue.pending }}</code></li>
                <li>failed: <code>{{ snapshot.queue.failed }}</code></li>
                <li>sent: <code>{{ snapshot.queue.sent }}</code></li>
            </ul>
            <pre class="code-block">{{ snapshot.queue.items }}</pre>
        </article>

        <article class="card">
            <h3>Inspection Cache</h3>
            <p class="muted">
                Cached inspection list lets you continue exploring the app while offline or unsigned.
            </p>
            <pre class="code-block">{{ snapshot.inspections }}</pre>
        </article>

        <article class="card">
            <h3>Capture Lab Snapshot</h3>
            <p class="muted">
                Includes persisted capture artifacts, selected inspection, upload states, and runtime-only blob availability.
            </p>
            <pre class="code-block">{{ snapshot.capture }}</pre>
        </article>

        <article class="card">
            <h3>Telemetry Session</h3>
            <p class="muted">
                Telemetry is local-first; uploads are best-effort when authenticated and online.
            </p>
            <pre class="code-block">{{ snapshot.telemetry }}</pre>
        </article>

        <article class="card">
            <h3>Runtime Signals</h3>
            <pre class="code-block">{{ snapshot.runtime }}</pre>
        </article>

        <article class="card">
            <h3>Raw Combined Snapshot</h3>
            <pre class="code-block">{{ snapshot.raw }}</pre>
        </article>
    </section>
</template>

<script setup>
import { reactive, ref } from 'vue';
import { fileAdapter } from '@/adapters';
import { useAuthStore } from '@/stores/auth';
import { useQueueStore } from '@/stores/queue';
import { useInspectionsStore } from '@/stores/inspections';
import { useCaptureLabStore } from '@/stores/captureLab';
import { useRuntimeStore } from '@/stores/runtime';
import { clearTelemetrySession, getTelemetrySession } from '@/services/telemetryService';
import { normalizeErrorMessage } from '@/utils/normalizeErrorMessage';

const authStore = useAuthStore();
const queueStore = useQueueStore();
const inspectionsStore = useInspectionsStore();
const captureLabStore = useCaptureLabStore();
const runtimeStore = useRuntimeStore();

const lastRefreshedAt = ref('');
const actionError = ref('');
const snapshot = reactive({
    auth: {},
    queue: {},
    inspections: '',
    capture: '',
    telemetry: '',
    runtime: '',
    raw: '',
});

function maskToken(token) {
    if (!token) {
        return 'none';
    }

    if (token.length < 10) {
        return `${token.slice(0, 2)}***`;
    }

    return `${token.slice(0, 6)}...${token.slice(-4)}`;
}

function setSnapshot() {
    queueStore.initialize();
    inspectionsStore.initializeCache();
    captureLabStore.initialize();

    const queueItems = queueStore.items.map((item) => ({
        id: item.id,
        op: item.op,
        status: item.status,
        requires_auth: item.requires_auth,
        blocked_reason: item.blocked_reason,
        retry_count: item.retry_count,
        last_error: item.last_error,
        created_at: item.created_at,
        next_retry_at: item.next_retry_at,
    }));

    const combined = {
        auth: {
            mode: authStore.mode,
            sessionState: authStore.sessionState,
            tokenMasked: maskToken(authStore.token),
            bootstrapSource: authStore.bootstrapSource,
            lastVerifiedAt: authStore.lastVerifiedAt,
            user: authStore.user,
            error: authStore.error,
        },
        queue: {
            total: queueStore.items.length,
            pending: queueStore.items.filter((item) => item.status === 'pending').length,
            failed: queueStore.items.filter((item) => item.status === 'failed').length,
            sent: queueStore.items.filter((item) => item.status === 'sent').length,
            items: queueItems,
        },
        inspections: {
            count: inspectionsStore.items.length,
            items: inspectionsStore.items,
            last_created_id: inspectionsStore.lastCreatedId,
            error: inspectionsStore.error,
        },
        capture: {
            selected_inspection_id: captureLabStore.selectedInspectionId,
            artifact_count: captureLabStore.artifactCount,
            runtime_blob_count: captureLabStore.runtimeBlobCount,
            by_status: captureLabStore.artifactsByStatus,
            artifacts: captureLabStore.artifacts.map((artifact) => ({
                id: artifact.id,
                kind: artifact.kind,
                source: artifact.source,
                file_name: artifact.file_name,
                path: artifact.path,
                restorable: artifact.restorable,
                upload_state: artifact.upload_state,
                upload_error: artifact.upload_error,
                created_at: artifact.created_at,
            })),
        },
        telemetry: getTelemetrySession(),
        runtime: {
            platform: runtimeStore.platform,
            initialized: runtimeStore.initialized,
            network_status: runtimeStore.networkStatus,
            network_events: runtimeStore.networkEvents.slice(0, 25),
            lifecycle_events: runtimeStore.lifecycleEvents.slice(0, 25),
            device_info: runtimeStore.deviceInfo,
            battery_info: runtimeStore.batteryInfo,
        },
        refreshed_at: new Date().toISOString(),
    };

    snapshot.auth = combined.auth;
    snapshot.queue = {
        total: combined.queue.total,
        pending: combined.queue.pending,
        failed: combined.queue.failed,
        sent: combined.queue.sent,
        items: JSON.stringify(combined.queue.items, null, 2),
    };
    snapshot.inspections = JSON.stringify(combined.inspections, null, 2);
    snapshot.capture = JSON.stringify(combined.capture, null, 2);
    snapshot.telemetry = JSON.stringify(combined.telemetry, null, 2);
    snapshot.runtime = JSON.stringify(combined.runtime, null, 2);
    snapshot.raw = JSON.stringify(combined, null, 2);

    lastRefreshedAt.value = combined.refreshed_at;
    actionError.value = '';
}

function refreshSnapshot() {
    setSnapshot();
}

function exportSnapshot() {
    const filename = `nativephp-mobile-state-${Date.now()}.json`;
    fileAdapter.downloadJson(filename, JSON.parse(snapshot.raw || '{}'));
}

async function clearLocalCaches() {
    try {
        await authStore.clearLocalSession();
        queueStore.clearAllLocal();
        inspectionsStore.clearLocalCache();
        captureLabStore.clearArtifacts();
        captureLabStore.setSelectedInspection(null);
        clearTelemetrySession();
        setSnapshot();
    } catch (error) {
        actionError.value = normalizeErrorMessage(error, 'Failed to clear local caches.');
    }
}

setSnapshot();
</script>
