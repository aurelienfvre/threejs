import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
    build: {
        rolldownOptions: {
            input: {
                main: fileURLToPath(new URL('./index.html', import.meta.url)),
                windmill: fileURLToPath(new URL('./windmill.html', import.meta.url)),
            },
        },
    },
});
