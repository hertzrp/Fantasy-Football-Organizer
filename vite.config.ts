import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// base './' so the site works under a GitHub Pages project path with no config.
export default defineConfig({ base: './', plugins: [react()], test: { environment: 'node' } });
