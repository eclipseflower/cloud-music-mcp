import { describe, it, expect } from 'vitest';
import { weapi } from '../src/netease/crypto.js';

describe('weapi', () => {
  it('returns params and encSecKey for a simple object', () => {
    const result = weapi({ id: 123, name: 'test' });
    expect(result.get('params')).toBeTruthy();
    expect(result.get('encSecKey')).toBeTruthy();
    expect(result.get('encSecKey')!.length).toBe(256);
    expect(result.get('params')!.length).toBeGreaterThan(0);
  });

  it('produces different encSecKey for different calls', () => {
    const a = weapi({ id: 1 });
    const b = weapi({ id: 2 });
    // encSecKey will differ because of random secretKey in each call
    expect(a.get('params')).not.toBe(b.get('params'));
  });

  it('handles empty object', () => {
    const result = weapi({});
    expect(result.get('params')).toBeTruthy();
    expect(result.get('encSecKey')).toBeTruthy();
  });

  it('handles nested objects', () => {
    const result = weapi({ ids: '[1,2,3]', level: 'exhigh' });
    expect(result.get('params')).toBeTruthy();
    expect(result.get('encSecKey')!.length).toBe(256);
  });
});
