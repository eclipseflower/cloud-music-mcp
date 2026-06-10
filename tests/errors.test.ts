import { describe, it, expect } from 'vitest';
import { mapNeteaseError, isSuccess } from '../src/netease/errors.js';

describe('mapNeteaseError', () => {
  it('returns null for success response (code 200)', () => {
    expect(mapNeteaseError({ code: 200 })).toBeNull();
  });

  it('maps -2 to AUTH_REQUIRED', () => {
    const err = mapNeteaseError({ code: -2, message: 'need login' });
    expect(err!.code).toBe('AUTH_REQUIRED');
    expect(err!.neteaseCode).toBe(-2);
  });

  it('maps -460 to COPYRIGHT_RESTRICTED', () => {
    const err = mapNeteaseError({ code: -460 });
    expect(err!.code).toBe('COPYRIGHT_RESTRICTED');
  });

  it('maps 301 to PHONE_VERIFICATION_NEEDED', () => {
    const err = mapNeteaseError({ code: 301 });
    expect(err!.code).toBe('PHONE_VERIFICATION_NEEDED');
  });

  it('maps -105 to RATE_LIMITED', () => {
    const err = mapNeteaseError({ code: -105 });
    expect(err!.code).toBe('RATE_LIMITED');
  });

  it('returns generic API_ERROR for unknown codes', () => {
    const err = mapNeteaseError({ code: 999, message: 'something broke' });
    expect(err!.code).toBe('API_ERROR');
    expect(err!.message).toBe('something broke');
  });
});

describe('isSuccess', () => {
  it('true for code 200', () => expect(isSuccess({ code: 200 })).toBe(true));
  it('false for code -2', () => expect(isSuccess({ code: -2 })).toBe(false));
});
