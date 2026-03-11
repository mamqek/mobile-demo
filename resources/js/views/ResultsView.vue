<template>
    <section class="stack">
        <article class="card">
            <h2>Results</h2>
            <p class="muted">
                Aggregates telemetry so you can compare startup, media, queue, and lifecycle behavior against your React Native baseline requirements.
            </p>

            <div class="row wrap">
                <button class="btn" @click="reload">Refresh Results</button>
                <button class="btn btn-outline" @click="exportJson">Export JSON</button>
                <button class="btn btn-outline" @click="shareGuide">Share Decision Guide</button>
                <button class="btn btn-outline" @click="clearSession">Clear Session</button>
            </div>

            <p class="muted">Session ID: <code>{{ summary.session.id }}</code></p>
            <p class="muted">Started at: {{ summary.session.started_at }}</p>
            <p class="muted">Platform: {{ summary.session.platform }} | Version: {{ summary.session.app_version }}</p>
        </article>

        <article class="card">
            <h3>Metric Aggregates</h3>
            <p class="muted" v-if="summary.rows.length === 0">No telemetry events recorded yet.</p>

            <table class="table" v-else>
                <thead>
                    <tr>
                        <th>Event</th>
                        <th>Count</th>
                        <th>Avg</th>
                        <th>Min</th>
                        <th>Max</th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="row in summary.rows" :key="row.event">
                        <td><code>{{ row.event }}</code></td>
                        <td>{{ row.count }}</td>
                        <td>{{ row.average.toFixed(2) }}</td>
                        <td>{{ row.min.toFixed(2) }}</td>
                        <td>{{ row.max.toFixed(2) }}</td>
                    </tr>
                </tbody>
            </table>
        </article>

        <article class="card">
            <h3>Decision Checklist</h3>
            <ul class="plain-list">
                <li>Native API coverage for features you need in production.</li>
                <li>Windows-first developer workflow (Jump + Android USB + packaging pipeline).</li>
                <li>Offline and queue reliability under network transitions.</li>
                <li>Media capture/upload latency under real network conditions.</li>
                <li>Plugin maturity risk for premium capabilities (geolocation/push/scanner).</li>
            </ul>
        </article>

        <article class="card">
            <h3>Raw Session JSON</h3>
            <pre class="code-block">{{ rawJson }}</pre>
        </article>
    </section>
</template>

<script setup>
import { reactive, ref } from 'vue';
import { fileAdapter, shareAdapter } from '@/adapters';
import {
    clearTelemetrySession,
    exportTelemetryJson,
    getTelemetrySummary,
} from '@/services/telemetryService';

const summary = reactive(getTelemetrySummary());
const rawJson = ref(exportTelemetryJson());

function reload() {
    const next = getTelemetrySummary();
    summary.session = next.session;
    summary.rows = next.rows;
    rawJson.value = exportTelemetryJson();
}

function exportJson() {
    fileAdapter.downloadJson('nativephp-mobile-benchmark.json', {
        session: summary.session,
        rows: summary.rows,
    });
}

async function shareGuide() {
    await shareAdapter.shareUrl(
        'NativePHP Decision Checklist',
        'Benchmark summary and decision checklist',
        'https://nativephp.com/docs/mobile'
    );
}

function clearSession() {
    clearTelemetrySession();
    reload();
}
</script>
