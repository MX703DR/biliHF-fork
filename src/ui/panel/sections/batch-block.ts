// 批量拉黑当前页：先从已屏蔽卡片和本地缓存读取 UID。仅在用户确认后查询缺失项。
import { CONFIG } from '../../../config';
import { ATTR_BLOCKED } from '../../../constants';
import { doBlacklistMany } from '../../../blacklist';
import { extractCardInfo } from '../../../cardinfo';
import { fetchView, cachedUid } from '../../../api';
import { toast } from '../../toast';
import { confirmModal } from '../../confirm';
import { refreshPanelIfOpen } from '../../hooks';
import { q, setBatchBusy } from '../ctx';
import type { PanelSection } from '../ctx';

export const batchBlockSection: PanelSection = {
  tab: 'batch',
  render(host) {
    const batch = document.createElement('div');
    batch.className = 'sec';
    batch.innerHTML = `<h3>当前页面</h3>
      <div class="hint">将本页已屏蔽卡片的 UP 主加入账号黑名单。缺少 UID 时会联网解析，无法一键撤销。</div>
      <div class="toolbar">
        <fieldset data-batch-actions><button class="act danger" id="bfb-batch-block">批量拉黑本页已屏蔽的 UP 主</button></fieldset>
        <button class="act ghost" id="bfb-batch-stop" hidden>停止</button>
      </div>
      <div class="stat" id="bfb-batch-status" role="status"></div>`;
    host.appendChild(batch);
    const status = q(batch, '#bfb-batch-status');
    const stop = q<HTMLButtonElement>(batch, '#bfb-batch-stop');
    const finish = (text: string) => {
      status.textContent = text;
      setBatchBusy(host, false);
      stop.hidden = true;
      stop.onclick = null;
    };
    q(batch, '#bfb-batch-block').onclick = async () => {
      const blocked = document.querySelectorAll('[' + ATTR_BLOCKED + ']');
      const users = new Map<string, string>();
      const missing = new Map<string, string>();
      let skipped = 0;
      for (const card of blocked) {
        const i = extractCardInfo(card);
        const uid = i.uid || (i.bvid && cachedUid(i.bvid));
        if (uid) users.set(String(uid), i.up || '');
        else if (i.bvid) missing.set(i.bvid, i.up || '');
        else skipped++;
      }
      if (!users.size && !missing.size) {
        status.textContent = blocked.length ? '已屏蔽的卡片中没有可识别的 UID 或 BV 号。' : '当前页还没有被屏蔽的卡片。';
        return;
      }
      const lookup = missing.size ? `另有 ${missing.size} 个视频需联网查询 UID。${CONFIG.blacklistCollab ? '解析时会包括联合作者。' : ''}` : '';
      const skip = skipped ? `已跳过 ${skipped} 张缺少 UID 和 BV 号的卡片。` : '';
      if (!await confirmModal(`已识别 ${users.size} 位 UP 主。${lookup}${skip}\n\n确认后将去重并写入账号黑名单。停止只会取消后续操作，已拉黑的用户需手动解除。`, {
        title: '批量拉黑确认', okText: '确认拉黑', danger: true,
      })) return;

      setBatchBusy(host, true);
      stop.hidden = false;
      stop.disabled = false;
      let cancelled = false;
      let cancel = () => { cancelled = true; };
      stop.onclick = () => {
        stop.disabled = true;
        status.textContent = '正在停止，等待当前请求完成…';
        cancel();
      };
      // 每次只查一个 BV，停止后不再排队，也不会进入账号写入阶段。
      let done = 0;
      for (const [bvid, name] of missing) {
        status.textContent = `正在解析 UID · ${++done}/${missing.size}`;
        await new Promise<void>(resolve => fetchView(bvid, d => {
          if (d?.owner?.mid) users.set(String(d.owner.mid), d.owner.name || name);
          else skipped++;
          if (CONFIG.blacklistCollab && Array.isArray(d?.staff)) {
            for (const s of d.staff) if (s?.mid) users.set(String(s.mid), s.name || '');
          }
          resolve();
        }, undefined, true));
        if (cancelled) return finish('已停止解析，未写入账号黑名单。');
      }
      if (!users.size) return finish('没有解析到 UID，未写入账号黑名单。');
      status.textContent = `准备拉黑 ${users.size} 位 UP 主…`;
      const task = doBlacklistMany(
        Array.from(users, ([uid, name]) => ({ uid, name })),
        r => {
          const msg = `${r.cancelled ? '已停止' : '批量拉黑完成'} · 已处理 ${r.done}/${r.total}，新增 ${r.added}，已在名单 ${r.already}，失败 ${r.failed.length}` +
            (skipped ? `，未识别 ${skipped} 项` : '');
          finish(msg);
          toast(msg, r.failed.length ? 'warn' : 'success');
          refreshPanelIfOpen();
        },
        pg => { status.textContent = `${pg.paused ? '风控暂停 ' + pg.wait + 's' : '拉黑中'} · ${pg.done}/${pg.total}`; }
      );
      cancel = () => task.cancel();
    };
  },
};
