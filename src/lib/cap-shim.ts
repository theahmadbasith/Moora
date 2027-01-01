/** Lampu kilat kamera web. */
async function setTorch(on: boolean) {
  try {
    const track = ((window as any).__mooraStream as MediaStream | undefined)?.getVideoTracks()[0];
    if ((track?.getCapabilities?.() as any)?.torch) await (track as any).applyConstraints({ advanced: [{ torch: on }] });
  } catch { /* kamera tanpa lampu */ }
}
export const Torch = {
  async isEnabled() { return { enabled: false }; },
  enable: () => setTorch(true),
  disable: () => setTorch(false),
};
