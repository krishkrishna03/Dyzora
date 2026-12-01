
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';

// Resolve the project directory
const projectRoot = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(() => {
  return {
    root: projectRoot,

    // Plugins
    plugins: [
      react(),
      tailwindcss(),

      // Copy unbundled source assets into dist
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',

        closeBundle() {
          const distDir = path.resolve(projectRoot, 'dist');
          const srcAssets = path.resolve(projectRoot, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');

          if (
            fs.existsSync(distDir) &&
            fs.existsSync(srcAssets)
          ) {
            fs.cpSync(srcAssets, distAssets, {
              recursive: true,
              force: true,
            });
          }
        },
      },
    ],

    // Path aliases
    resolve: {
      alias: {
        '@': projectRoot,
      },
    },

    // Build configuration
    build: {
      outDir: path.resolve(projectRoot, 'dist'),
      emptyOutDir: true,
    },

    // Development server
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch:
        process.env.DISABLE_HMR === 'true'
          ? null
          : {},
    },
  };
});
