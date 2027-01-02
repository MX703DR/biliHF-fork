import { APP_NAME, VERSION } from '../../constants';
import { updateURL } from '../../meta.js';
import { gmRequest } from '../../gm';
import { cmpVer } from '../../subscriptions/refresh';

// 只读取此项目的 UserScript 头。更新入口始终取构建时的固定地址，不采用响应里的链接。
export function remoteVersion(text: string): string {
  const head = /^\s*\/\/ ==UserScript==\r?\n([\s\S]*?)\r?\n\/\/ ==\/UserScript==(?:\r?\n|$)/.exec(text.slice(0, 8192))?.[1];
  const version = head?.match(/^\/\/\s+@version[ \t]+(\d+(?:\.\d+){1,3})[ \t]*\r?$/m)?.[1];
  if (!version || head?.match(/^\/\/\s+@name[ \t]+(\S+)/m)?.[1] !== APP_NAME ||
      head?.match(/^\/\/\s+@namespace[ \t]+(\S+)/m)?.[1] !== 'https://github.com/MX703DR/biliHF-fork') {
    throw new Error('未读到本脚本的有效版本信息');
  }
  return version;
}

let pending: Promise<string> | undefined;
export function checkForUpdate(): Promise<string> {
  if (pending) return pending;
  pending = new Promise<string>((resolve, reject) => {
    const fail = () => reject(new Error('无法访问 GitHub，请检查网络或油猴域名权限'));
    const sent = gmRequest({
      method: 'GET', url: updateURL, headers: { Range: 'bytes=0-8191' },
      timeout: 12000, anonymous: true, nocache: true,
      onload: r => {
        if (r.status !== 200 && r.status !== 206) return reject(new Error(`更新源返回 HTTP ${r.status}`));
        try { resolve(remoteVersion(r.responseText)); } catch (e) { reject(e); }
      },
      ontimeout: () => reject(new Error('检查超时，请稍后重试')),
      onerror: fail, onabort: fail,
    });
    if (!sent) fail();
  }).finally(() => { pending = undefined; });
  return pending;
}

export function bindUpdate(button: HTMLButtonElement): void {
  let available = false;
  const show = (state: string, label: string, title: string) => {
    button.dataset.state = state;
    button.textContent = label;
    button.title = title;
  };
  button.onclick = async () => {
    if (button.disabled) return;
    if (available) {
      // 油猴会取消 .user.js 导航并自行打开确认页。显式使用当前页，避免留下空白标签。
      const link = document.createElement('a');
      link.href = updateURL;
      link.target = '_self';
      link.rel = 'noreferrer';
      link.click();
      return;
    }
    button.disabled = true;
    show('pending', '检查中…', '正在读取版本信息');
    try {
      const latest = await checkForUpdate();
      available = cmpVer(latest, VERSION) > 0;
      if (available) show('available', `更新 v${latest}`, `在油猴中确认更新到 v${latest}`);
      else show('success', '已是最新', `更新源 v${latest}，点击重新检查`);
    } catch (e) {
      show('error', '重新检查', e instanceof Error ? e.message : '检查失败，请稍后重试');
    } finally {
      button.disabled = false;
    }
  };
}
