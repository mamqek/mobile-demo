<template>
    <section class="stack">
        <article class="card">
            <h2>Dashboard</h2>
            <p class="muted">Backend and mobile client communicate only through API calls (no shared DB/session).</p>

            <div class="metrics-grid">
                <div>
                    <strong>{{ runtimeStore.networkStatus.connected ? 'Online' : 'Offline' }}</strong>
                    <p class="muted">Network: {{ runtimeStore.networkStatus.type }}</p>
                </div>
                <div>
                    <strong>{{ queueStore.pendingCount }}</strong>
                    <p class="muted">Queue Items</p>
                </div>
                <div>
                    <strong>{{ inspectionsStore.items.length }}</strong>
                    <p class="muted">Inspections Loaded</p>
                </div>
            </div>

            <div class="row">
                <button class="btn" @click="refresh">Refresh Inspections</button>
                <button class="btn btn-outline" @click="flushQueue">Flush Queue</button>
            </div>

            <p class="error" v-if="inspectionsStore.error">{{ inspectionsStore.error }}</p>
            <p class="error" v-if="queueStore.lastFlushError">{{ queueStore.lastFlushError }}</p>
        </article>

        <article class="card">
            <h3>Inspections</h3>
            <div class="list" v-if="inspectionsStore.items.length > 0">
                <RouterLink
                    v-for="inspection in inspectionsStore.items"
                    :key="inspection.id"
                    :to="`/inspection/${inspection.id}`"
                    class="list-item"
                >
                    <span>
                        <strong>{{ inspection.title }}</strong>
                        <small class="muted">{{ inspection.id }}</small>
                    </span>
                    <span :class="inspection.status === 'synced' ? 'badge badge-ok' : 'badge badge-warn'">
                        {{ inspection.status }}
                    </span>
                </RouterLink>
            </div>
            <p class="muted" v-else>No inspections yet. Create one in Inspection Detail.</p>
        </article>
    </section>
</template>

<script setup>
import { onMounted } from 'vue';
import { RouterLink } from 'vue-router';
import { useInspectionsStore } from '@/stores/inspections';
import { useQueueStore } from '@/stores/queue';
import { useRuntimeStore } from '@/stores/runtime';

const inspectionsStore = useInspectionsStore();
const queueStore = useQueueStore();
const runtimeStore = useRuntimeStore();

onMounted(async () => {
    queueStore.initialize();

    if (inspectionsStore.items.length === 0) {
        await inspectionsStore.fetchInspections();
    }
});

async function refresh() {
    await inspectionsStore.fetchInspections();
}

async function flushQueue() {
    await queueStore.flush();
    await inspectionsStore.fetchInspections();
}
</script>