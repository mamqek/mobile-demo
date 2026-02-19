import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '@/stores/auth';

const routes = [
    {
        path: '/',
        redirect: '/dashboard',
    },
    {
        path: '/auth',
        name: 'auth',
        component: () => import('@/views/AuthView.vue'),
        meta: { guestOnly: true },
    },
    {
        path: '/dashboard',
        name: 'dashboard',
        component: () => import('@/views/DashboardView.vue'),
        meta: { requiresAuth: true },
    },
    {
        path: '/inspection/:id?',
        name: 'inspection-detail',
        component: () => import('@/views/InspectionDetailView.vue'),
        meta: { requiresAuth: true },
    },
    {
        path: '/capture-lab',
        name: 'capture-lab',
        component: () => import('@/views/CaptureLabView.vue'),
        meta: { requiresAuth: true },
    },
    {
        path: '/sync-queue',
        name: 'sync-queue',
        component: () => import('@/views/SyncQueueView.vue'),
        meta: { requiresAuth: true },
    },
    {
        path: '/system-lab',
        name: 'system-lab',
        component: () => import('@/views/SystemLabView.vue'),
        meta: { requiresAuth: true },
    },
    {
        path: '/results',
        name: 'results',
        component: () => import('@/views/ResultsView.vue'),
        meta: { requiresAuth: true },
    },
];

export const router = createRouter({
    history: createWebHistory(),
    routes,
});

router.beforeEach(async (to) => {
    const authStore = useAuthStore();

    if (!authStore.bootstrapped) {
        await authStore.bootstrap();
    }

    if (to.meta.requiresAuth && !authStore.isAuthenticated) {
        return { name: 'auth' };
    }

    if (to.meta.guestOnly && authStore.isAuthenticated) {
        return { name: 'dashboard' };
    }

    return true;
});