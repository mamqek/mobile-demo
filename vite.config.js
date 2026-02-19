import { defineConfig } from 'vite';
import { fileURLToPath, URL } from 'node:url';
import laravel from 'laravel-vite-plugin';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
import {
    nativephpHotFile,
    nativephpMobile,
} from './vendor/nativephp/mobile/resources/jump/js/vite-plugin.js';

export default defineConfig({
    plugins: [
        laravel({
            input: ['resources/css/app.css', 'resources/js/app.js'],
            hotFile: nativephpHotFile(),
            refresh: true,
        }),
        nativephpMobile(),
        vue(),
        tailwindcss(),
    ],
    resolve: {
        alias: {
            '@': fileURLToPath(new URL('./resources/js', import.meta.url)),
            '#nativephp': fileURLToPath(
                new URL('./vendor/nativephp/mobile/resources/jump/dist/native.js', import.meta.url)
            ),
        },
    },
    server: {
        watch: {
            ignored: ['**/storage/framework/views/**'],
        },
    },
});