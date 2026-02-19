import { defineStore } from 'pinia';
import { deviceAdapter, networkAdapter, systemAdapter } from '@/adapters';
import { trackTelemetry } from '@/services/telemetryService';

let stopNetworkObserver = null;
let stopLifecycleObserver = null;

export const useRuntimeStore = defineStore('runtime', {
    state: () => ({
        initialized: false,
        platform: 'web',
        networkStatus: {
            connected: navigator.onLine,
            type: navigator.onLine ? 'unknown' : 'offline',
            isExpensive: false,
            isConstrained: false,
        },
        networkEvents: [],
        lifecycleEvents: [],
        deviceInfo: null,
        batteryInfo: null,
    }),

    actions: {
        async initialize() {
            if (this.initialized) {
                return;
            }

            this.platform = await systemAdapter.getPlatform();
            this.networkStatus = await networkAdapter.getStatus();
            this.deviceInfo = await deviceAdapter.getInfo();
            this.batteryInfo = await deviceAdapter.getBatteryInfo();

            this.networkEvents.unshift({
                event: 'network_init',
                status: this.networkStatus,
                at: new Date().toISOString(),
            });

            stopNetworkObserver = networkAdapter.subscribe(async (status) => {
                this.networkStatus = status;
                this.networkEvents.unshift({
                    event: 'network_change',
                    status,
                    at: new Date().toISOString(),
                });

                await trackTelemetry('network_transition', status.connected ? 1 : 0, {
                    type: status.type,
                    is_expensive: status.isExpensive,
                    is_constrained: status.isConstrained,
                });
            });

            stopLifecycleObserver = systemAdapter.subscribeLifecycle(async (entry) => {
                this.lifecycleEvents.unshift(entry);

                await trackTelemetry(`lifecycle_${entry.event}`, 1, {
                    at: entry.at,
                });
            });

            this.initialized = true;
        },

        disposeObservers() {
            if (typeof stopNetworkObserver === 'function') {
                stopNetworkObserver();
                stopNetworkObserver = null;
            }

            if (typeof stopLifecycleObserver === 'function') {
                stopLifecycleObserver();
                stopLifecycleObserver = null;
            }

            this.initialized = false;
        },

        async refreshDeviceInfo() {
            this.deviceInfo = await deviceAdapter.getInfo();
            this.batteryInfo = await deviceAdapter.getBatteryInfo();
        },
    },
});