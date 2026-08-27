import { describe, it, expect, vi, afterEach } from 'vitest';
import { generateAltTexts, MAX_IMAGES_PER_PAGE } from './alt-text';

const config = { provider: 'anthropic' as const, apiKey: 'k' };

/** A 4-byte PNG blob standing in for a fetched image. */
function imageResponse() {
  return new Response(new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/png' }), { status: 200 });
}
function captionResponse(text: string) {
  return new Response(JSON.stringify({ content: [{ type: 'text', text }] }), { status: 200 });
}

afterEach(() => vi.restoreAllMocks());

describe('generateAltTexts', () => {
  it('captions each image and isolates a per-image failure', async () => {
    globalThis.fetch = vi.fn(async (url: any) => {
      const u = String(url);
      if (u.includes('api.anthropic.com')) return captionResponse('A photo of a fox');
      if (u.includes('broken')) return new Response('nope', { status: 404 });
      return imageResponse();
    }) as any;

    const results = await generateAltTexts(
      ['https://x/a.png', 'https://x/broken.png', 'https://x/c.png'],
      config
    );

    expect(results).toHaveLength(3);
    const captioned = results.filter(r => r.alt);
    expect(captioned).toHaveLength(2);
    expect(captioned[0].alt).toContain('fox');
    expect(results.find(r => r.src.includes('broken'))?.error).toBeTruthy();
  });

  it(`caps the batch at ${MAX_IMAGES_PER_PAGE} images and reports the overflow`, async () => {
    const fetchMock = vi.fn(async (url: any) => {
      if (String(url).includes('api.anthropic.com')) return captionResponse('x');
      return imageResponse();
    });
    globalThis.fetch = fetchMock as any;

    const srcs = Array.from({ length: MAX_IMAGES_PER_PAGE + 2 }, (_, i) => `https://x/${i}.png`);
    const results = await generateAltTexts(srcs, config);

    expect(results).toHaveLength(MAX_IMAGES_PER_PAGE + 2);
    // exactly MAX images processed → 2 image-fetch + caption calls each = 2*MAX fetches
    expect(fetchMock).toHaveBeenCalledTimes(MAX_IMAGES_PER_PAGE * 2);
    const overflow = results.slice(MAX_IMAGES_PER_PAGE);
    expect(overflow.every(r => r.error?.includes('cap'))).toBe(true);
  });
});
