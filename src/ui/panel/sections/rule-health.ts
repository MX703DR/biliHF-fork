// 规则体检：让「我的规则集」本身可被审视。
//
// 用户的规则是一年年攒下来的，攒的过程没有反馈——加了就再也不知道它有没有用。
// 于是两类问题会一直烂在名单里：一条过宽的两字词天天误伤，一条打错字的规则一次都没生效。
// 本区把持久化的规则级命中数摊开：拦得最多的排前面（过宽的嫌疑），观察够久仍零命中的单列（写错的嫌疑），
// 并就地给「✂删」——发现问题和修问题必须在同一个地方，否则用户看完还得去列表里翻。
import { CONFIG } from '../../../config';
import { ruleHealth, pruneRuleStats, OBSERVE_DAYS } from '../../../rulehealth';
import { removeFromList, restoreToList, toggleRuleDisabled } from '../../../rules';
import { escapeHtml } from '../../../util';
import { toast } from '../../toast';
import { confirmModal } from '../../confirm';
import { q } from '../ctx';
import type { PanelSection } from '../ctx';
import { pager } from '../../pagination';

const HOT_N = 5;

export const ruleHealthSection: PanelSection = {
  tab: 'health',
  render(host, ctx) {
    const sec = document.createElement('div');
    sec.className = 'sec';
    sec.innerHTML = `<h3>规则体检<button class="act ghost" id="bfb-rh-refresh">刷新</button></h3>
      <div class="stat" id="bfb-rh-since"></div>
      <div id="bfb-rh-hot"></div>
      <div id="bfb-rh-dead"></div>
      <div class="rh-list">
        <input type="search" placeholder="在未命中规则中搜索" aria-label="搜索未命中规则">
        <div class="rh-pages"></div><div class="rh-items"></div>
      </div>`;
    host.appendChild(sec);
    const sinceEl = q(sec, '#bfb-rh-since');
    const hotEl = q(sec, '#bfb-rh-hot');
    const deadEl = q(sec, '#bfb-rh-dead');

    const input = q<HTMLInputElement>(sec, 'input');
    const list = q(sec, '.rh-items');
    const pages = pager(q(sec, '.rh-pages'), 8, () => drawRows());
    let dead: ReturnType<typeof ruleHealth>['dead'] = [];
    const render = () => {
      pruneRuleStats(); // 顺手清掉已删规则的遗留计数（否则存档随「加了又删」无界膨胀）
      const h = ruleHealth();

      sinceEl.textContent = h.days
        ? `已观察 ${h.days} 天，共 ${Object.keys(CONFIG.ruleStats || {}).length} 条规则有过命中`
        : '尚未积累命中数据（拦到第一个视频后开始统计）';

      const top = h.hot.slice(0, HOT_N);
      hotEl.innerHTML = top.length ? '<h4>命中最多的规则</h4>' +
        top.map(x => `<div class="rh-bar"><span title="${escapeHtml(x.key)}">${escapeHtml(x.key)}</span><i><b style="width:${100*x.n/top[0].n}%"></b></i><strong>${x.n.toLocaleString()}</strong></div>`).join('') : '';
      dead = h.dead;
      q(sec, '.rh-list').hidden = !h.ready || !dead.length;
      deadEl.innerHTML = '';
      // 未启用 ≠ 死规则：联网维度的规则在「精确过滤」关着时根本不会被求值，
      // 把它们混进「从未命中」会诱导用户删掉一批其实没问题的规则。
      if (h.disabled.length) {
        const n = document.createElement('div');
        n.className = 'hint';
        n.textContent = `已停用 ${h.disabled.length} 条，可在对应名单中重新启用。`;
        deadEl.appendChild(n);
      }
      if (h.inactive.length) {
        const n = document.createElement('div');
        n.className = 'hint';
        n.textContent = `精确过滤已关闭，${h.inactive.length} 条标签或简介规则不计入统计。`;
        deadEl.appendChild(n);
      }
      if (!h.ready) {
        const n = document.createElement('div');
        n.className = 'hint';
        n.textContent = h.days
          ? `再观察 ${OBSERVE_DAYS - h.days} 天后可查看未命中规则。`
          : `观察满 ${OBSERVE_DAYS} 天后可查看未命中规则。`;
        deadEl.appendChild(n);
        return;
      }
      if (!h.dead.length) {
        const n = document.createElement('div');
        n.className = 'hint';
        n.dataset.state = 'success';
        n.textContent = '观察期间，已启用的规则都曾命中过。';
        deadEl.appendChild(n);
        return;
      }
      const title = document.createElement('h4');
      title.textContent = `未命中规则 · ${dead.length} 条`;
      deadEl.appendChild(title);
      drawRows();
    };
    const drawRows = () => {
      const kw = input.value.trim().toLowerCase();
      const filtered = kw ? dead.filter(r => (r.dim + ' ' + r.line).toLowerCase().includes(kw)) : dead;
      list.replaceChildren();
      if (!filtered.length) list.textContent = '没有匹配的规则';
      pages.slice(filtered).forEach(r => {
        const row = document.createElement('div');
        row.className = 'log-row';
        const tx = document.createElement('span');
        tx.className = 'log-tx';
        tx.innerHTML = `<span class="log-rs">[${escapeHtml(r.dim)}]</span> ${escapeHtml(r.line)}`;
        tx.title = r.line;
        row.appendChild(tx);
        // 停用排在删除前面：更保守的选项放在更顺手的位置。
        const off = document.createElement('button');
        off.className = 'log-pass';
        off.textContent = '停用';
        off.title = '暂时停用这条规则（保留在名单里，随时可在对应名单里重新启用）';
        off.onclick = () => {
          toggleRuleDisabled('block.' + r.field, r.line);
          ctx.invalidateLists();
          toast(`已停用规则：${r.line}（在「${r.dim}」名单里可重新启用）`);
          render();
        };
        row.appendChild(off);
        const del = document.createElement('button');
        del.className = 'log-blk';
        del.textContent = '删除';
        del.title = '从名单中删除这条规则';
        del.onclick = () => {
          confirmModal(`将从「${r.dim}」名单中删除这条规则：\n${r.line}`, {
            title: '删除规则',
            okText: '删除',
            danger: true,
          }).then((ok) => {
            if (!ok) return;
            const arr = CONFIG.block[r.field];
            const at = arr.indexOf(r.line);
            removeFromList(arr, r.line);
            ctx.invalidateLists();
            toast(`已删除规则：${r.line}`, 'info', {
              label: '撤销',
              onClick: () => {
                restoreToList(arr, r.line, at);
                ctx.invalidateLists();
                render();
              },
            });
            render();
          });
        };
        row.appendChild(del);
        list.appendChild(row);
      });
    };
    input.oninput = () => { pages.reset(); drawRows(); };
    q(sec, '#bfb-rh-refresh').onclick = render;
    sec.addEventListener('bfb-show', render);
  },
};
