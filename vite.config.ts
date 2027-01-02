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

/** Alamat lengkap situs untuk pratinjau link dan mesin pencari, karena WhatsApp mengabaikan alamat relatif. */
const siteAddress = (env: Record<string, string>): Plugin => {
  const host = env.VERCEL_PROJECT_PRODUCTION_URL;
  const origin = (env.VITE_APP_URL || (host ? `https://${host}` : '')).replace(
    /\/+$/,
    '',
  );
  return {
    name: 'alamat-situs',
    transformIndexHtml: (html) =>
      (origin
        ? html
        : html.replace(/.*(?:rel="canonical"|property="og:url").*\n/g, '')
      ).replaceAll('%ALAMAT%', origin),
    generateBundle() {
      const robots = 'User-agent: *\nDisallow: /admin/\nAllow: /\n';
      this.emitFile({
        type: 'asset',
        fileName: 'robots.txt',
        source: origin ? `${robots}\nSitemap: ${origin}/sitemap.xml\n` : robots,
      });
      if (origin)
        this.emitFile({
          type: 'asset',
          fileName: 'sitemap.xml',
          source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${origin}/login</loc></url></urlset>\n`,
        });
    },
  };
};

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
      siteAddress({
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
          // Hanya yang dipakai semua halaman. Sisanya dibagi sendiri menurut halaman yang memuatnya,
          // supaya grafik, Excel, dan peta tidak ikut terunduh di halaman login.
          manualChunks: (id) => {
            if (/node_modules\/@?firebase\//.test(id)) return 'firebase';
            if (
              /node_modules\/(react|react-dom|react-router|react-router-dom|scheduler)\//.test(
                id,
              )
            )
              return 'react';
          },
        },
      },
    },
  };
});
