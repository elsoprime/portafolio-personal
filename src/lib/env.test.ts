import { describe, expect, it } from 'vitest';
import { parseEnv } from './env';

describe('parseEnv', () => {
  it('defaults STRAPI_URL to the local Strapi and leaves the token unset', () => {
    const env = parseEnv({});
    expect(env.STRAPI_URL).toBe('http://localhost:1337');
    expect(env).not.toHaveProperty('STRAPI_TOKEN');
  });

  it('keeps a valid URL and token', () => {
    expect(parseEnv({ STRAPI_URL: 'https://cms.example.com', STRAPI_TOKEN: 'abc' })).toMatchObject({
      STRAPI_URL: 'https://cms.example.com',
      STRAPI_TOKEN: 'abc',
    });
  });

  it('rejects an invalid STRAPI_URL', () => {
    expect(() => parseEnv({ STRAPI_URL: 'not a url' })).toThrow();
  });

  it('rejects an empty STRAPI_TOKEN', () => {
    expect(() => parseEnv({ STRAPI_TOKEN: '' })).toThrow();
  });
});

describe('parseEnv: NEXT_PUBLIC_SITE_URL (D20)', () => {
  it('defaults to the local dev server outside a production deploy', () => {
    expect(parseEnv({}).NEXT_PUBLIC_SITE_URL).toBe('http://localhost:3000');
    expect(parseEnv({ VERCEL_ENV: 'preview' }).NEXT_PUBLIC_SITE_URL).toBe('http://localhost:3000');
  });

  it('keeps the configured domain', () => {
    expect(parseEnv({ NEXT_PUBLIC_SITE_URL: 'https://example.cl' }).NEXT_PUBLIC_SITE_URL).toBe('https://example.cl');
    expect(
      parseEnv({ VERCEL_ENV: 'production', NEXT_PUBLIC_SITE_URL: 'https://example.cl' }).NEXT_PUBLIC_SITE_URL,
    ).toBe('https://example.cl');
  });

  it('is required in a production deploy, with an error that names it', () => {
    expect(() => parseEnv({ VERCEL_ENV: 'production' })).toThrow(/NEXT_PUBLIC_SITE_URL/);
  });

  it('rejects a value that is not an http(s) URL', () => {
    expect(() => parseEnv({ NEXT_PUBLIC_SITE_URL: 'example.cl' })).toThrow(/NEXT_PUBLIC_SITE_URL/);
    expect(() => parseEnv({ NEXT_PUBLIC_SITE_URL: 'ftp://example.cl' })).toThrow(/NEXT_PUBLIC_SITE_URL/);
  });
});
