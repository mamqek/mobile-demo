<template>
    <section class="stack">
        <article class="card">
            <h2>System Lab</h2>
            <p class="muted">
                Benchmarks non-media native integrations: lifecycle, connectivity transitions, device actions, dialogs, browser hand-off, and premium capability diagnostics.
            </p>

            <div class="row wrap">
                <button class="btn" @click="refreshDeviceInfo">Refresh Device Info</button>
                <button class="btn btn-outline" @click="vibrate">Haptic/Vibrate</button>
                <button class="btn btn-outline" @click="toggleFlashlight">Toggle Flashlight</button>
            </div>

            <div class="row wrap">
                <button class="btn btn-outline" @click="showAlert">Dialog Alert</button>
                <button class="btn btn-outline" @click="showToast">Toast</button>
                <button class="btn btn-outline" @click="openSettings">Open App Settings</button>
            </div>

            <div class="row wrap">
                <button class="btn btn-outline" @click="openExternalBrowser">External Browser</button>
                <button class="btn btn-outline" @click="openInAppBrowser">In-App Browser</button>
                <button class="btn btn-outline" @click="shareSummary">Share URL</button>
            </div>

            <p class="muted" v-if="actionMessage">{{ actionMessage }}</p>
            <p class="error" v-if="actionError">{{ actionError }}</p>
        </article>

        <article class="card">
            <h3>Device Snapshot</h3>
            <pre class="code-block">{{ runtimeStore.deviceInfo }}</pre>
            <pre class="code-block">{{ runtimeStore.batteryInfo }}</pre>
        </article>

        <article class="card">
            <h3>Lifecycle Events</h3>
            <p class="muted" v-if="runtimeStore.lifecycleEvents.length === 0">No lifecycle events yet.</p>
            <ul class="plain-list" v-else>
                <li v-for="entry in runtimeStore.lifecycleEvents.slice(0, 10)" :key="entry.at + entry.event">
                    <code>{{ entry.event }}</code> at {{ entry.at }}
                </li>
            </ul>
        </article>

        <article class="card">
            <h3>Network Transition Log</h3>
            <p class="muted" v-if="runtimeStore.networkEvents.length === 0">No network transitions yet.</p>
            <ul class="plain-list" v-else>
                <li v-for="entry in runtimeStore.networkEvents.slice(0, 10)" :key="entry.at + entry.event">
                    <code>{{ entry.event }}</code> ({{ entry.status.type }}) at {{ entry.at }}
                </li>
            </ul>
        </article>

        <article class="card">
            <h3>Premium API Stubs</h3>
            <p class="muted">
                These checks intentionally return structured "unsupported/config missing" diagnostics. They are extension points, not runtime blockers.
            </p>
            <div class="row wrap">
                <button class="btn btn-outline" @click="checkPremiumStubs">Run Stub Checks</button>
            </div>
            <pre class="code-block" v-if="premiumReport">{{ premiumReport }}</pre>
        </article>
    </section>
</template>

<script setup>
import { ref } from 'vue';
import {
    browserAdapter,
    deviceAdapter,
    dialogAdapter,
    geolocationAdapter,
    pushAdapter,
    scannerAdapter,
    shareAdapter,
    systemAdapter,
} from '@/adapters';
import { useRuntimeStore } from '@/stores/runtime';
import { normalizeErrorMessage } from '@/utils/normalizeErrorMessage';

const runtimeStore = useRuntimeStore();

const actionMessage = ref('');
const actionError = ref('');
const premiumReport = ref('');

function setFeedback(message = '', error = '') {
    actionMessage.value = message;
    actionError.value = error;
}

async function refreshDeviceInfo() {
    try {
        await runtimeStore.refreshDeviceInfo();
        setFeedback('Device information refreshed.');
    } catch (error) {
        setFeedback('', normalizeErrorMessage(error, 'Unable to refresh device info.'));
    }
}

async function vibrate() {
    try {
        const ok = await deviceAdapter.vibrate();
        setFeedback(ok ? 'Vibration triggered.' : '', ok ? '' : 'Vibration not supported.');
    } catch (error) {
        setFeedback('', normalizeErrorMessage(error, 'Unable to trigger vibration.'));
    }
}

async function toggleFlashlight() {
    try {
        const result = await deviceAdapter.flashlight();
        if (result?.success) {
            setFeedback(`Flashlight state: ${result.state ? 'on' : 'off'}`);
            return;
        }

        setFeedback('', 'Flashlight call failed or unsupported.');
    } catch (error) {
        setFeedback('', normalizeErrorMessage(error, 'Flashlight call failed.'));
    }
}

async function showAlert() {
    try {
        await dialogAdapter.alert('System Lab', 'Alert and dialog functionality is working.');
        setFeedback('Alert requested.');
    } catch (error) {
        setFeedback('', normalizeErrorMessage(error, 'Unable to show alert.'));
    }
}

async function showToast() {
    try {
        await dialogAdapter.toast('Native toast requested from System Lab.', 'short');
        setFeedback('Toast requested.');
    } catch (error) {
        setFeedback('', normalizeErrorMessage(error, 'Unable to show toast.'));
    }
}

async function openSettings() {
    try {
        const ok = await systemAdapter.openAppSettings();
        setFeedback(ok ? 'Opened app settings.' : '', ok ? '' : 'Open settings unsupported in web mode.');
    } catch (error) {
        setFeedback('', normalizeErrorMessage(error, 'Unable to open app settings.'));
    }
}

async function openExternalBrowser() {
    try {
        await browserAdapter.openExternal('https://nativephp.com/docs/mobile');
        setFeedback('External browser opened.');
    } catch (error) {
        setFeedback('', normalizeErrorMessage(error, 'Unable to open external browser.'));
    }
}

async function openInAppBrowser() {
    try {
        await browserAdapter.openInApp('https://laravel.com/docs');
        setFeedback('In-app browser requested.');
    } catch (error) {
        setFeedback('', normalizeErrorMessage(error, 'Unable to open in-app browser.'));
    }
}

async function shareSummary() {
    try {
        const ok = await shareAdapter.shareUrl(
            'NativePHP Mobile Lab',
            'Testing NativePHP mobile capabilities',
            'https://nativephp.com/docs/mobile'
        );

        setFeedback(ok ? 'Share sheet requested.' : '', ok ? '' : 'Sharing unsupported.');
    } catch (error) {
        setFeedback('', normalizeErrorMessage(error, 'Unable to open share sheet.'));
    }
}

async function checkPremiumStubs() {
    try {
        const [geo, push, scanner] = await Promise.all([
            geolocationAdapter.check(),
            pushAdapter.check(),
            scannerAdapter.check(),
        ]);

        premiumReport.value = JSON.stringify(
            {
                geolocation: geo,
                push,
                scanner,
            },
            null,
            2
        );

        setFeedback('Premium stub diagnostics refreshed.');
    } catch (error) {
        setFeedback('', normalizeErrorMessage(error, 'Unable to run premium stub checks.'));
    }
}
</script>
