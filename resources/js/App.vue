<template>
    <AppShell>
        <section class="status-strip">
            <span :class="runtimeStore.networkStatus.connected ? 'badge badge-ok' : 'badge badge-warn'">
                {{ runtimeStore.networkStatus.connected ? 'Online' : 'Offline' }}
            </span>
            <span class="badge">Platform: {{ runtimeStore.platform }}</span>
            <span class="badge" :class="authStore.isAuthenticated ? 'badge-ok' : 'badge-warn'">
                Mode: {{ authStore.isAuthenticated ? 'Authenticated' : 'Guest' }}
            </span>
            <span class="badge">Queue: {{ queueStore.pendingCount }}</span>
            <span class="badge">Session: {{ authStore.sessionState }}</span>
        </section>

        <RouterView />
    </AppShell>
</template>

<script setup>
import { onBeforeUnmount, onMounted, watch } from 'vue';
import { RouterView } from 'vue-router';
import AppShell from '@/components/AppShell.vue';
import { useAuthStore } from '@/stores/auth';
import { useQueueStore } from '@/stores/queue';
import { useRuntimeStore } from '@/stores/runtime';
import { useInspectionsStore } from '@/stores/inspections';
import { trackTelemetry } from '@/services/telemetryService';

const appStartedAt = performance.now();

const authStore = useAuthStore();
const queueStore = useQueueStore();
const runtimeStore = useRuntimeStore();
const inspectionsStore = useInspectionsStore();

onMounted(async () => {
    queueStore.initialize();
    inspectionsStore.initializeCache();
    await runtimeStore.initialize();

    if (authStore.isAuthenticated) {
        await inspectionsStore.fetchInspections();
    }

    await trackTelemetry('app_cold_start_ms', Math.round(performance.now() - appStartedAt), {
        route: window.location.pathname,
    });
});

watch(
    () => [runtimeStore.networkStatus.connected, authStore.isAuthenticated, queueStore.pendingCount],
    async ([connected, authenticated, pendingCount]) => {
        if (connected && pendingCount > 0) {
            await queueStore.flush();
        }

        if (connected && authenticated) {
            await inspectionsStore.fetchInspections();
        }
    },
    { immediate: true }
);

onBeforeUnmount(() => {
    runtimeStore.disposeObservers();
});
</script>
