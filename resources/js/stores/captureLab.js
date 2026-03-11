import { defineStore } from 'pinia';

const ARTIFACTS_STORAGE_KEY = 'nativephp_mobile_lab_capture_artifacts_v1';
const SELECTED_INSPECTION_STORAGE_KEY = 'nativephp_mobile_lab_capture_selected_inspection_v1';
const NON_RESTORABLE_WEB_FILE_MESSAGE =
    'Web file handles cannot be restored after app restart. Re-capture or pick again.';

const runtimeFileMap = new Map();

function nowIso() {
    return new Date().toISOString();
}

function buildId() {
    return crypto.randomUUID ? crypto.randomUUID() : `artifact-${Date.now()}-${Math.random()}`;
}

function safeParse(json, fallback) {
    try {
        return JSON.parse(json);
    } catch {
        return fallback;
    }
}

function getStateClass(state) {
    if (state === 'uploaded') {
        return 'badge-ok';
    }

    if (state === 'queued' || state === 'failed' || state === 'needs_recapture') {
        return 'badge-warn';
    }

    return 'badge';
}

function isBlobLike(value) {
    if (!value) {
        return false;
    }

    if (typeof Blob !== 'undefined' && value instanceof Blob) {
        return true;
    }

    if (typeof File !== 'undefined' && value instanceof File) {
        return true;
    }

    return false;
}

function normalizeArtifact(raw = {}) {
    const state = raw.upload_state || 'ready';

    return {
        id: raw.id || buildId(),
        kind: raw.kind || 'file',
        source: raw.source === 'native' ? 'native' : 'web',
        path: raw.path || null,
        file_name: raw.file_name || null,
        mime_type: raw.mime_type || null,
        created_at: raw.created_at || nowIso(),
        created_at_ms: Number.isFinite(raw.created_at_ms) ? raw.created_at_ms : Date.now(),
        upload_state: state,
        upload_error: raw.upload_error || null,
        upload_state_class: raw.upload_state_class || getStateClass(state),
        meta: raw.meta && typeof raw.meta === 'object' ? raw.meta : {},
        restorable: typeof raw.restorable === 'boolean' ? raw.restorable : Boolean(raw.path),
    };
}

export const useCaptureLabStore = defineStore('capture-lab', {
    state: () => ({
        initialized: false,
        artifacts: [],
        selectedInspectionId: null,
    }),

    getters: {
        artifactCount(state) {
            return state.artifacts.length;
        },
        artifactsByStatus(state) {
            return state.artifacts.reduce((acc, artifact) => {
                const key = artifact.upload_state || 'ready';
                acc[key] = (acc[key] || 0) + 1;
                return acc;
            }, {});
        },
        runtimeBlobCount() {
            return runtimeFileMap.size;
        },
    },

    actions: {
        initialize() {
            if (this.initialized) {
                return;
            }

            const rawArtifacts = localStorage.getItem(ARTIFACTS_STORAGE_KEY);
            const parsedArtifacts = safeParse(rawArtifacts, []);
            this.artifacts = Array.isArray(parsedArtifacts)
                ? parsedArtifacts.map((entry) => normalizeArtifact(entry))
                : [];

            const rawSelectedInspection = localStorage.getItem(SELECTED_INSPECTION_STORAGE_KEY);
            this.selectedInspectionId = rawSelectedInspection ? String(rawSelectedInspection) : null;

            this.initialized = true;
            this.markNonRestorableWebArtifacts();
        },

        persistArtifacts() {
            localStorage.setItem(ARTIFACTS_STORAGE_KEY, JSON.stringify(this.artifacts));
        },

        persistSelectedInspection() {
            if (this.selectedInspectionId) {
                localStorage.setItem(SELECTED_INSPECTION_STORAGE_KEY, String(this.selectedInspectionId));
                return;
            }

            localStorage.removeItem(SELECTED_INSPECTION_STORAGE_KEY);
        },

        addArtifact(input = {}) {
            this.initialize();

            const id = input.id || buildId();
            const runtimeFile = input.file;
            const source = input.source === 'native' ? 'native' : 'web';

            if (isBlobLike(runtimeFile)) {
                runtimeFileMap.set(id, runtimeFile);
            }

            const artifact = normalizeArtifact({
                id,
                kind: input.kind || 'file',
                source,
                path: input.path || null,
                file_name: input.fileName || input.file_name || null,
                mime_type: input.mimeType || input.mime_type || null,
                created_at: input.createdAt || nowIso(),
                created_at_ms: input.createdAtMs || Date.now(),
                upload_state: 'ready',
                upload_error: null,
                meta: input.meta || {},
                restorable: source === 'native' ? Boolean(input.path) : isBlobLike(runtimeFile),
            });

            this.artifacts.unshift(artifact);
            this.persistArtifacts();
            return artifact;
        },

        removeArtifact(id) {
            this.initialize();
            this.artifacts = this.artifacts.filter((artifact) => artifact.id !== id);
            runtimeFileMap.delete(id);
            this.persistArtifacts();
        },

        clearArtifacts() {
            this.initialize();
            this.artifacts = [];
            runtimeFileMap.clear();
            this.persistArtifacts();
        },

        setUploadState(id, state, error = null) {
            this.initialize();

            const artifact = this.artifacts.find((entry) => entry.id === id);
            if (!artifact) {
                return;
            }

            artifact.upload_state = state;
            artifact.upload_state_class = getStateClass(state);
            artifact.upload_error = error;

            if (state === 'needs_recapture') {
                artifact.restorable = false;
            }

            if (state === 'uploaded') {
                artifact.upload_error = null;
            }

            this.persistArtifacts();
        },

        setSelectedInspection(id = null) {
            this.initialize();
            this.selectedInspectionId = id ? String(id) : null;
            this.persistSelectedInspection();
        },

        ensureSelectedInspection(inspections = []) {
            this.initialize();

            if (!Array.isArray(inspections) || inspections.length === 0) {
                this.setSelectedInspection(null);
                return null;
            }

            const inspectionIds = new Set(inspections.map((inspection) => String(inspection.id)));
            if (this.selectedInspectionId && inspectionIds.has(String(this.selectedInspectionId))) {
                return this.selectedInspectionId;
            }

            const fallback = String(inspections[0].id);
            this.setSelectedInspection(fallback);
            return fallback;
        },

        markNonRestorableWebArtifacts() {
            this.initialize();

            let changed = false;

            for (const artifact of this.artifacts) {
                if (artifact.source !== 'web') {
                    continue;
                }

                if (runtimeFileMap.has(artifact.id)) {
                    continue;
                }

                artifact.restorable = false;
                artifact.upload_state = 'needs_recapture';
                artifact.upload_state_class = getStateClass('needs_recapture');
                artifact.upload_error = NON_RESTORABLE_WEB_FILE_MESSAGE;
                changed = true;
            }

            if (changed) {
                this.persistArtifacts();
            }
        },

        getRuntimeFile(id) {
            this.initialize();
            return runtimeFileMap.get(id) || null;
        },
    },
});
