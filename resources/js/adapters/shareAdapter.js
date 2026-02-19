import { nativeRuntime, safeNativeCall } from '@/adapters/nativeRuntime';

export const shareAdapter = {
    async shareUrl(title, text, url) {
        const nativeResult = await safeNativeCall(() => nativeRuntime.share.url(title, text, url), null);
        if (nativeResult !== null) {
            return true;
        }

        if (navigator.share) {
            await navigator.share({
                title,
                text,
                url,
            });

            return true;
        }

        await navigator.clipboard?.writeText(url);
        return true;
    },

    async shareFile(title, message, filePath) {
        const nativeResult = await safeNativeCall(
            () => nativeRuntime.share.file(title, message, filePath),
            null
        );

        if (nativeResult !== null) {
            return true;
        }

        if (navigator.share && filePath) {
            try {
                const response = await fetch(filePath);
                const blob = await response.blob();
                const file = new File([blob], filePath.split(/[\\/]/).pop() || 'shared.bin', {
                    type: blob.type || 'application/octet-stream',
                });

                await navigator.share({
                    title,
                    text: message,
                    files: [file],
                });

                return true;
            } catch {
                // fall through to text-only share
            }
        }

        if (navigator.share) {
            await navigator.share({
                title,
                text: message,
            });
            return true;
        }

        return false;
    },
};