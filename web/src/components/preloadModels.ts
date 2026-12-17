import { TOUCH, WEAK } from "@/lib/device";

/**
 * What the loading screen waits for: the hero's own mascot only (touch devices: the first frames of its turntable). Every
 * other model or video loads when its section is scrolled near (MascotArt), its still picture standing in until then.
 */
export async function preloadModels(onProgress: (fraction: number) => void): Promise<void> {
  if (WEAK) return; // still pictures only
  if (TOUCH) return (await import("./hero/HeroTurn")).firstFrames(onProgress);
  const THREE = await import("three");
  await new Promise<void>((resolve) => {
    const m = THREE.DefaultLoadingManager;
    const before = { onProgress: m.onProgress, onLoad: m.onLoad, onError: m.onError };
    const done = () => (Object.assign(m, before), resolve());
    m.onProgress = (_url, loaded, total) => onProgress(total ? loaded / total : 0);
    m.onLoad = done;
    m.onError = done; // a failed model just keeps its artwork; never hold the page
    import("./hero/Mascot3D").catch(done); // queues its model as it is imported, so the hooks above come first
  });
}
