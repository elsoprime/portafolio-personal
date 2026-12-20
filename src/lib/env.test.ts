import { describe, expect, it } from 'vitest';
import { parseEnv } from './env';

describe('parseEnv', () => {
  it('defaults STRAPI_URL to the local Strapi and leaves the token unset', () => {
    expect(parseEnv({})).toEqual({ STRAPI_URL: 'http://localhost:1337' });
  });

  it('keeps a valid URL and token', () => {
    expect(parseEnv({ STRAPI_URL: 'https://cms.example.com', STRAPI_TOKEN: 'abc' })).toEqual({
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
