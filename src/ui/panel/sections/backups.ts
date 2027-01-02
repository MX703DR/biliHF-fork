// 配置备份：自动快照的查看与回滚。没有 UI 的备份等于没有备份——
// 存在 GM 存储里、用户翻不到的东西，出事时救不了任何人。
import { loadBackups, restoreBackup } from '../../../config';
import type { ConfigBackup } from '../../../config';
import { rescanAfterRuleChange } from '../../../dom';
import { escapeHtml } from '../../../util';
import { toast, updateBadge } from '../../toast';
import { confirmModal } from '../../confirm';
import { q } from '../ctx';
import type { PanelSection } from '../ctx';

// 说人话：「reason: shrink」对用户毫无信息量。
const REASON_TEXT: Record<string, string> = {
  upgrade: '脚本升级前',
  shrink: '规则骤减前',
  restore: '恢复操作前',
};

export const backupsSection: PanelSection = {
  tab: 'backup',
  render(host, ctx) {
    const sec = document.createElement('div');
    sec.className = 'sec';
    sec.innerHTML = `<h3>自动备份<small>保留最近 5 份</small></h3>
      <div class="hint">升级、恢复或规则大幅减少前，脚本会自动保存当前配置。</div>
      <div id="bfb-bk-list" style="margin-top:6px"></div>`;
    host.appendChild(sec);
    const listEl = q(sec, '#bfb-bk-list');

    const render = () => {
      const list = loadBackups();
      listEl.innerHTML = '';
      if (!list.length) {
        const e = document.createElement('div');
        e.className = 'empty';
        e.textContent = '暂无本地备份';
        listEl.appendChild(e);
        return;
      }
      list.forEach((b: ConfigBackup) => {
        const row = document.createElement('div');
        row.className = 'line-action snapshot';
        const tx = document.createElement('span');
        const when = new Date(b.ts).toLocaleString('zh-CN', { hour12: false });
        tx.innerHTML =
          `<strong>${escapeHtml(when)}</strong><small>${escapeHtml(REASON_TEXT[b.reason] || b.reason)} · v${escapeHtml(b.version)} · ${Number(b.rules)} 条规则</small>`;
        tx.title = `备份于 ${when}，脚本版本 v${b.version}，含 ${b.rules} 条规则`;
        row.appendChild(tx);

        const btn = document.createElement('button');
        btn.className = 'act ghost';
        btn.textContent = '恢复';
        btn.setAttribute('aria-label', '恢复 ' + when + ' 的备份');
        btn.title = '用这份备份覆盖当前配置（覆盖前会先把当前状态也备份一次）';
        btn.onclick = () => {
          confirmModal(
            `用这份备份覆盖当前配置？\n\n备份时间：${when}\n含规则：${b.rules} 条\n\n当前配置会先被自动备份一次，所以这一步也是可撤销的。`,
            { title: '恢复配置备份', okText: '恢复', danger: true }
          ).then((ok) => {
            if (!ok) return;
            if (!restoreBackup(b)) return toast('恢复失败：这份备份的内容已损坏或被清理', 'error');
            rescanAfterRuleChange();
            updateBadge();
            ctx.rerender();
            toast(`已恢复到 ${when} 的备份（${b.rules} 条规则）`, 'success');
          });
        };
        row.appendChild(btn);
        listEl.appendChild(row);
      });
    };
    render();
  },
};
