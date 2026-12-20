import { describe, expect, it } from 'vitest';
import { displayUrl } from './contact';

describe('displayUrl', () => {
  it('drops the protocol and the trailing slash', () => {
    expect(displayUrl('https://github.com/elsoprime')).toBe('github.com/elsoprime');
    expect(displayUrl('http://github.com/elsoprime/')).toBe('github.com/elsoprime');
  });
});
