// Thin wrapper over Capacitor's native bridge. In a normal browser these are no-ops.
const Cap = window.Capacitor;

export const isNative = !!Cap?.isNativePlatform?.();

export function hasPlugin(name) {
  return isNative && !!Cap.PluginHeaders?.some((h) => h.name === name);
}

export function callNative(plugin, method, options = {}) {
  if (!hasPlugin(plugin)) return Promise.reject(new Error(`${plugin} not available`));
  return Cap.nativePromise(plugin, method, options);
}
