// AI-powered alt text generation (BYOK).
// Runs in the background service worker — content scripts can't make
// cross-origin calls, the SW can via host_permissions.

import { buildRequest, parseResponse, parseError, type ProviderConfig } from './provider';

/** Hard cap on images processed per page — protects the user's API bill. */
export const MAX_IMAGES_PER_PAGE = 10;

/** Skip images larger than this (base64 bloat + provider payload limits). */
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

const SUPPORTED_MIME = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp']);

export interface AltTextResult {
  src: string;
  alt?: string;
  error?: string;
}

/** Generate alt text for a single image URL. Throws on any failure. */
export async function generateAltText(src: string, config: ProviderConfig): Promise<string> {
  const image = await fetchImageAsBase64(src);
  const req = buildRequest(config, image);

  const res = await fetch(req.url, { method: 'POST', headers: req.headers, body: req.body });
  const json = await res.json().catch(() => null);

  if (!res.ok) {
    throw new Error(parseError(config.provider, res.status, json));
  }

  return cleanAltText(parseResponse(config.provider, json));
}

/**
 * Generate alt text for a batch of image URLs, sequentially (rate-limit
 * friendly). Individual failures are captured per-image, never thrown —
 * one broken image must not sink the batch.
 */
export async function generateAltTexts(
  srcs: string[],
  config: ProviderConfig
): Promise<AltTextResult[]> {
  const results: AltTextResult[] = [];

  for (const src of srcs.slice(0, MAX_IMAGES_PER_PAGE)) {
    try {
      results.push({ src, alt: await generateAltText(src, config) });
    } catch (e) {
      results.push({ src, error: e instanceof Error ? e.message : String(e) });
    }
  }

  // Anything past the cap is reported, not silently dropped
  for (const src of srcs.slice(MAX_IMAGES_PER_PAGE)) {
    results.push({ src, error: `skipped: page cap of ${MAX_IMAGES_PER_PAGE} images reached` });
  }

  return results;
}

// ── helpers ──

async function fetchImageAsBase64(src: string): Promise<{ base64: string; mimeType: string }> {
  const res = await fetch(src);
  if (!res.ok) throw new Error(`image fetch failed: HTTP ${res.status}`);

  const blob = await res.blob();
  if (blob.size > MAX_IMAGE_BYTES) {
    throw new Error(`image too large (${Math.round(blob.size / 1024)}KB > 4MB cap)`);
  }

  const mimeType = normalizeMime(blob.type, src);
  if (!SUPPORTED_MIME.has(mimeType)) {
    throw new Error(`unsupported image type: ${mimeType || 'unknown'}`);
  }

  const buf = await blob.arrayBuffer();
  return { base64: bytesToBase64(new Uint8Array(buf)), mimeType };
}

function normalizeMime(blobType: string, src: string): string {
  const t = (blobType || '').split(';')[0].trim().toLowerCase();
  if (t && t !== 'application/octet-stream') return t === 'image/jpg' ? 'image/jpeg' : t;
  // Fall back to extension sniffing for servers with lazy Content-Type
  const ext = src.split('?')[0].split('.').pop()?.toLowerCase();
  const byExt: Record<string, string> = {
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
    gif: 'image/gif', webp: 'image/webp',
  };
  return byExt[ext || ''] || t;
}

function bytesToBase64(bytes: Uint8Array): string {
  // btoa on chunks — String.fromCharCode(...bytes) overflows the arg limit on big images
  let binary = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

function cleanAltText(text: string): string {
  let alt = text.trim()
    .replace(/^["'“”]+|["'“”]+$/g, '')  // strip wrapping quotes
    .replace(/^(image|picture|photo|graphic)\s+(of|showing)\s+/i, '')
    .replace(/\s+/g, ' ');
  // Screen readers do better with short alt; hard-trim runaway responses
  if (alt.length > 150) alt = alt.slice(0, 147).trimEnd() + '…';
  return alt;
}
