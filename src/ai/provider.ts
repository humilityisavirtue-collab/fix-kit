// Provider abstraction for BYOK AI alt text.
// All three providers receive the same input (base64 image + prompt) and
// return a plain string, so alt-text.ts never branches on provider.

export type AIProvider = 'openai' | 'anthropic' | 'google';

export interface ProviderConfig {
  provider: AIProvider;
  apiKey: string;
}

export interface ImagePayload {
  /** Base64-encoded image bytes (no data: prefix) */
  base64: string;
  /** e.g. "image/png" */
  mimeType: string;
}

interface ProviderRequest {
  url: string;
  headers: Record<string, string>;
  body: string;
}

/** Default vision-capable, cheap-tier model per provider. */
const DEFAULT_MODELS: Record<AIProvider, string> = {
  openai: 'gpt-4o-mini',
  anthropic: 'claude-haiku-4-5-20251001',
  google: 'gemini-2.0-flash',
};

const ALT_PROMPT =
  'Write concise alt text for this image for screen reader users. ' +
  'Describe the essential content or function in under 120 characters. ' +
  'Do not start with "image of" or "picture of". Reply with the alt text only.';

export function buildRequest(config: ProviderConfig, image: ImagePayload): ProviderRequest {
  const model = DEFAULT_MODELS[config.provider];

  switch (config.provider) {
    case 'openai':
      return {
        url: 'https://api.openai.com/v1/chat/completions',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify({
          model,
          max_tokens: 100,
          messages: [{
            role: 'user',
            content: [
              { type: 'text', text: ALT_PROMPT },
              { type: 'image_url', image_url: { url: `data:${image.mimeType};base64,${image.base64}` } },
            ],
          }],
        }),
      };

    case 'anthropic':
      return {
        url: 'https://api.anthropic.com/v1/messages',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': config.apiKey,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model,
          max_tokens: 100,
          messages: [{
            role: 'user',
            content: [
              { type: 'image', source: { type: 'base64', media_type: image.mimeType, data: image.base64 } },
              { type: 'text', text: ALT_PROMPT },
            ],
          }],
        }),
      };

    case 'google':
      return {
        url: `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(config.apiKey)}`,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            parts: [
              { inline_data: { mime_type: image.mimeType, data: image.base64 } },
              { text: ALT_PROMPT },
            ],
          }],
          generationConfig: { maxOutputTokens: 100 },
        }),
      };
  }
}

/** Extract the model's text reply from a provider response body. */
export function parseResponse(provider: AIProvider, json: any): string {
  let text: unknown;

  switch (provider) {
    case 'openai':
      text = json?.choices?.[0]?.message?.content;
      break;
    case 'anthropic':
      text = json?.content?.find((b: any) => b.type === 'text')?.text;
      break;
    case 'google':
      text = json?.candidates?.[0]?.content?.parts?.find((p: any) => typeof p.text === 'string')?.text;
      break;
  }

  if (typeof text !== 'string' || !text.trim()) {
    throw new Error(`${provider}: empty or unparseable response`);
  }
  return text.trim();
}

/** Pull a human-readable error out of a non-2xx provider response. */
export function parseError(provider: AIProvider, status: number, json: any): string {
  const msg =
    json?.error?.message ??      // openai + google + anthropic all nest under error.message
    json?.message ??
    `HTTP ${status}`;
  return `${provider}: ${msg}`;
}
