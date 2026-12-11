import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
    build: {
        rolldownOptions: {
            input: {
                // Le moulin est la page d'accueil ; l'ancienne scène du cube reste sur /cube.html.
                main: fileURLToPath(new URL('./index.html', import.meta.url)),
                cube: fileURLToPath(new URL('./cube.html', import.meta.url)),
            },
        },
    },
});
