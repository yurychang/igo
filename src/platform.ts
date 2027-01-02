declare global {
  interface Window {
    platform?: string;
  }
}
export const mac = window.platform === "darwin";
export const gpuName = mac ? "Metal" : "OpenCL";
export const shortcut = (key: string, shift = false) =>
  mac
    ? (shift ? "⇧" : "") + "⌘" + key
    : "Ctrl+" + (shift ? "Shift+" : "") + key;
