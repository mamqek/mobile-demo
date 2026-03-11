import { beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useCaptureLabStore } from '@/stores/captureLab';

const ARTIFACTS_STORAGE_KEY = 'nativephp_mobile_lab_capture_artifacts_v1';
const SELECTED_INSPECTION_STORAGE_KEY = 'nativephp_mobile_lab_capture_selected_inspection_v1';

describe('capture lab store', () => {
    beforeEach(() => {
        setActivePinia(createPinia());
        localStorage.clear();

        const cleanupStore = useCaptureLabStore();
        cleanupStore.clearArtifacts();
        cleanupStore.setSelectedInspection(null);

        setActivePinia(createPinia());
    });

    it('marks persisted web artifacts as needs_recapture on initialize', () => {
        localStorage.setItem(
            ARTIFACTS_STORAGE_KEY,
            JSON.stringify([
                {
                    id: 'artifact-web-1',
                    kind: 'file',
                    source: 'web',
                    file_name: 'sample.txt',
                    mime_type: 'text/plain',
                    created_at: '2026-02-20T00:00:00.000Z',
                    created_at_ms: 12345,
                    upload_state: 'ready',
                    restorable: true,
                    meta: {},
                },
            ])
        );

        const store = useCaptureLabStore();
        store.initialize();

        expect(store.artifacts).toHaveLength(1);
        expect(store.artifacts[0].upload_state).toBe('needs_recapture');
        expect(store.artifacts[0].restorable).toBe(false);
        expect(store.artifacts[0].upload_error).toContain('cannot be restored');
    });

    it('ensures selected inspection falls back to first available inspection', () => {
        const store = useCaptureLabStore();
        store.initialize();
        store.setSelectedInspection('missing-id');

        const resolved = store.ensureSelectedInspection([{ id: 'ins-1' }, { id: 'ins-2' }]);

        expect(resolved).toBe('ins-1');
        expect(store.selectedInspectionId).toBe('ins-1');
        expect(localStorage.getItem(SELECTED_INSPECTION_STORAGE_KEY)).toBe('ins-1');
    });

    it('keeps runtime file handles available in-session for upload', () => {
        const store = useCaptureLabStore();
        store.initialize();

        const blob = new Blob(['demo-file'], { type: 'text/plain' });
        const artifact = store.addArtifact({
            kind: 'file',
            source: 'web',
            file: blob,
            fileName: 'demo.txt',
            mimeType: 'text/plain',
        });

        expect(artifact.upload_state).toBe('ready');
        expect(store.getRuntimeFile(artifact.id)).toBe(blob);
        expect(store.artifactCount).toBe(1);
    });
});
