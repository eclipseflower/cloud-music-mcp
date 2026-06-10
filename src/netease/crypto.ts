import crypto from 'node:crypto';

// ---- Publicly known Netease constants (from Binaryify/NeteaseCloudMusicApi) ----
const MODULUS_HEX = '00e0b509f6259df8642dbc35662901477df22677ec152b5ff68ace615bb7b725152b3ab17a876aea8a5aa76d2e417629ec4ee341f56135fccf695280104e0312ecbda92557c93870114af6c9d05c4f7f0c3685b7a46bee255932575cce10b424d813cfe4875d3e82047b97ddef52741d546b8e289dc6935b3ecec462db0a22b8e7';
const PUBLIC_KEY_HEX = '010001'; // 65537
const NONCE_KEY = '0CoJUm6Qyw8W8jud';
const IV = '0102030405060708';
const LINUX_API_KEY = 'rFgB&h#%2?^eDg:Q';

// ---- RSA: modular exponentiation via native BigInt ----

function modPow(base: bigint, exponent: bigint, modulus: bigint): bigint {
  if (modulus === 1n) return 0n;
  let result = 1n;
  base = base % modulus;
  while (exponent > 0n) {
    if (exponent & 1n) {
      result = (result * base) % modulus;
    }
    exponent >>= 1n;
    base = (base * base) % modulus;
  }
  return result;
}

function zfill(str: string, length: number): string {
  return str.padStart(length, '0');
}

function rsaEncrypt(text: string): string {
  const reversed = Buffer.from(text.split('').reverse().join(''));
  const textHex = reversed.toString('hex');

  const biText = BigInt(`0x${textHex}`);
  const biEx = BigInt(`0x${PUBLIC_KEY_HEX}`);
  const biMod = BigInt(`0x${MODULUS_HEX}`);
  const biRet = modPow(biText, biEx, biMod);

  return zfill(biRet.toString(16), 256);
}

// ---- AES ----

function aesEncryptCbc(text: string, key: string): string {
  const cipher = crypto.createCipheriv(
    'aes-128-cbc',
    Buffer.from(key, 'utf-8'),
    Buffer.from(IV, 'utf-8'),
  );
  const encrypted = Buffer.concat([cipher.update(text, 'utf-8'), cipher.final()]);
  return encrypted.toString('base64');
}

function aesEncryptEcb(text: string, key: string): string {
  const cipher = crypto.createCipheriv(
    'aes-128-ecb',
    Buffer.from(key, 'utf-8'),
    null, // ECB has no IV
  );
  cipher.setAutoPadding(true);
  const encrypted = Buffer.concat([cipher.update(text, 'utf-8'), cipher.final()]);
  return encrypted.toString('base64');
}

// ---- Public API ----

/**
 * weapi (Web API) encryption.
 * Used by most music.163.com API endpoints.
 * Returns form-encoded body params to POST.
 */
export function weapi(data: Record<string, unknown>): URLSearchParams {
  const text = JSON.stringify(data);
  const secretKey = crypto.randomBytes(16).toString('hex').slice(0, 16);

  // Two-pass AES-128-CBC:
  const pass1 = aesEncryptCbc(text, NONCE_KEY);
  const params = aesEncryptCbc(pass1, secretKey);

  const encSecKey = rsaEncrypt(secretKey);

  return new URLSearchParams({ params, encSecKey });
}

/**
 * linuxapi encryption.
 * Used by some endpoints (e.g., personal FM, daily recommend).
 */
export function linuxapi(data: Record<string, unknown>): URLSearchParams {
  const text = JSON.stringify(data);
  const encrypted = aesEncryptEcb(text, LINUX_API_KEY);
  return new URLSearchParams({ eparams: encrypted });
}
