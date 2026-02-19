import { nativeRuntime, safeNativeCall } from '@/adapters/nativeRuntime';

function pickFromInput({ accept = '*/*', multiple = false } = {}) {
    return new Promise((resolve) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = accept;
        input.multiple = multiple;

        input.addEventListener('change', () => {
            const files = Array.from(input.files || []);
            resolve(files);
        });

        input.click();
    });
}

export const fileAdapter = {
    async pickFile(options = {}) {
        const files = await pickFromInput({ ...options, multiple: false });
        return files[0] || null;
    },

    async pickFiles(options = {}) {
        return pickFromInput({ ...options, multiple: true });
    },

    async readText(file) {
        if (!(file instanceof File || file instanceof Blob)) {
            return '';
        }

        return file.text();
    },

    async readAsDataUrl(file) {
        if (!(file instanceof File || file instanceof Blob)) {
            return null;
        }

        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(new Error('Unable to read file.'));
            reader.readAsDataURL(file);
        });
    },

    async movePath(from, to) {
        return safeNativeCall(() => nativeRuntime.file.move(from, to), {
            success: false,
            error: 'native_file_unavailable',
        });
    },

    async copyPath(from, to) {
        return safeNativeCall(() => nativeRuntime.file.copy(from, to), {
            success: false,
            error: 'native_file_unavailable',
        });
    },

    downloadJson(filename, data) {
        const blob = new Blob([JSON.stringify(data, null, 2)], {
            type: 'application/json',
        });

        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = filename;
        anchor.click();
        URL.revokeObjectURL(url);
    },
};