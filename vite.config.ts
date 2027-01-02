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

/** Gambar pratinjau link harus memakai alamat lengkap, karena WhatsApp mengabaikan alamat relatif. */
const linkPreview = (env: Record<string, string>): Plugin => ({
  name: 'pratinjau-link',
  transformIndexHtml(html) {
    const host = env.VERCEL_PROJECT_PRODUCTION_URL;
    const origin = env.VITE_APP_URL || (host ? `https://${host}` : '');
    return html.replaceAll('%ALAMAT%', origin.replace(/\/+$/, ''));
  },
});

/** Daftar berkas aplikasi untuk disimpan service worker, supaya versi web tetap terbuka tanpa internet. */
const offlineFiles = (): Plugin => ({
  name: 'berkas-offline',
  apply: 'build',
  generateBundle(_, bundle) {
    const files = Object.keys(bundle)
      .filter(
        (name) => /\.(js|css)$/.test(name) || /public-sans.*woff2$/.test(name),
      )
      .map((name) => `/${name}`);
    this.emitFile({
      type: 'asset',
      fileName: 'aset.json',
      source: JSON.stringify(files),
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
    plugins: [
      nodePolyfills(),
      react(),
      webApi(),
      linkPreview({
        ...loadEnv(mode, process.cwd(), ''),
        ...process.env,
      } as Record<string, string>),
      offlineFiles(),
    ],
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
