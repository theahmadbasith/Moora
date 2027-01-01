import '@testing-library/jest-dom/vitest';

// Node 25 ke atas punya localStorage sendiri yang kosong dan menutupi milik jsdom.
if (typeof localStorage === 'undefined') {
  const saved = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) =>
        void saved.set(key, String(value)),
      removeItem: (key: string) => void saved.delete(key),
      clear: () => saved.clear(),
    },
  });
}
