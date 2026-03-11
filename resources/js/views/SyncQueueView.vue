<template>
    <section class="stack">
        <article class="card">
            <h2>Sync Queue</h2>
            <p class="muted">
                Demonstrates local-first reliability: queued operations survive app restarts, track retry/backoff, and report whether a failure is from offline or missing auth.
            </p>

            <div class="row wrap">
                <button class="btn" @click="addSampleItem">Add Sample Queue Item</button>
                <button class="btn btn-outline" @click="flushQueue" :disabled="queueStore.flushing">
                    {{ queueStore.flushing ? 'Flushing...' : 'Flush Queue' }}
                </button>
                <button class="btn btn-outline" @click="queueStore.clearSent">Clear Sent</button>
            </div>

            <p class="muted" v-if="queueStore.lastFlushAt">Last flush: {{ queueStore.lastFlushAt }}</p>
            <p class="muted">Current auth mode: <code>{{ authStore.mode }}</code></p>
            <p class="error" v-if="queueStore.lastFlushError">{{ queueStore.lastFlushError }}</p>
        </article>

        <article class="card">
            <h3>Queue Items</h3>

            <p class="muted" v-if="queueStore.items.length === 0">Queue is empty.</p>

            <div class="list" v-else>
                <div class="list-item stack" v-for="item in queueStore.items" :key="item.id">
                    <div class="row between">
                        <div>
                            <strong>{{ item.op }}</strong>
                            <small class="muted">{{ item.id }}</small>
                        </div>
                        <span class="badge" :class="statusClass(item.status)">{{ item.status }}</span>
                    </div>

                    <p class="muted">
                        retries: {{ item.retry_count }} | requires_auth: {{ item.requires_auth ? 'yes' : 'no' }} | created: {{ item.created_at }}
                    </p>
                    <p class="muted" v-if="item.blocked_reason">
                        blocked_reason: <code>{{ item.blocked_reason }}</code> ({{ blockedReasonText(item.blocked_reason) }})
                    </p>
                    <p class="error" v-if="item.last_error">{{ item.last_error }}</p>

                    <pre class="code-block">{{ formatPayload(item.payload) }}</pre>

                    <div class="row wrap">
                        <button class="btn btn-outline" @click="queueStore.retryNow(item.id)">Retry Now</button>
                    </div>
                </div>
            </div>
        </article>
    </section>
</template>

<script setup>
import { onMounted } from 'vue';
import { useQueueStore } from '@/stores/queue';
import { useAuthStore } from '@/stores/auth';

const queueStore = useQueueStore();
const authStore = useAuthStore();

onMounted(() => {
    queueStore.initialize();
});

function statusClass(status) {
    if (status === 'sent') {
        return 'badge-ok';
    }

    if (status === 'failed') {
        return 'badge-warn';
    }

    return '';
}

function blockedReasonText(reason) {
    if (reason === 'auth_required') {
        return 'Sign in from Auth Sample to send this item.';
    }

    if (reason === 'offline') {
        return 'Reconnect network and retry.';
    }

    return 'No block.';
}

function addSampleItem() {
    queueStore.enqueue('upsert_inspection', {
        client_id: `tmp-${Date.now()}`,
        title: 'Offline Sample Inspection',
        notes: 'Generated from SyncQueue screen',
        captured_at: new Date().toISOString(),
        device_info: {
            source: 'sync_queue_screen',
        },
    });
}

async function flushQueue() {
    await queueStore.flush();
}

function formatPayload(payload) {
    return JSON.stringify(payload, null, 2);
}
</script>
