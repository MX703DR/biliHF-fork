// 通用列表字段组件：折叠头 / 添加行 / 语法速查 / 搜索 / 批量管理 / chip 渲染共一套。
import { isRuleDisabled } from '../../config';
import { removeEntries, removeFromList, restoreToList, toggleRuleDisabled } from '../../rules';
import { toast } from '../toast';
import { confirmModal } from '../confirm';
import { filterBy } from '../listfilter';
import { CHIP_RENDER_MAX, LIST_SEARCH_MIN } from '../../constants';
import { resetNameBudget } from './models';
import { pager } from '../pagination';
import { icon } from '../icons';
import type { FieldEntry, ListFieldOpts } from './types';

// 规则语法速查（写死的静态文案，不含用户数据，可直接 innerHTML）。
const SYNTAX_CHEATSHEET =
  '<b>规则语法速查</b><br>' +
  '· <code>原神</code> —— 普通词，<b>包含</b>即命中，忽略大小写与全角半角<br>' +
  '· <code>/震惊.*竟然/</code> —— 以 <code>/</code> 包裹为<b>正则</b>，可加 <code>/…/i</code> 等标志<br>' +
  '· <code>title:原神</code> / <code>up:营销号</code> / <code>part:资讯</code> —— 只匹配 标题 / UP 名 / 分区（不写前缀 = 三者都匹配）<br>' +
  '· <code>原神 鸣潮</code> —— 仅「组合标签」字段：<b>同时</b>含这一组全部标签才屏蔽<br>' +
  '· 一次可粘贴多条，用<b>换行</b>或<b>逗号</b>分隔；以 <code>/</code> 开头的行整行保留，不会被逗号拆断<br>' +
  '· 可在「规则与订阅」中使用正则测试器。';

// 记住每个字段的折叠状态（renderPanel 重建时保留）。
const collapseState: Record<string, boolean> = {};

function fieldKind(id: string) {
  if (['allow-uids', 'allow-upNames', 'block-up', 'cmt-users'].includes(id)) return 'user';
  if (id === 'block-bvids') return 'video';
  if (id.endsWith('keywords') || id === 'cmt-userkw') return 'text';
  return 'list';
}

export function renderListField(host: HTMLElement, o: ListFieldOpts): void {
  const model = o.model;
  const el = <K extends keyof HTMLElementTagNameMap>(t: K, c?: string): HTMLElementTagNameMap[K] => {
    const e = document.createElement(t);
    if (c) e.className = c;
    return e;
  };
  const sec = el('div', 'sec field' + (o.isAllow ? ' allow' : ''));
  sec.id = 'bfb-' + o.id;
  const kind = fieldKind(o.id);
  sec.dataset.kind = kind;
  const lab = el('button', 'field-head');
  const collapsed = !!collapseState[o.id];
  lab.setAttribute('aria-expanded', String(!collapsed));
  // 三个子元素直接持引用，不走 innerHTML 再 querySelector 反查：查的是自己刚拼的字符串，
  // 绕一圈只是把「拼错类名」从编译期错误变成运行期静默失效。顺带免去 o.label 的转义问题。
  const caret = el('span', 'caret');
  caret.innerHTML = icon('chevron', 16);
  const lt = el('span', 'lt');
  lt.textContent = o.label;
  const cnt = el('span', 'cnt');
  cnt.textContent = String(model.count() || '');
  const glyph = el('span', 'field-icon');
  glyph.innerHTML = icon(kind, 16);
  lab.append(glyph, lt, cnt, caret);
  sec.appendChild(lab);
  const body = el('div', 'field-body');
  body.style.display = collapsed ? 'none' : 'block';
  sec.appendChild(body);
  lab.onclick = () => {
    const now = body.style.display === 'none';
    body.style.display = now ? 'block' : 'none';
    collapseState[o.id] = !now;
    lab.setAttribute('aria-expanded', String(now));
  };
  const addrow = el('div', 'addrow');
  const input = document.createElement('input');
  input.type = 'text';
  input.setAttribute('aria-label', '添加' + o.label);
  input.placeholder = o.placeholder || '输入后点添加';
  if (o.inputTitle) input.title = o.inputTitle;
  const btn = document.createElement('button');
  btn.textContent = '添加';
  // 规则语法是自创 DSL（/正则/、title:/up:/part: 前缀、A+B 组合），此前只在 README 和
  // 正则测试器里有说明——写规则的人不会为了一行前缀去翻文档。摊在输入框旁边，默认折叠。
  const help = document.createElement('button');
  help.type = 'button';
  help.className = 'chip-search-x';
  help.textContent = '语法';
  help.title = '规则语法速查';
  addrow.appendChild(input);
  addrow.appendChild(btn);
  if (!['allow-uids', 'allow-upNames', 'block-up', 'block-bvids', 'cmt-users'].includes(o.id)) addrow.appendChild(help);
  body.appendChild(addrow);
  const cheat = el('div', 'hint');
  cheat.style.display = 'none';
  cheat.innerHTML = SYNTAX_CHEATSHEET;
  help.onclick = () => (cheat.style.display = cheat.style.display === 'none' ? 'block' : 'none');
  body.appendChild(cheat);
  if (o.hint) {
    const h = el('div', 'hint');
    h.style.marginTop = '6px';
    h.textContent = o.hint;
    body.appendChild(h);
  }
  // 搜索行：名单攒到几十上百条后，「这个词我是不是加过」「把那条打错字的删掉」全靠肉眼在
  // chip 堆里找。少量条目时不显示——三五条时一个空搜索框只是噪音。
  const search = el('div', 'chip-search');
  const sInput = document.createElement('input');
  sInput.setAttribute('aria-label', '搜索' + o.label);
  sInput.type = 'text';
  sInput.placeholder = '搜索本列表（支持 /正则/）';
  const sClear = el('button', 'chip-search-x');
  sClear.innerHTML = icon('close', 15);
  sClear.setAttribute('aria-label', '清除搜索');
  sClear.title = '清除搜索';
  search.appendChild(sInput);
  search.appendChild(sClear);
  body.appendChild(search);

  const bar = el('div', 'chip-bar');
  const actions = el('div', 'list-tools');
  actions.append(search, bar);
  const pageEl = el('div');
  const pages = pager(pageEl, CHIP_RENDER_MAX, () => renderChips());
  body.append(actions, pageEl);
  const chips = el('div', 'chips');
  body.appendChild(chips);

  let manage = false;
  let query = '';
  const selected = new Set<string>();
  // 当前可见条目。**所有**批量操作都走它，不走 model.entries()：搜「原神」筛出 3 条后点
  // 「全选 → 删除所选」，删掉的必须是这 3 条而不是整个名单——按搜索结果操作是这个功能的
  // 全部意义，也是它唯一能酿成大祸的地方。
  // 一次渲染里 visible() 会被问好几次，而它每次都要 model.entries() 重新分配 N 个条目对象。
  // 按渲染轮次缓存：renderChips 开头置空。
  let visCache: FieldEntry[] | null = null;
  const visible = (): FieldEntry[] => {
    if (!visCache) visCache = filterBy(model.entries(), query, (e) => (model.texts ? model.texts(e) : [String(e.value)]));
    return visCache;
  };
  const invalidateVis = () => (visCache = null);
  const filtering = () => !!query.trim();
  const renderBar = () => {
    bar.innerHTML = '';
    if (!model.count()) {
      manage = false;
      return;
    }
    const mk = (text: string, fn: () => void, primary?: boolean) => {
      const b = el('button', 'chip-act' + (primary ? ' primary' : ''));
      b.textContent = text;
      b.onclick = fn;
      bar.appendChild(b);
    };
    if (!manage) {
      mk('批量管理', () => {
        manage = true;
        selected.clear();
        renderChips();
      });
      return;
    }
    mk(filtering() ? '全选匹配' : '全选所有页', () => {
      visible().forEach((e) => selected.add(e.key));
      syncSelection();
    });
    mk('反选', () => {
      visible().forEach((e) => (selected.has(e.key) ? selected.delete(e.key) : selected.add(e.key)));
      syncSelection();
    });
    mk(`删除所选(${selected.size})`, async () => {
      if (!selected.size) {
        toast('未勾选任何项');
        return;
      }
      const entries = visible().filter(e => selected.has(e.key));
      if (!await confirmModal(`将删除选中的 ${entries.length} 条${o.label}，包括其他页的选择。此操作不可撤销。`, { title: '删除所选规则', okText: '删除', danger: true })) return;
      // 一次性删完再存盘重扫：逐条会把「全量存盘 + 重建匹配器 + 全页重扫」跑 N 遍。
      const n = removeEntries(entries);
      selected.clear();
      renderChips();
      toast(`已删除 ${n} 条`);
    }, true);
    // 搜索生效时「清空」只清筛出来的这些——按钮旁边就是筛选结果，清掉屏幕外看不见的东西
    // 是背刺。文案里把范围和条件都念出来，不让用户靠猜。
    const vis = visible();
    mk(filtering() ? `删除匹配(${vis.length})` : '清空', () => {
      if (!model.count()) return;
      if (filtering()) {
        if (!vis.length) return;
        confirmModal(`确定删除匹配「${query.trim()}」的 ${vis.length} 条？此操作不可撤销（其余 ${model.count() - vis.length} 条保留）。`, { title: '删除匹配项', okText: '删除', danger: true }).then((ok) => {
          if (!ok) return;
          removeEntries(vis);
          selected.clear();
          renderChips();
          toast(`已删除 ${vis.length} 条`);
        });
        return;
      }
      confirmModal(`确定清空该列表全部 ${model.count()} 条？此操作不可撤销。`, { title: '清空列表', okText: '清空', danger: true }).then((ok) => {
        if (!ok) return;
        model.clear();
        selected.clear();
        renderChips();
      });
    });
    mk('完成', () => {
      manage = false;
      selected.clear();
      renderChips();
    });
  };
  // 勾选态变了但名单没变：只刷已渲染 chip 的样式 + 更新按钮计数，不重建 DOM。
  const syncSelection = () => {
    const nodes = chips.querySelectorAll<HTMLElement>('.chip');
    let i = 0;
    for (const e of pages.slice(visible())) {
      const node = nodes[i++];
      if (node) {
        node.classList.toggle('sel', selected.has(e.key));
        node.setAttribute('aria-pressed', String(selected.has(e.key)));
      }
    }
    renderBar();
  };

  const renderChips = () => {
    invalidateVis(); // 名单可能已被改动，本轮重新算一次
    chips.innerHTML = '';
    const total = model.count();
    const list = visible();
    const shown = pages.slice(list);
    // 搜索时角标显示「匹配/总数」：只显示匹配数会让人以为名单被删空了。
    cnt.textContent = filtering() && total ? `${list.length}/${total}` : String(total || '');
    // 搜索框只在名单长到「找不着」时出现；已经在搜的时候不能因为筛剩几条就把框收走。
    search.style.display = total > LIST_SEARCH_MIN || filtering() ? 'flex' : 'none';
    sClear.hidden = !query;
    if (!total) {
      renderBar();
      return;
    }
    if (!list.length) {
      const e = el('div', 'empty');
      e.textContent = `（${total} 条里没有匹配「${query.trim()}」的项）`;
      chips.appendChild(e);
      renderBar();
      return;
    }
    resetNameBudget();
    shown.forEach((entry) => {
      const chip = el(manage ? 'button' : 'span', 'chip' + (manage && selected.has(entry.key) ? ' sel' : ''));
      const txt = document.createElement('span');
      txt.className = 'rule-value';
      model.decorate(entry, chip, txt, renderChips);
      const off = !!entry.path && isRuleDisabled(entry.path, entry.value);
      const regex = kind !== 'user' && kind !== 'video' && /^(?:(?:title|up|part)\s*:\s*)?\/.*\/[a-z]*$/i.test(entry.value.trim());
      const uid = entry.uid || o.id === 'allow-uids';
      if (regex) chip.classList.add('regex');
      if (off) chip.classList.add('off');
      const label = off ? '已停用' : regex ? '正则' : uid ? 'UID' : kind === 'user' ? '名称' : '';
      if (label) {
        const badge = el('span', 'rule-badge');
        badge.textContent = label;
        chip.appendChild(badge);
      }
      if (regex || off || kind === 'video' || entry.value.length > 16) chip.classList.add('wide');
      chip.appendChild(txt);
      if (manage) {
        chip.setAttribute('aria-pressed', String(selected.has(entry.key)));
        chip.style.cursor = 'pointer';
        chip.title = '点击勾选 / 取消';
        // 勾选只切自己的样式 + 更新按钮计数。
        chip.onclick = () => {
          if (selected.has(entry.key)) selected.delete(entry.key);
          else selected.add(entry.key);
          chip.classList.toggle('sel', selected.has(entry.key));
          chip.setAttribute('aria-pressed', String(selected.has(entry.key)));
          renderBar();
        };
      } else {
        // 停用：留在名单里、灰显、不参与编译。没有这个中间态，用户只能在「忍着」和「删掉」之间二选一。
        if (entry.path) {
          const t = document.createElement('button');
          t.className = 'chip-toggle';
          t.innerHTML = icon(off ? 'play' : 'pause', 15);
          t.title = off ? '重新启用这条规则' : '暂时停用这条规则（保留在名单里，不参与匹配）';
          t.setAttribute('aria-label', (off ? '启用 ' : '停用 ') + entry.value);
          t.onclick = (ev) => {
            ev.stopPropagation();
            toggleRuleDisabled(entry.path!, entry.value);
            renderChips();
          };
          chip.appendChild(t);
        }
        const x = document.createElement('button');
        x.className = 'chip-delete';
        x.innerHTML = icon('close', 15);
        x.setAttribute('aria-label', '删除 ' + entry.value);
        x.title = '删除';
        x.onclick = () => {
          const { arr, value } = entry;
          const at = arr.indexOf(value);
          removeFromList(arr, value);
          renderChips();
          // 误删规则比误拉黑常见得多，而拉黑早就有撤销了。插回原位，不打乱用户攒出来的顺序。
          toast(`已删除：${value}`, 'info', {
            label: '撤销',
            onClick: () => {
              restoreToList(arr, value, at);
              renderChips();
            },
          });
        };
        chip.appendChild(x);
      }
      chips.appendChild(chip);
    });
    renderBar();
  };
  // 改搜索词就清空勾选，保证「勾选集 ⊆ 屏幕上看得见的」这条不变式。否则用户搜 A 勾三条、
  // 再搜 B 勾两条，「删除所选(5)」会连屏幕外那三条一起删——数字对得上，人却对不上。
  const setQuery = (v: string) => {
    if (query === v) return;
    query = v;
    pages.reset();
    selected.clear();
    renderChips();
  };
  sInput.addEventListener('input', () => setQuery(sInput.value));
  sClear.onclick = () => {
    sInput.value = '';
    setQuery('');
    sInput.focus();
  };

  const doAdd = () => {
    const before = model.count();
    if (model.add(input.value)) {
      const raw = input.value.trim();
      input.value = '';
      // 新增的条目多半不匹配当前搜索词，留着筛选等于「加完就不见了」。加 = 换意图，撤掉筛选。
      sInput.value = '';
      query = '';
      selected.clear();
      if (model.count() > before) {
        const added = model.entries().findIndex(e => e.value === raw);
        pages.showIndex(added < 0 ? model.count() - 1 : added);
      }
      renderChips();
      input.focus();
    }
  };
  btn.onclick = doAdd;
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) doAdd();
  });
  renderChips();
  host.appendChild(sec);
}
