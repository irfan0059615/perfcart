import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Dual-profile Vite build configuration for controlled before-and-after experiments (6CS007)
// - --mode baseline  -> dist-baseline/  (eager routes, eager images, no useMemo, standard single-vendor bundling)
// - --mode optimised -> dist-optimised/ (React.lazy routes, lazy images, useMemo, manual vendor chunks)
export default defineConfig(({ mode }) => {
  const isBaseline = mode === 'baseline';
  const apiProxyTarget = process.env.VITE_API_PROXY_TARGET || 'http://localhost:5000';

  return {
    plugins: [react()],
    resolve: {
      alias: {
        '@routes': resolve(
          __dirname,
          isBaseline ? 'src/routes/routes.baseline.js' : 'src/routes/routes.optimised.js'
        ),
        '@perfProfile': resolve(
          __dirname,
          isBaseline ? 'src/config/perf.baseline.js' : 'src/config/perf.optimised.js'
        ),
      },
    },
    server: {
      proxy: {
        '/api': {
          target: apiProxyTarget,
          changeOrigin: true,
        },
      },
    },
    preview: {
      port: isBaseline ? 4173 : 4174,
      strictPort: true,
      proxy: {
        '/api': {
          target: apiProxyTarget,
          changeOrigin: true,
        },
      },
    },
    build: {
      outDir: isBaseline ? 'dist-baseline' : 'dist-optimised',
      emptyOutDir: true,
      chunkSizeWarningLimit: 600,
      ...(isBaseline
        ? {}
        : {
            rollupOptions: {
              output: {
                manualChunks: {
                  'vendor-react': ['react', 'react-dom', 'react-router-dom'],
                  'vendor-redux': ['@reduxjs/toolkit', 'react-redux'],
                },
              },
            },
          }),
    },
  };
});
