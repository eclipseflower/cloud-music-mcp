import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import { loginStatus, loginQrKey, loginQrCreate, loginQrCheck } from '../netease/api.js';
import { CONFIG, ensureDataDir } from '../config.js';
import type { UserProfile } from '../types/index.js';

async function handleLoginStatus(): Promise<{
  loggedIn: boolean;
  user?: UserProfile;
}> {
  const result = await loginStatus();
  // code 200 = logged in, even if account/profile are null
  if (!result.success) return { loggedIn: false };

  const inner = result.data as Record<string, unknown> | undefined;
  const code = inner?.code as number | undefined;
  if (code !== 200) return { loggedIn: false };

  const profile = (inner?.profile as any) || (inner?.account as any);
  if (!profile || !profile.userId) {
    // Logged in but no profile data returned — still treat as logged in
    return { loggedIn: true };
  }

  return {
    loggedIn: true,
    user: {
      userId: profile.userId,
      nickname: profile.nickname,
      avatarUrl: profile.avatarUrl,
      signature: profile.signature ?? '',
    },
  };
}

async function handleQrLogin(): Promise<{
  qrKey: string;
  qrImagePath: string;
}> {
  const keyResult = await loginQrKey();
  if (!keyResult.success || !keyResult.data?.unikey) {
    throw new Error('Failed to get QR key');
  }
  const qrKey: string = keyResult.data.unikey;

  const qrResult = await loginQrCreate(qrKey);
  if (!qrResult.success || !qrResult.data?.qrimg) {
    throw new Error('Failed to generate QR code');
  }

  ensureDataDir();
  const base64: string = qrResult.data.qrimg;
  const buffer = Buffer.from(
    base64.replace(/^data:image\/\w+;base64,/, ''),
    'base64',
  );
  fs.writeFileSync(CONFIG.qrcodeFile, buffer);

  // Auto-open with system image viewer
  const platform = process.platform;
  try {
    if (platform === 'win32') {
      execSync(`start "" "${CONFIG.qrcodeFile}"`, { shell: 'cmd.exe' });
    } else if (platform === 'darwin') {
      execSync(`open "${CONFIG.qrcodeFile}"`);
    } else {
      execSync(`xdg-open "${CONFIG.qrcodeFile}"`);
    }
  } catch {
    // opening failed — user can manually open the file
  }

  return { qrKey, qrImagePath: CONFIG.qrcodeFile };
}

async function handleCheckLogin(qrKey: string): Promise<{
  status: 'pending' | 'success' | 'expired' | 'cancelled';
  user?: UserProfile;
}> {
  const result = await loginQrCheck(qrKey);

  if (result.success) {
    // code 803
    const profile = result.data?.profile || result.data?.account;
    return {
      status: 'success',
      user: profile
        ? {
            userId: profile.userId,
            nickname: profile.nickname,
            avatarUrl: profile.avatarUrl,
            signature: profile.signature ?? '',
          }
        : undefined,
    };
  }

  const code: number = result.error?.neteaseCode ?? -1;

  if (code === 800) return { status: 'expired' };
  if (code === 802) return { status: 'cancelled' };

  return { status: 'pending' };
}

export function registerLoginTools(server: McpServer): void {
  server.tool(
    'login_status',
    'Check current Netease Cloud Music login state',
    {},
    async () => {
      const status = await handleLoginStatus();
      return {
        content: [{ type: 'text', text: JSON.stringify(status, null, 2) }],
      };
    },
  );

  server.tool(
    'qr_login',
    'Generate a QR code for Netease login. Opens the image automatically.',
    {},
    async () => {
      try {
        const result = await handleQrLogin();
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  ...result,
                  hint: 'Scan the QR code with Netease Cloud Music app, then call check_login',
                },
                null,
                2,
              ),
            },
          ],
        };
      } catch (err: unknown) {
        return {
          content: [{ type: 'text', text: `Error: ${(err as Error).message}` }],
          isError: true,
        };
      }
    },
  );

  server.tool(
    'check_login',
    'Check QR code login status',
    {
      qrKey: z.string().describe('The qr_key returned by qr_login'),
    },
    async ({ qrKey }) => {
      const status = await handleCheckLogin(qrKey);
      return {
        content: [{ type: 'text', text: JSON.stringify(status, null, 2) }],
      };
    },
  );
}
