import { apiClient } from '@/services/apiClient';

const STORAGE_KEY = 'nativephp_mobile_lab_benchmark_session_v1';
const MAX_EVENTS = 500;

let contextResolver = () => ({
    isAuthenticated: false,
    platform: detectPlatform(),
    appVersion: import.meta.env.VITE_APP_VERSION || '0.1.0',
});

function detectPlatform() {
    const userAgent = (navigator.userAgent || '').toLowerCase();
    if (userAgent.includes('android')) {
        return 'android';
    }

    if (userAgent.includes('iphone') || userAgent.includes('ipad') || userAgent.includes('ios')) {
        return 'ios';
    }

    return 'web';
}

function safeParse(json, fallback) {
    try {
        return JSON.parse(json);
    } catch {
        return fallback;
    }
}

function createNewSession() {
    return {
        id: crypto.randomUUID ? crypto.randomUUID() : `sess-${Date.now()}`,
        started_at: new Date().toISOString(),
        platform: detectPlatform(),
        app_version: import.meta.env.VITE_APP_VERSION || '0.1.0',
        events: [],
    };
}

function readSession() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
        const session = createNewSession();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
        return session;
    }

    const parsed = safeParse(raw, null);
    if (!parsed || !Array.isArray(parsed.events)) {
        const session = createNewSession();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
        return session;
    }

    return parsed;
}

function writeSession(session) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

function toNumber(value) {
    const normalized = Number(value);
    if (Number.isFinite(normalized)) {
        return normalized;
    }

    return 0;
}

export function configureTelemetry(contextCallback) {
    if (typeof contextCallback === 'function') {
        contextResolver = contextCallback;
    }
}

export async function trackTelemetry(event, value = 1, meta = {}) {
    const session = readSession();
    const context = contextResolver() || {};

    const payload = {
        id: crypto.randomUUID ? crypto.randomUUID() : `evt-${Date.now()}-${Math.random()}`,
        event,
        value: toNumber(value),
        meta,
        recorded_at: new Date().toISOString(),
    };

    session.platform = context.platform || session.platform || detectPlatform();
    session.app_version = context.appVersion || session.app_version;
    session.events.push(payload);

    if (session.events.length > MAX_EVENTS) {
        session.events = session.events.slice(session.events.length - MAX_EVENTS);
    }

    writeSession(session);

    if (context.isAuthenticated) {
        try {
            await apiClient.sendTelemetry({
                event,
                value: payload.value,
                platform: session.platform,
                app_version: session.app_version,
                meta,
            });
        } catch {
            // keep local record even when remote upload fails
        }
    }

    return payload;
}

export function getTelemetrySession() {
    return readSession();
}

export function clearTelemetrySession() {
    const fresh = createNewSession();
    writeSession(fresh);
    return fresh;
}

export function getTelemetrySummary() {
    const session = readSession();
    const grouped = {};

    for (const event of session.events) {
        if (!grouped[event.event]) {
            grouped[event.event] = {
                event: event.event,
                count: 0,
                total: 0,
                min: Number.POSITIVE_INFINITY,
                max: Number.NEGATIVE_INFINITY,
                average: 0,
            };
        }

        const entry = grouped[event.event];
        entry.count += 1;
        entry.total += event.value;
        entry.min = Math.min(entry.min, event.value);
        entry.max = Math.max(entry.max, event.value);
        entry.average = entry.total / entry.count;
    }

    return {
        session,
        rows: Object.values(grouped).sort((a, b) => a.event.localeCompare(b.event)),
    };
}

export function exportTelemetryJson() {
    return JSON.stringify(readSession(), null, 2);
}