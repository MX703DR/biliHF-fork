// 本插件备份与 PiliPlus 同步独立：自定义文件路径，可选另一套 WebDAV 登录。
import { EMPTY_PILIPLUS, discoverPiliPlusFiles, downloadWebDavBackup, loadWebDavSettings, piliPlusConnection, readPiliPlusBlockedUsers, restoreWebDavBackup, saveWebDavSettings, testPiliPlusConnection, testWebDavConnection, uploadWebDavBackup, webDavBackupUrl, writePiliPlusBlockedUsers } from '../../../webdav';
import { resolveWebDavFilePath } from '../../../webdav-directory';
import type { PiliPlusFile, WebDavSettings } from '../../../webdav';
import { APP_NAME } from '../../../constants';
import { rescanAfterRuleChange } from '../../../dom';
import { confirmModal } from '../../confirm';
import { toast, updateBadge } from '../../toast';
import { q } from '../ctx';
import type { PanelSection } from '../ctx';

export const webdavSection: PanelSection = {
  tab: 'cloud',
  render(host, ctx) {
    let saved = loadWebDavSettings();
    const sec = document.createElement('div');
    const fields = (prefix: string) => `
      <div class="bfb-webdav-fields">
        <label>WebDAV 仓库地址<input type="url" id="${prefix}url" placeholder="https://dav.example.com/dav/" autocomplete="off"></label>
        <div class="pair">
          <label>用户名<input type="text" id="${prefix}user" placeholder="WebDAV 用户名" autocomplete="off"></label>
          <label>应用密码或密钥<input type="password" id="${prefix}pass" autocomplete="new-password"></label>
        </div>
      </div>`;
    sec.innerHTML = `
      <section class="sec">
        <h3>WebDAV 备份<small>规则与过滤开关</small></h3>
        ${fields('bfb-wd-')}
        <div class="toolbar">
          <button class="act" id="bfb-wd-upload">立即备份</button><button class="act ghost" id="bfb-wd-restore">从云端恢复</button>
          <button class="act ghost" id="bfb-wd-test">测试连接</button>
        </div>
        <div class="stat" id="bfb-wd-status" role="status"></div>
        <details class="help"><summary>备份位置与权限</summary>
          <div class="hint" id="bfb-wd-path"></div>
          <div class="hint">测试只读。首次连接时请核对域名，选择「总是允许此域名」。首次备份自动建目录，恢复时兼容旧目录。备份不含登录凭据、统计和个人状态。请使用 HTTPS。</div>
        </details>
      </section>
      <section class="sec">
        <h3>PiliPlus 名单<small>双向去重</small></h3>
        <p class="hint">仅追加缺少的 UID，不同步视频或其他设置。</p>
        <div class="bfb-webdav-fields">
          <label>仓库内的文件或目录<input type="text" id="bfb-wd-piliplus-path" placeholder="留空自动查找 PiliPlus/" autocomplete="off"></label>
        </div>
        <div class="hint">目录下默认读取 <code>piliplus_settings_phone.json</code></div>
        <label class="switch"><span>使用独立 WebDAV 登录<small id="bfb-wd-account-mode"></small></span>
          <input id="bfb-wd-piliplus-separate" type="checkbox" role="switch" aria-label="使用独立 WebDAV 登录" aria-controls="bfb-wd-piliplus-fields"></label>
        <div id="bfb-wd-piliplus-fields" hidden>${fields('bfb-wd-piliplus-')}</div>
        <label id="bfb-wd-devices" hidden>设备备份<select id="bfb-wd-device" aria-label="PiliPlus 设备备份"></select></label>
        <div class="hint" id="bfb-wd-found"></div>
        <div class="toolbar">
          <button class="act ghost" id="bfb-wd-piliplus-read">合并到本地</button><button class="act ghost" id="bfb-wd-piliplus-write">合并到 PiliPlus</button>
          <button class="act ghost" id="bfb-wd-piliplus-test">测试文件</button>
        </div>
        <div class="stat" id="bfb-wd-piliplus-status" role="status"></div>
        <details class="help"><summary>目标文件与同步范围</summary>
          <div class="hint" id="bfb-wd-piliplus-target"></div>
          <div class="hint">只修改 <code>localcache.recommendBlockedMids</code>，兼容 <code>localCache</code>。检测到多个备份时请先选择设备。测试文件不会写入云端。</div>
        </details>
      </section>
      <div class="cloud-save"><span id="bfb-wd-save-state" role="status">设置仅保存在本机。测试或同步时自动保存。</span>
        <button class="act ghost" id="bfb-wd-save">保存设置</button>
      </div>`;
    host.appendChild(sec);
    const url = q<HTMLInputElement>(sec, '#bfb-wd-url'); const username = q<HTMLInputElement>(sec, '#bfb-wd-user');
    const password = q<HTMLInputElement>(sec, '#bfb-wd-pass'); let status = q(sec, '#bfb-wd-status');
    const saveState = q(sec, '#bfb-wd-save-state');
    const device = q<HTMLSelectElement>(sec, '#bfb-wd-device'); const devices = q(sec, '#bfb-wd-devices');
    const found = q(sec, '#bfb-wd-found'); const path = q(sec, '#bfb-wd-path');
    const piliPath = q<HTMLInputElement>(sec, '#bfb-wd-piliplus-path'); const piliTarget = q(sec, '#bfb-wd-piliplus-target');
    const piliUrl = q<HTMLInputElement>(sec, '#bfb-wd-piliplus-url'); const piliUser = q<HTMLInputElement>(sec, '#bfb-wd-piliplus-user');
    const piliPass = q<HTMLInputElement>(sec, '#bfb-wd-piliplus-pass'); const piliFields = q(sec, '#bfb-wd-piliplus-fields');
    const separateButton = q<HTMLInputElement>(sec, '#bfb-wd-piliplus-separate');
    const controls = sec.querySelectorAll<HTMLInputElement | HTMLButtonElement | HTMLSelectElement>('button,input,select');
    url.value = saved.url; username.value = saved.username;
    const p = saved.piliPlus || EMPTY_PILIPLUS;
    separateButton.checked = p.separate;
    piliPath.value = p.path; piliUrl.value = p.url; piliUser.value = p.username;
    let files: PiliPlusFile[] = []; let discoveryKey = '';
    // 已存密钥不回填到网页 DOM。改换账号或服务器后不再沿用旧密钥。
    const sameAccount = (input: HTMLInputElement, user: HTMLInputElement, old: { url: string; username: string }) =>
      input.value.trim().replace(/\/+$/, '') === old.url.replace(/\/+$/, '') && user.value === old.username;
    const secret = (input: HTMLInputElement, user: HTMLInputElement, field: HTMLInputElement, old: typeof saved | typeof p) => {
      const reusable = sameAccount(input, user, old);
      field.placeholder = reusable && old.password ? '已保存，留空保持不变' : '输入应用密码或密钥';
      return field.value || (reusable ? old.password : '');
    };
    const values = (): WebDavSettings => ({
      url: url.value, username: username.value, password: secret(url, username, password, saved),
      piliPlus: { path: piliPath.value, separate: separateButton.checked, url: piliUrl.value, username: piliUser.value,
        password: secret(piliUrl, piliUser, piliPass, saved.piliPlus || EMPTY_PILIPLUS) },
    });
    const key = (s: WebDavSettings) => JSON.stringify([piliPlusConnection(s), s.piliPlus?.path || '']);
    const showSeparate = () => {
      piliFields.hidden = !separateButton.checked;
      q(sec, '#bfb-wd-account-mode').textContent = separateButton.checked ? '仅用于 PiliPlus，不影响脚本备份。' : '当前使用上方的 WebDAV 账号。';
    };
    const showPath = (s: WebDavSettings) => {
      try { path.textContent = s.url.trim() ? `本插件备份：${webDavBackupUrl(s)}` : `本插件备份：仓库/${APP_NAME}/config.json`; }
      catch { path.textContent = '请填写有效的本插件 WebDAV 仓库地址'; }
      try {
        const connection = piliPlusConnection(s);
        piliTarget.textContent = `${s.piliPlus?.separate ? '独立服务' : '共用本插件服务'} · PiliPlus：${s.piliPlus?.path.trim() ? resolveWebDavFilePath(connection.url, s.piliPlus.path) : connection.url + 'PiliPlus/（自动识别）'}`;
      } catch { piliTarget.textContent = separateButton.checked ? '请填写独立 WebDAV 地址与配置路径' : 'PiliPlus 默认共用本插件的 WebDAV 地址与凭据'; }
    };
    showSeparate();
    showPath(values());
    const readAndSave = () => {
      const s = saveWebDavSettings(values());
      saved = s;
      url.value = s.url; if (s.piliPlus?.separate) piliUrl.value = s.piliPlus.url;
      password.value = piliPass.value = '';
      showPath(values());
      saveState.textContent = '设置已保存到本机';
      saveState.dataset.state = 'success';
      sec.removeAttribute('data-pending');
      return s;
    };
    const setBusy = (busy: boolean, pili = false) => {
      if (busy) {
        status = q(sec, pili ? '#bfb-wd-piliplus-status' : '#bfb-wd-status');
        status.textContent = '';
      }
      controls.forEach(b => b.disabled = busy);
      sec.setAttribute('aria-busy', String(busy));
      status.dataset.state = busy ? 'pending' : status.dataset.state === 'error' ? 'error' : 'success';
    };
    const fail = (e: unknown) => {
      const msg = e instanceof Error ? e.message : String(e);
      status.dataset.state = 'error';
      status.textContent = msg;
      toast(`WebDAV：${msg}`, 'error');
    };
    const setFiles = (s: WebDavSettings, next: PiliPlusFile[]) => {
      const previous = discoveryKey === key(s) ? device.value : '';
      files = next; discoveryKey = key(s); device.replaceChildren();
      if (files.length > 1) device.add(new Option('请选择要合并的设备', ''));
      for (const f of files) device.add(new Option(`${({ phone: '手机', pad: '平板', desktop: '桌面', custom: '自定义' } as Record<string, string>)[f.device]} · ${f.name}`, f.url));
      if (previous && files.some((f) => f.url === previous)) device.value = previous;
      devices.hidden = files.length <= 1;
      found.textContent = files.length === 1 ? `已选择 ${files[0].name}` : files.length ? `已识别 ${files.length} 个 PiliPlus 设备备份，请选择后测试或合并。` : '尚未识别 PiliPlus 备份。请填写实际路径，或先在 PiliPlus 中备份设置。';
    };
    const invalidate = () => {
      sec.dataset.pending = 'true';
      saveState.dataset.state = 'pending';
      saveState.textContent = '尚未保存。测试或同步时自动保存。';
      files = []; discoveryKey = ''; device.replaceChildren(); devices.hidden = true; found.textContent = '';
      sec.querySelectorAll('.stat').forEach(el => { el.textContent = ''; });
      showPath(values());
    };
    for (const field of [url, username, password, piliPath, piliUrl, piliUser, piliPass]) field.addEventListener('input', invalidate);
    separateButton.onchange = () => { showSeparate(); invalidate(); };
    const chosenFile = async (s: WebDavSettings) => {
      if (discoveryKey !== key(s)) setFiles(s, await discoverPiliPlusFiles(s));
      if (!files.length) throw new Error('未找到 PiliPlus 配置，请先在 PiliPlus 中备份设置，并确认仓库目录正确');
      if (files.length > 1 && !device.value) throw new Error('请先选择要合并的 PiliPlus 设备备份');
      return files.length === 1 ? files[0].url : device.value;
    };
    q(sec, '#bfb-wd-save').onclick = () => {
      try { readAndSave(); } catch (e) { status = saveState; fail(e); }
    };
    q(sec, '#bfb-wd-test').onclick = async () => {
      setBusy(true); status.textContent = '正在验证仓库。油猴询问时请选择「总是允许此域名」。';
      try {
        const result = await testWebDavConnection(readAndSave());
        status.textContent = result.legacy ? '连接成功，已找到旧版备份，可直接恢复。'
          : result.backupExists ? '连接成功，已找到脚本备份。' : '连接成功，点击“立即备份”创建备份。';
        toast('WebDAV 连接成功', 'success');
      } catch (e) { fail(e); } finally { setBusy(false); }
    };
    q(sec, '#bfb-wd-piliplus-test').onclick = async () => {
      setBusy(true, true); status.textContent = '正在只读校验文件。油猴询问时请选择「总是允许此域名」。';
      try {
        const s = readAndSave();
        const selected = discoveryKey === key(s) && device.value ? device.value : undefined;
        try {
          const result = await testPiliPlusConnection(s, selected);
          if (discoveryKey !== key(s)) setFiles(s, await discoverPiliPlusFiles(s));
          status.textContent = `PiliPlus 文件可读，格式有效，共 ${result.remoteCount} 个屏蔽用户；未修改云端文件`;
          toast('PiliPlus 文件连接成功', 'success');
        } catch (e) {
          // 首次自动发现多个设备时显示选择框，不擅自选手机或覆盖第一份文件。
          if (e instanceof Error && e.message.startsWith('发现多个 PiliPlus')) setFiles(s, await discoverPiliPlusFiles(s));
          throw e;
        }
      } catch (e) { fail(e); } finally { setBusy(false); }
    };
    q(sec, '#bfb-wd-upload').onclick = async () => {
      setBusy(true); status.textContent = '正在创建备份目录并上传配置…';
      try { await uploadWebDavBackup(readAndSave()); status.textContent = `最近备份成功：${new Date().toLocaleString()}`; toast('配置已备份到 WebDAV', 'success'); }
      catch (e) { fail(e); } finally { setBusy(false); }
    };
    q(sec, '#bfb-wd-restore').onclick = async () => {
      setBusy(true);
      try {
        const s = readAndSave();
        if (!await confirmModal('从 WebDAV 恢复规则与过滤开关？\n\n对应配置以云端备份为准；凭据、统计与个人状态不变。', { title: '从 WebDAV 恢复', okText: '恢复', danger: true })) return;
        status.textContent = '正在下载并校验配置备份…'; restoreWebDavBackup(await downloadWebDavBackup(s));
        status.textContent = '已从 WebDAV 恢复配置';
        rescanAfterRuleChange(); updateBadge(); toast('已从 WebDAV 恢复配置', 'success'); ctx.rerender();
      } catch (e) { fail(e); } finally { setBusy(false); }
    };
    q(sec, '#bfb-wd-piliplus-read').onclick = async () => {
      setBusy(true, true); status.textContent = '正在识别并读取 PiliPlus 屏蔽用户…';
      try {
        const s = readAndSave(); const result = await readPiliPlusBlockedUsers(s, await chosenFile(s));
        rescanAfterRuleChange(); updateBadge(); status.textContent = `已读取 ${result.remoteCount} 个用户，新增 ${result.added} 个；本地现有 ${result.localCount} 个 UID`;
        toast(`已从 PiliPlus 合并 ${result.added} 个屏蔽用户`, 'success');
        ctx.invalidateLists();
      } catch (e) { fail(e); } finally { setBusy(false); }
    };
    q(sec, '#bfb-wd-piliplus-write').onclick = async () => {
      setBusy(true, true);
      try {
        const s = readAndSave(); const chosen = await chosenFile(s);
        if (!await confirmModal(`向 ${files.find((f) => f.url === chosen)?.name} 合并 UID 黑名单？\n\n仅在末尾追加不重复的 UID。已有用户与其他设置保持不变。`, { title: '合并 PiliPlus 屏蔽名单', okText: '合并' })) return;
        status.textContent = '正在校验并更新 PiliPlus 配置…'; const result = await writePiliPlusBlockedUsers(s, chosen);
        status.textContent = `已向 PiliPlus 新增 ${result.added} 个用户，远端共 ${result.written} 个${result.skippedInvalidUids ? `，跳过 ${result.skippedInvalidUids} 个非数字 UID` : ''}`;
        toast(`已向 PiliPlus 合并 ${result.added} 个屏蔽用户`, 'success');
      } catch (e) { fail(e); } finally { setBusy(false); }
    };
  },
};
