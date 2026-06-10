import type { MCPError } from '../types/index.js';

const ERROR_MAP: Record<number, { code: string; message: string }> = {
  [-2]: {
    code: 'AUTH_REQUIRED',
    message: 'Not logged in or cookie expired. Please re-login.',
  },
  [-460]: {
    code: 'COPYRIGHT_RESTRICTED',
    message: 'This song is restricted due to copyright.',
  },
  [301]: {
    code: 'PHONE_VERIFICATION_NEEDED',
    message: 'Phone verification required for this account.',
  },
  [-105]: {
    code: 'RATE_LIMITED',
    message: 'Too many requests. Please wait and try again.',
  },
};

export function mapNeteaseError(body: Record<string, unknown>): MCPError | null {
  const code = body.code as number | undefined;
  if (code === undefined || code === 200) return null;

  const mapped = ERROR_MAP[code];
  if (mapped) {
    return { code: mapped.code, message: mapped.message, neteaseCode: code };
  }

  return {
    code: 'API_ERROR',
    message: (body.message as string) || `Netease API error: ${code}`,
    neteaseCode: code,
  };
}

export function isSuccess(body: Record<string, unknown>): boolean {
  return body.code === 200;
}
