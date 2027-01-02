/**
 * Global Type Definitions
 * Mendeklarasikan tipe untuk library eksternal yang di-inject secara global
 */

/** Harus sama dengan metode @JavascriptInterface di android-native/java/com/moora/pos/MooraBridge.kt. */
interface MooraNativeBridge {
  call: (id: string, method: string, argsJson: string) => void;
  printHtml?: (html: string, title: string) => void;
  shareFile?: (payloadJson: string) => string;
  getInsets?: () => string;
  setSystemBars?: (payloadJson: string) => void;
  playSplash?: () => void;
  hideSplash?: () => void;
  setSplash?: (hue: string) => void;
  keepAwake?: (on: boolean) => void;
  vibrate?: (durationMs: number) => void;
}

declare global {
  interface Window {
    /**
     * Midtrans Snap - Payment gateway integration
     * Docs: https://docs.midtrans.com/en/snap/integration-guide
     */
    snap?: {
      pay: (
        token: string,
        options: {
          onSuccess?: (result: any) => void;
          onPending?: (result: any) => void;
          onError?: (result: any) => void;
          onClose?: () => void;
        },
      ) => void;
    };

    /**
     * Native bridge injected by Moora Android patch (Tauri)
     */
    MooraNative?: MooraNativeBridge;

    /**
     * Tauri internals marker
     */
    __TAURI_INTERNALS__?: any;
    __TAURI__?: any;
  }
}

export {};
