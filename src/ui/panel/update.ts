import { APP_NAME, VERSION } from '../../constants';
import { updateURL } from '../../meta.js';
import { gmRequest } from '../../gm';
import { cmpVer } from '../../subscriptions/refresh';
import { icon } from '../icons';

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

export function bindUpdate(button: HTMLButtonElement, result: HTMLElement): void {
  button.onclick = async () => {
    button.disabled = true;
    result.hidden = true;
    const label = button.innerHTML;
    button.textContent = '检查中…';
    const message = document.createElement('span');
    const dismiss = document.createElement('button');
    dismiss.className = 'icon-btn';
    dismiss.innerHTML = icon('close', 15);
    dismiss.setAttribute('aria-label', '关闭更新提示');
    dismiss.onclick = () => { result.hidden = true; button.focus(); };
    result.replaceChildren(message, dismiss);
    try {
      const latest = await checkForUpdate();
      const newer = cmpVer(latest, VERSION) > 0;
      result.dataset.state = newer ? 'available' : 'success';
      message.textContent = newer ? `发现新版本 v${latest}，请在油猴中确认更新。` :
        latest === VERSION ? `已是最新版本 v${VERSION}` : `当前 v${VERSION}，更新源为 v${latest}，无需更新`;
      if (newer) {
        const link = document.createElement('a');
        link.href = updateURL;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = '前往更新';
        link.title = '若浏览器接管安装，请复制链接到油猴的「从 URL 安装」';
        const copy = document.createElement('button');
        copy.textContent = '复制地址';
        copy.title = '在油猴的「实用工具 → 从 URL 安装」里粘贴';
        copy.onclick = async () => {
          try {
            await navigator.clipboard.writeText(updateURL);
            copy.textContent = '已复制';
            message.textContent = '请在油猴「实用工具 → 从 URL 安装」中粘贴。';
          } catch {
            const field = document.createElement('input');
            field.readOnly = true;
            field.value = updateURL;
            field.setAttribute('aria-label', '更新地址');
            message.replaceChildren(field);
            field.select();
          }
        };
        dismiss.before(link, copy);
      }
    } catch (e) {
      result.dataset.state = 'error';
      message.textContent = e instanceof Error ? e.message : '检查失败，请稍后重试';
    } finally {
      result.hidden = false;
      button.disabled = false;
      button.innerHTML = label;
    }
  };
}
