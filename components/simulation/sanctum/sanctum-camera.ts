/**
 * Shared Sanctum camera projection, pan/zoom clamping, and hit-test utilities
 * used across both SanctumThreeLayer (WebGL) and CanvasVisualLayer (2D).
 */

export interface SanctumCameraState {
  zoom: number;
  panX: number;
  panY: number;
}

export const SANCTUM_WORLD_WIDTH = 1280;
export const SANCTUM_WORLD_HEIGHT = 760;
export const SANCTUM_VIEWBOX = { x: -500, y: -320, width: 1000, height: 640 } as const;

/**
 * Compute visible world-space bounds for viewport culling centered around the
 * Sanctum origin (0, 0) instead of the top-left VIEWBOX edge (-500, -320).
 */
export function getVisibleSceneBounds(
  width: number,
  height: number,
  zoom: number,
  pan: { x: number; y: number }
): { x: number; y: number; width: number; height: number } {
  if (zoom <= 1.05 || width <= 0 || height <= 0) {
    return { ...SANCTUM_VIEWBOX };
  }
  const scale = Math.min(width / SANCTUM_VIEWBOX.width, height / SANCTUM_VIEWBOX.height);
  const safeZoom = Math.max(0.1, zoom);
  const viewWidth = SANCTUM_VIEWBOX.width / safeZoom;
  const viewHeight = SANCTUM_VIEWBOX.height / safeZoom;
  const originX = SANCTUM_VIEWBOX.x + SANCTUM_VIEWBOX.width / 2; // 0
  const originY = SANCTUM_VIEWBOX.y + SANCTUM_VIEWBOX.height / 2; // 0
  const centerX = originX - pan.x / Math.max(0.1, scale * safeZoom);
  const centerY = originY - pan.y / Math.max(0.1, scale * safeZoom);
  return {
    x: centerX - viewWidth / 2,
    y: centerY - viewHeight / 2,
    width: viewWidth,
    height: viewHeight,
  };
}

export function clampZoom(zoom: number, min = 0.55, max = 3.2): number {
  if (!Number.isFinite(zoom)) return 1;
  return Math.max(min, Math.min(max, zoom));
}

export function clampPan(
  panX: number,
  panY: number,
  zoom: number,
  maxRadius = 640
): { x: number; y: number } {
  const limit = maxRadius * Math.max(1, zoom);
  return {
    x: Number.isFinite(panX) ? Math.max(-limit, Math.min(limit, panX)) : 0,
    y: Number.isFinite(panY) ? Math.max(-limit, Math.min(limit, panY)) : 0,
  };
}

/** Convert client/canvas pixel coordinates to Sanctum world coordinates. */
export function screenToWorld(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
  camera: SanctumCameraState
): { x: number; y: number } {
  const cx = rect.width / 2;
  const cy = rect.height / 2;
  const baseScale = Math.min(rect.width / SANCTUM_WORLD_WIDTH, rect.height / SANCTUM_WORLD_HEIGHT);
  const scale = Math.max(0.01, baseScale * camera.zoom);
  return {
    x: (clientX - rect.left - cx - camera.panX) / scale,
    y: (clientY - rect.top - cy - camera.panY) / scale,
  };
}

/** Find the closest entity within `hitRadius` world units of `(worldX, worldY)`. */
export function pickNearestWorldPoint<T extends { x: number; y: number }>(
  items: readonly T[],
  worldX: number,
  worldY: number,
  hitRadius = 22
): T | null {
  let best: T | null = null;
  let bestDistSq = hitRadius * hitRadius;
  for (const item of items) {
    const dx = item.x - worldX;
    const dy = item.y - worldY;
    const distSq = dx * dx + dy * dy;
    if (distSq <= bestDistSq) {
      bestDistSq = distSq;
      best = item;
    }
  }
  return best;
}
