import { describe, it, expect } from 'vitest';
import { buildRequest, parseResponse, parseError } from './provider';

const img = { base64: 'AAAA', mimeType: 'image/png' };

describe('buildRequest — per-provider request shape', () => {
  it('OpenAI: endpoint, bearer auth, data-URL image', () => {
    const r = buildRequest({ provider: 'openai', apiKey: 'sk-test' }, img);
    expect(r.url).toContain('api.openai.com');
    expect(r.headers['Authorization']).toBe('Bearer sk-test');
    const body = JSON.parse(r.body);
    expect(body.model).toBe('gpt-4o-mini');
    expect(JSON.stringify(body)).toContain('data:image/png;base64,AAAA');
  });

  it('Anthropic: x-api-key, version header, base64 source block', () => {
    const r = buildRequest({ provider: 'anthropic', apiKey: 'sk-ant' }, img);
    expect(r.url).toContain('api.anthropic.com');
    expect(r.headers['x-api-key']).toBe('sk-ant');
    expect(r.headers['anthropic-version']).toBeTruthy();
    const body = JSON.parse(r.body);
    expect(body.messages[0].content[0].source.data).toBe('AAAA');
    expect(body.messages[0].content[0].source.media_type).toBe('image/png');
  });

  it('Google: key in query string, inline_data part', () => {
    const r = buildRequest({ provider: 'google', apiKey: 'g-key' }, img);
    expect(r.url).toContain('generativelanguage.googleapis.com');
    expect(r.url).toContain('key=g-key');
    const body = JSON.parse(r.body);
    expect(body.contents[0].parts[0].inline_data.data).toBe('AAAA');
  });
});

describe('parseResponse — per-provider text extraction', () => {
  it('OpenAI', () => {
    expect(parseResponse('openai', { choices: [{ message: { content: 'A red barn.' } }] })).toBe('A red barn.');
  });
  it('Anthropic', () => {
    expect(parseResponse('anthropic', { content: [{ type: 'text', text: 'A red barn.' }] })).toBe('A red barn.');
  });
  it('Google', () => {
    expect(parseResponse('google', { candidates: [{ content: { parts: [{ text: 'A red barn.' }] } }] })).toBe('A red barn.');
  });
  it('throws on empty / unparseable response', () => {
    expect(() => parseResponse('openai', {})).toThrow();
    expect(() => parseResponse('anthropic', { content: [] })).toThrow();
  });
});

describe('parseError', () => {
  it('surfaces the provider error message', () => {
    expect(parseError('openai', 401, { error: { message: 'Invalid API key' } })).toContain('Invalid API key');
  });
  it('falls back to HTTP status when no message', () => {
    expect(parseError('google', 500, null)).toContain('500');
  });
});
