const GAP = 12;

/** Jarak panel melayang ke tepi layar, sudah termasuk status bar dan navbar perangkat. */
export function safeEdges() {
  const style = getComputedStyle(document.documentElement);
  const edge = (name: string) =>
    GAP + (parseFloat(style.getPropertyValue(name)) || 0);
  return {
    top: edge('--sat'),
    bottom: edge('--sab'),
    left: edge('--sal'),
    right: edge('--sar'),
  };
}
