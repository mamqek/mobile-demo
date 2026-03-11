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
    },
    {
        path: '/dashboard',
        name: 'dashboard',
        component: () => import('@/views/DashboardView.vue'),
    },
    {
        path: '/inspection/:id?',
        name: 'inspection-detail',
        component: () => import('@/views/InspectionDetailView.vue'),
    },
    {
        path: '/capture-lab',
        name: 'capture-lab',
        component: () => import('@/views/CaptureLabView.vue'),
    },
    {
        path: '/sync-queue',
        name: 'sync-queue',
        component: () => import('@/views/SyncQueueView.vue'),
    },
    {
        path: '/system-lab',
        name: 'system-lab',
        component: () => import('@/views/SystemLabView.vue'),
    },
    {
        path: '/results',
        name: 'results',
        component: () => import('@/views/ResultsView.vue'),
    },
    {
        path: '/state-viewer',
        name: 'state-viewer',
        component: () => import('@/views/StateViewerView.vue'),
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

    return true;
});
