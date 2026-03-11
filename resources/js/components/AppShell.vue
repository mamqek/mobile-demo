<template>
    <div class="app-shell">
        <header class="topbar">
            <div>
                <p class="eyebrow">NativePHP Mobile Lab</p>
                <h1>Field Inspection Benchmark</h1>
            </div>
            <div class="topbar-meta">
                <p>{{ authStore.isAuthenticated ? authStore.user?.name || 'Authenticated Session' : 'Guest Mode' }}</p>
                <small>
                    {{ authStore.isAuthenticated ? authStore.user?.email : 'Auth is optional in this benchmark app' }}
                </small>
                <div class="row wrap">
                    <button v-if="authStore.isAuthenticated" class="btn btn-outline" @click="logout">Logout</button>
                    <button v-else class="btn btn-outline" @click="openAuth">Open Auth Sample</button>
                </div>
            </div>
        </header>

        <nav class="tabs">
            <RouterLink v-for="item in navItems" :key="item.to" :to="item.to" class="tab-link">
                {{ item.label }}
            </RouterLink>
        </nav>

        <main class="page-wrap">
            <slot />
        </main>
    </div>
</template>

<script setup>
import { RouterLink, useRouter } from 'vue-router';
import { useAuthStore } from '@/stores/auth';

const authStore = useAuthStore();
const router = useRouter();

const navItems = [
    { to: '/dashboard', label: 'Dashboard' },
    { to: '/auth', label: 'Auth Sample' },
    { to: '/inspection', label: 'Inspection Detail' },
    { to: '/capture-lab', label: 'Capture Lab' },
    { to: '/sync-queue', label: 'Sync Queue' },
    { to: '/system-lab', label: 'System Lab' },
    { to: '/results', label: 'Results' },
    { to: '/state-viewer', label: 'State Viewer' },
];

async function logout() {
    await authStore.logout();
    await router.replace('/dashboard');
}

async function openAuth() {
    await router.push('/auth');
}
</script>
