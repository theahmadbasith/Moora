import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { pathToFileURL } from 'url';

import { nodePolyfills } from 'vite-plugin-node-polyfills';

/** Menjalankan perantara Midtrans untuk web saat pengembangan, sama seperti di Vercel. */
const webApi = (): Plugin => ({
  name: 'moora-web-api',
  apply: 'serve',
  configureServer(server) {
    process.env.VITE_FIREBASE_PROJECT_ID ||= loadEnv(
      server.config.mode,
      process.cwd(),
      '',
    ).VITE_FIREBASE_PROJECT_ID;
    server.middlewares.use('/api/midtrans-snap', async (req, res) => {
      let raw = '';
      for await (const chunk of req) raw += chunk;
      // Dimuat langsung oleh Node: lewat Vite, `process` tertimpa polyfill untuk browser.
      const { default: handler } = await import(
        pathToFileURL(path.resolve('api/midtrans-snap.ts')).href
      );
      await handler(
        Object.assign(req, { body: raw }),
        Object.assign(res, {
          status(code: number) {
            res.statusCode = code;
            return res;
          },
          json(value: unknown) {
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(value));
          },
        }),
      );
    });
  },
});

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  return {
    server: {
      host: '::',
      port: 8080,
      hmr: {
        overlay: false,
      },
    },
    plugins: [nodePolyfills(), react(), webApi()].filter(Boolean),
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    optimizeDeps: {
      force: false,
    },
    build: {
      sourcemap: mode !== 'production',
      target: 'es2020',
      chunkSizeWarningLimit: 3000,
      // Drop console logs & debugger statements in production build
      ...(mode === 'production' && {
        minify: 'esbuild',
        esbuildOptions: {
          drop: ['console', 'debugger'],
        },
      }),
      rollupOptions: {
        treeshake: {
          moduleSideEffects: false,
          propertyReadSideEffects: false,
        },
        output: {
          // Manual chunk splitting untuk performa optimal di Capacitor WebView
          manualChunks: (id) => {
            // Firebase ke chunk sendiri (hanya firebase client SDK, bukan firebase-admin)
            if (
              id.includes('node_modules/firebase') ||
              id.includes('node_modules/@firebase')
            )
              return 'firebase';
            // Recharts (besar) ke chunk sendiri
            if (
              id.includes('recharts') ||
              id.includes('d3-') ||
              id.includes('victory-')
            )
              return 'charts';
            // Radix UI ke chunk sendiri
            if (id.includes('@radix-ui')) return 'radix';
            // DnD kit
            if (id.includes('@dnd-kit')) return 'dnd';
            // React core
            if (id.includes('react-dom') || id.includes('react-router'))
              return 'react';
            // Barcode / QR / print libs
            if (
              id.includes('qrcode') ||
              id.includes('react-barcode') ||
              id.includes('html2canvas') ||
              id.includes('html-to-image') ||
              id.includes('html5-qrcode') ||
              id.includes('jsqr')
            )
              return 'print-utils';
            // Tauri plugins (small, let them bundle naturally)
            if (id.includes('@tauri-apps/')) return 'tauri';
            // XLSX / export
            if (id.includes('xlsx')) return 'export-utils';
          },
        },
      },
    },
  };
});
