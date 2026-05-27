/**
 * Resolves CS2 item image paths to full CDN URLs.
 *
 * Call initImageMap() once at startup to load the mapping from the main process.
 * After initialization, createCSGOImage() performs synchronous lookups.
 */

let imageMap: Map<string, string> = new Map();

/**
 * Initialize the image URL mapping by fetching it from the main process.
 * Must be called before createCSGOImage() can resolve URLs.
 */
export async function initImageMap(): Promise<void> {
  try {
    const mapping: Record<string, string> =
      await window.electron.ipcRenderer.getImageMapping();
    imageMap = new Map(Object.entries(mapping));
    console.log(`Image map loaded: ${imageMap.size} entries`);
  } catch (err) {
    console.error('Failed to load image map:', err);
  }
}

/**
 * Create a full CS2 item image URL from an image_inventory path.
 * Falls back through several resolution strategies:
 * 1. Exact match in the ByMykel image map
 * 2. _light_large → _light suffix fallback (for pre-CS2 path compatibility)
 * 3. Return path unchanged if no mapping found
 */
export function createCSGOImage(urlEndpath: string): string {
  if (!urlEndpath) return '';

  // Map not loaded yet — return empty to avoid 404 from relative paths.
  // Components will re-render once initImageMap() completes.
  if (imageMap.size === 0) {
    return '';
  }

  // Exact match
  if (imageMap.has(urlEndpath)) {
    return imageMap.get(urlEndpath)!;
  }

  // Fallback: try _light instead of _light_large (old code may use legacy suffix)
  if (urlEndpath.includes('_light_large')) {
    const altPath = urlEndpath.replace('_light_large', '_light');
    if (imageMap.has(altPath)) {
      return imageMap.get(altPath)!;
    }
  }

  // No mapping found — return path unchanged (will likely 404)
  return urlEndpath;
}
