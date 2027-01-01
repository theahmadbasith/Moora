import path from 'path';
import { defineConfig } from 'vitest/config';

/** Tes yang butuh emulator Firestore. Jalankan lewat `npm run test:rules`. */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/rules/**/*.test.ts'],
    testTimeout: 15000,
    hookTimeout: 30000,
    fileParallelism: false,
    env: {
      VITE_USE_EMULATORS: 'true',
      VITE_FIREBASE_API_KEY: 'demo',
      VITE_FIREBASE_PROJECT_ID: 'demo-moora',
      VITE_FIREBASE_APP_ID: '1:1:web:1',
    },
  },
  resolve: { alias: { '@': path.resolve(__dirname, './src') } },
});
