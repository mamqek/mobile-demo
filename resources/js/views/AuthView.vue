<template>
    <section class="card narrow">
        <h2>Auth Sample</h2>
        <p class="muted">
            This benchmark runs in guest mode by default. Sign-in is optional and demonstrates Sanctum token auth persistence.
        </p>

        <form class="stack" @submit.prevent="submitLogin">
            <label>
                Email
                <input v-model="form.email" type="email" required autocomplete="username" />
            </label>

            <label>
                Password
                <input v-model="form.password" type="password" required autocomplete="current-password" />
            </label>

            <label>
                Device Name
                <input v-model="form.deviceName" type="text" required />
            </label>

            <button class="btn" :disabled="authStore.loading">
                {{ authStore.loading ? 'Signing In...' : 'Sign In' }}
            </button>
            <button class="btn btn-outline" type="button" @click="continueGuest" :disabled="authStore.loading">
                Continue As Guest
            </button>

            <p class="error" v-if="authStore.error">{{ authStore.error }}</p>
        </form>

        <p class="muted">
            Demo backend seed user: <code>user@example.com</code> / <code>secret1234</code>
        </p>
        <p class="muted">
            Session state: <code>{{ authStore.sessionState }}</code> | Mode:
            <code>{{ authStore.mode }}</code>
        </p>
    </section>
</template>

<script setup>
import { reactive } from 'vue';
import { useRouter } from 'vue-router';
import { useAuthStore } from '@/stores/auth';
import { useRuntimeStore } from '@/stores/runtime';

const router = useRouter();
const authStore = useAuthStore();
const runtimeStore = useRuntimeStore();

const form = reactive({
    email: 'user@example.com',
    password: 'secret1234',
    deviceName: `${runtimeStore.platform || 'mobile'}-bench`,
});

async function submitLogin() {
    const ok = await authStore.login({
        email: form.email,
        password: form.password,
        deviceName: form.deviceName,
    });

    if (ok) {
        await router.replace('/dashboard');
    }
}

async function continueGuest() {
    const ok = await authStore.continueAsGuest();
    if (ok) {
        await router.replace('/dashboard');
    }
}
</script>
