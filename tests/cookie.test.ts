import { describe, it, expect } from 'vitest';
import { extractFromResponse } from '../src/netease/cookie.js';

describe('extractFromResponse', () => {
  it('parses set-cookie header correctly', () => {
    const result = extractFromResponse({
      'set-cookie': ['MUSIC_U=abc123; Path=/; HttpOnly', '__csrf=xyz; Path=/'],
    });
    expect(result).toBe('MUSIC_U=abc123; __csrf=xyz');
  });

  it('handles missing set-cookie', () => {
    expect(extractFromResponse({})).toBe('');
  });

  it('handles single cookie string', () => {
    const result = extractFromResponse({
      'set-cookie': 'MUSIC_U=abc123; Path=/; HttpOnly',
    });
    expect(result).toBe('MUSIC_U=abc123');
  });
});
