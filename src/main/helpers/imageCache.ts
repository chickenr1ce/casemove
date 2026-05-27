import { app } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import log from 'electron-log';

const IMAGES_JSON_URL =
  'https://raw.githubusercontent.com/ByMykel/counter-strike-image-tracker/refs/heads/main/static/images.json';

const CACHE_FILENAME = 'cs2-images-cache.json';
const CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

let imageMap: Map<string, string> | null = null;
let cacheFilePath: string | null = null;
let initPromise: Promise<void> | null = null;

function getCachePath(): string {
  if (cacheFilePath) return cacheFilePath;
  cacheFilePath = path.join(app.getPath('userData'), CACHE_FILENAME);
  return cacheFilePath;
}

function readCache(): Record<string, string> | null {
  try {
    const cachePath = getCachePath();
    if (!fs.existsSync(cachePath)) return null;

    const stats = fs.statSync(cachePath);
    const age = Date.now() - stats.mtimeMs;
    if (age > CACHE_MAX_AGE_MS) {
      log.info('Image cache expired, will refresh');
      return null;
    }

    const raw = fs.readFileSync(cachePath, 'utf-8');
    const data = JSON.parse(raw);
    log.info(
      `Loaded ${Object.keys(data).length} image URLs from disk cache`
    );
    return data;
  } catch (err) {
    log.warn('Failed to read image cache:', err);
    return null;
  }
}

function writeCache(data: Record<string, string>): void {
  try {
    const cachePath = getCachePath();
    fs.writeFileSync(cachePath, JSON.stringify(data), 'utf-8');
    log.info(`Wrote ${Object.keys(data).length} image URLs to disk cache`);
  } catch (err) {
    log.warn('Failed to write image cache:', err);
  }
}

async function fetchImagesJson(): Promise<Record<string, string>> {
  log.info('Fetching images.json from GitHub...');
  const https = require('https');
  return new Promise((resolve, reject) => {
    https.get(IMAGES_JSON_URL, (res: any) => {
      if (res.statusCode !== 200) {
        reject(new Error(`Failed to fetch images.json: HTTP ${res.statusCode}`));
        return;
      }
      let body = '';
      res.on('data', (chunk: string) => (body += chunk));
      res.on('end', () => {
        try {
          const data = JSON.parse(body) as Record<string, string>;
          log.info(`Fetched ${Object.keys(data).length} image URLs from GitHub`);
          resolve(data);
        } catch (err) {
          reject(err);
        }
      });
    }).on('error', reject);
  });
}

export async function initImageCache(): Promise<void> {
  // Guard against double-init: return existing promise if already started
  if (initPromise) return initPromise;

  initPromise = (async () => {
    // Try disk cache first
    let data = readCache();

    // If no valid cache, fetch from network
    if (!data) {
      try {
        data = await fetchImagesJson();
        writeCache(data);
      } catch (err) {
        log.error('Failed to fetch images.json:', err);
        // Try stale cache as last resort
        data = readCacheStale();
        if (!data) {
          log.error('No image cache available, images will not resolve');
          imageMap = new Map();
          return;
        }
      }
    } else {
      // Refresh in background
      fetchImagesJson()
        .then((fresh) => writeCache(fresh))
        .catch((err) => log.warn('Background image refresh failed:', err));
    }

    imageMap = new Map(Object.entries(data));
  })();

  return initPromise;
}

function readCacheStale(): Record<string, string> | null {
  try {
    const cachePath = getCachePath();
    if (!fs.existsSync(cachePath)) return null;
    const raw = fs.readFileSync(cachePath, 'utf-8');
    log.info('Using stale image cache as fallback');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * Resolve an image_inventory path to a full CDN URL.
 * Returns undefined if no mapping found.
 */
export function getImageUrl(imagePath: string): string | undefined {
  if (!imageMap) return undefined;
  return imageMap.get(imagePath);
}

/**
 * Return the full image mapping for bulk transfer to renderer.
 * Waits for initImageCache() to complete before returning.
 * Returns a plain object suitable for IPC serialization.
 */
export async function getImageMapping(): Promise<Record<string, string>> {
  if (initPromise) {
    await initPromise;
  }
  if (!imageMap) return {};
  return Object.fromEntries(imageMap);
}
