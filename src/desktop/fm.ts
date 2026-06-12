/**
 * FM (私人漫游) launcher using raw Chrome DevTools Protocol (WebSocket).
 *
 * Strategy (from CloudMusic_Auto_Player reference):
 * 1. Kill existing cloudmusic processes
 * 2. Launch cloudmusic.exe with --remote-debugging-port=9222
 * 3. Connect via raw CDP WebSocket
 * 4. Navigate to the FM/漫游 section by clicking the sidebar
 * 5. Click the 私人漫游 button — desktop client handles FM internally after that
 */
import { execSync, spawn } from 'node:child_process';
import WebSocket from 'ws';

const NETEASE_PATH = 'C:\\Softwares\\NetEase\\CloudMusic\\cloudmusic.exe';
const DEBUG_PORT = 9222;
const CDP_BASE = `http://127.0.0.1:${DEBUG_PORT}`;

function killNeteaseProcesses(): void {
  try {
    execSync('taskkill /f /im cloudmusic.exe 2>nul', {
      timeout: 5000, stdio: 'ignore', windowsHide: true,
    });
  } catch { /* ignore */ }
}

async function waitForDebugPort(timeoutMs = 25000): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const resp = await fetch(`${CDP_BASE}/json/version`);
      if (resp.ok) return true;
    } catch { /* not ready */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

async function getPageWsUrl(): Promise<string | null> {
  try {
    const resp = await fetch(`${CDP_BASE}/json`);
    const pages: Array<{ webSocketDebuggerUrl: string; type: string }> = await resp.json();
    return pages.find((p) => p.type === 'page')?.webSocketDebuggerUrl ?? null;
  } catch {
    return null;
  }
}

function cdpCommand(ws: WebSocket, method: string, params?: Record<string, unknown>): Promise<any> {
  return new Promise((resolve, reject) => {
    const id = Math.floor(Math.random() * 1e9);
    const msg = JSON.stringify({ id, method, params: params || {} });
    const timeout = setTimeout(() => reject(new Error(`CDP timeout: ${method}`)), 15000);
    const handler = (data: Buffer) => {
      try {
        const resp = JSON.parse(data.toString());
        if (resp.id === id) {
          clearTimeout(timeout);
          ws.off('message', handler);
          if (resp.error) reject(new Error(resp.error.message));
          else resolve(resp.result);
        }
      } catch { /* ignore */ }
    };
    ws.on('message', handler);
    ws.send(msg);
  });
}

async function evalInPage(ws: WebSocket, expression: string): Promise<any> {
  const result = await cdpCommand(ws, 'Runtime.evaluate', {
    expression, returnByValue: true,
  });
  return result?.result?.value;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function startFmMode(): Promise<{ success: boolean; message: string }> {
  console.error('[fm] Launching Netease with CDP...');

  killNeteaseProcesses();
  await sleep(1000);

  spawn(NETEASE_PATH, [`--remote-debugging-port=${DEBUG_PORT}`], {
    detached: true, stdio: 'ignore', windowsHide: true,
  }).unref();

  if (!(await waitForDebugPort())) {
    return { success: false, message: 'Debug port not available. Is cloudmusic.exe installed?' };
  }

  // Wait for UI + login
  await sleep(5000);

  const wsUrl = await getPageWsUrl();
  if (!wsUrl) {
    return { success: false, message: 'No debuggable page found.' };
  }

  let ws: WebSocket;
  try {
    ws = new WebSocket(wsUrl);
    await new Promise<void>((resolve, reject) => {
      ws.once('open', resolve);
      ws.once('error', (e) => reject(e));
    });
  } catch (err: unknown) {
    return { success: false, message: `WebSocket connection failed: ${(err as Error).message}` };
  }

  try {
    await cdpCommand(ws, 'Runtime.enable');

    // Phase 1: Navigate to FM section by clicking sidebar "漫游"
    await evalInPage(ws, `(function(){
      var all = document.querySelectorAll('*');
      for (var i = 0; i < all.length; i++) {
        var el = all[i];
        if (el.children.length > 0) continue;
        var txt = el.textContent || '';
        if (txt.indexOf('漫游') !== -1 && txt.length < 80) {
          // Climb up to find a clickable ancestor
          for (var p = el.parentElement; p; p = p.parentElement) {
            if (['A','LI'].indexOf(p.tagName) !== -1 || p.getAttribute('data-log')) {
              p.click(); return 'nav:' + p.tagName;
            }
          }
          el.click(); return 'nav:' + el.tagName;
        }
      }
      return 'nav:notfound';
    })()`);

    await sleep(3000);

    // Phase 2: Click the 私人漫游 button
    await evalInPage(ws, `(function(){
      var miniBar = document.getElementById('page_pc_mini_bar');
      if (miniBar) {
        var btns = miniBar.querySelectorAll('button');
        for (var i = 0; i < btns.length; i++) {
          var t = btns[i].getAttribute('title') || '';
          if (t.indexOf('漫游') !== -1) { btns[i].click(); return; }
        }
      }
      // Fallback: click any button with 漫游 title
      var allBtns = document.querySelectorAll('button[title]');
      for (var j = 0; j < allBtns.length; j++) {
        if ((allBtns[j].getAttribute('title')||'').indexOf('漫游') !== -1) {
          allBtns[j].click(); return;
        }
      }
    })()`);

    await sleep(1500);
    ws.close();

    return { success: true, message: '私人漫游已启动！' };
  } catch (err: unknown) {
    try { ws.close(); } catch {}
    return { success: false, message: `CDP error: ${(err as Error).message}` };
  }
}
