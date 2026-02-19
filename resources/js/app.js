import '@/bootstrap';
import '../css/app.css';
import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from '@/App.vue';
import { router } from '@/router';
import { useAuthStore } from '@/stores/auth';
import { useRuntimeStore } from '@/stores/runtime';
import { configureTelemetry } from '@/services/telemetryService';
import { setUnauthorizedHandler } from '@/services/apiClient';

const app = createApp(App);
const pinia = createPinia();

app.use(pinia);
app.use(router);

const authStore = useAuthStore(pinia);
const runtimeStore = useRuntimeStore(pinia);

configureTelemetry(() => ({
    isAuthenticated: authStore.isAuthenticated,
    platform: runtimeStore.platform,
    appVersion: import.meta.env.VITE_APP_VERSION || '0.1.0',
}));

setUnauthorizedHandler(() => {
    void authStore.forceLogout('API returned 401. Please login again.');
    void router.replace('/auth');
});

await authStore.bootstrap();

app.mount('#app');
