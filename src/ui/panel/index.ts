// 导航和搜索目标由 navigation.ts 定义，各分区首次进入时渲染并保留输入状态。
import { APP_NAME, VERSION } from '../../constants';
import { pageType } from '../../page';
import { setStatsRefresh, runStatsRefresh, hasStatsRefresh, q } from './ctx';
import type { PanelCtx, PanelGroups, PanelSection } from './ctx';
import '../panel.styles';

import { baseSection } from './sections/base';
import { blackListsSection, apiListsSection, allowListsSection } from './sections/lists';
import { advancedSection } from './sections/advanced';
import { commentSection } from './sections/comment';
import { presetsSection } from './sections/presets';
import { regexTesterSection } from './sections/regex-tester';
import { ioSection } from './sections/io';
import { backupsSection } from './sections/backups';
import { webdavSection } from './sections/webdav';
import { nameListSection } from './sections/name-list';
import { subscriptionsSection } from './sections/subscriptions';
import { batchBlockSection } from './sections/batch-block';
import { resetSection } from './sections/reset';
import { healthSection } from './sections/health';
import { ruleHealthSection } from './sections/rule-health';
import { logSection } from './sections/log';

import { icon } from '../icons';
import { bindUpdate } from './update';
import { FILTER_PAGES, TOOL_PAGES, PAGES, findSettings } from './navigation';
import type { PageId } from './navigation';

const SECTIONS: PanelSection[] = [
  baseSection, blackListsSection, advancedSection, apiListsSection, commentSection, allowListsSection,
  presetsSection, subscriptionsSection, regexTesterSection, nameListSection, batchBlockSection,
  ioSection, backupsSection, webdavSection, logSection, healthSection, ruleHealthSection, resetSection,
];

let activeTab: PageId = 'base';
let lastFocus: HTMLElement | null = null;
let panel: HTMLElement | undefined;
let navigate: (id: PageId, target?: string) => void;
let reload: () => void;

function buildPanel(): HTMLElement {
  const p = document.createElement('div');
  p.id = 'bfb-panel';
  p.tabIndex = -1;
  p.setAttribute('role', 'dialog');
  p.setAttribute('aria-label', APP_NAME + ' 设置');
  p.innerHTML = `
    <div class="bfb-header">
      <div class="bfb-heading">
        <span class="brand-icon">${icon('shield', 21)}</span>
        <div class="brand">${APP_NAME}<small><span class="version"></span><span class="page-context"></span></small></div>
        <button class="icon-btn search-toggle" title="搜索设置 (Ctrl+F)" aria-label="搜索设置" aria-controls="bfb-search">${icon('search',18)}</button>
        <button id="bfb-check-update">${icon('refresh',14)}检查更新</button>
      </div>
      <div class="bfb-finder" id="bfb-search" hidden>
        <label>${icon('search',16)}<input type="search" placeholder="搜索设置，如右键、WebDAV" aria-label="搜索设置" autocomplete="off"></label>
        <button class="cancel-search">取消</button>
      </div>
      <button class="icon-btn x" aria-label="关闭设置面板" title="关闭 (Esc)">${icon('close',20)}</button>
    </div>
    <div id="bfb-update-result" role="status" hidden></div>
    <nav class="tabs" aria-label="设置分类"></nav>
    <nav class="tool-tabs" id="bfb-tools" aria-label="工具分类" hidden></nav>
    <div class="bfb-content" tabindex="-1">
      <p class="page-tip" role="status"></p>
      <div class="bfb-results" hidden></div>
    </div>`;
  q(p, '.version').textContent = 'v' + VERSION;
  bindUpdate(q(p, '#bfb-check-update'), q(p, '#bfb-update-result'));
  q(p, '.x').onclick = closePanel;
  const tabs = q(p, '.tabs');
  const tools = q(p, '.tool-tabs');
  const heading = q(p, '.bfb-heading');
  const finder = q(p, '.bfb-finder');
  const toggle = q(p, '.search-toggle');
  const input = q<HTMLInputElement>(finder, 'input');
  const cancel = q(finder, 'button');
  const content = q(p, '.bfb-content');
  const results = q(p, '.bfb-results');
  const tip = q(content, '.page-tip');
  const context = q(heading, '.page-context');
  const groups: PanelGroups = {};
  const scroll = new Map<string, number>();
  const ctx: PanelCtx = {
    panel: p, groups, rerender: () => reload(),
    invalidateLists: () => {
      for (const id of ['black','allow','api','comment']) {
        if (activeTab !== id) groups[id].replaceChildren();
      }
    },
    refreshStats: runStatsRefresh, setStatsRefresh,
  };
  let lastTool: PageId = TOOL_PAGES[0].id;
  function addTab(row: HTMLElement, label: string, title: string, onClick: () => void) {
    const button = document.createElement('button');
    button.className = 'tab';
    button.textContent = label;
    button.title = title;
    button.setAttribute('aria-label', title);
    button.onclick = onClick;
    row.appendChild(button);
    return button;
  }
  for (const page of PAGES) {
    const row = FILTER_PAGES.some(t => t.id === page.id) ? tabs : tools;
    const button = addTab(row, page.label, page.name, () => navigate(page.id));
    button.dataset.page = page.id;
    const group = document.createElement('div');
    group.className = 'bfb-group';
    group.setAttribute('aria-label', page.name);
    group.setAttribute('role', 'region');
    group.dataset.page = page.id;
    groups[page.id] = group;
    content.appendChild(group);
  }
  const toolsTab = addTab(tabs, '工具', '工具', () => navigate(lastTool));
  toolsTab.setAttribute('aria-controls', tools.id);
  const pageTabs = p.querySelectorAll<HTMLButtonElement>('.tab[data-page]');
  for (const row of [tabs, tools]) {
    const buttons = Array.from(row.querySelectorAll('button'));
    row.onkeydown = e => {
      const i = buttons.indexOf(e.target as HTMLButtonElement);
      if (i < 0 || !['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? buttons.length - 1
        : (i + (e.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
      buttons[next].focus({ preventScroll: true });
      buttons[next].click();
    };
  }
  function rememberScroll() {
    if (results.hidden && groups[activeTab].classList.contains('active')) scroll.set(activeTab, content.scrollTop);
  }
  navigate = (id, target) => {
    rememberScroll();
    activeTab = id;
    const page = PAGES.find(item => item.id === id)!;
    const group = groups[id];
    // 第一次访问时才建表单，避免打开常规设置就渲染长名单、读取凭据和统计。
    if (!group.childElementCount) {
      for (const section of SECTIONS) if (section.tab === id) section.render(group, ctx);
    }
    const inTools = TOOL_PAGES.some(item => item.id === id);
    if (inTools) lastTool = id;
    tabs.hidden = false;
    tools.hidden = !inTools;
    toolsTab.classList.toggle('active', inTools);
    toolsTab.setAttribute('aria-expanded', String(inTools));
    for (const tab of pageTabs) {
      const current = tab.dataset.page === id;
      tab.classList.toggle('active', current);
      if (current) tab.setAttribute('aria-current', 'page'); else tab.removeAttribute('aria-current');
    }
    context.textContent = pageType();
    tip.textContent = 'tip' in page ? page.tip : '';
    input.value = '';
    heading.hidden = false;
    finder.hidden = results.hidden = true;
    results.replaceChildren();
    for (const g of Object.values(groups)) g.classList.toggle('active', g === group);
    if (id === 'log') runStatsRefresh();
    if (id === 'health') for (const child of group.children) child.dispatchEvent(new Event('bfb-show'));
    content.scrollTop = scroll.get(id) || 0;
    if (target) {
      const el = group.querySelector<HTMLElement>('#' + target);
      if (!el) return;
      const card = el.closest<HTMLElement>('.sec') || el;
      const head = card.querySelector<HTMLButtonElement>('.field-head[aria-expanded="false"]');
      head?.click();
      for (let node = el.parentElement; node && node !== group; node = node.parentElement) {
        if (node instanceof HTMLDetailsElement) node.open = true;
      }
      const focusable = el.matches('input,select,textarea') ? el : el.querySelector<HTMLElement>('input,textarea');
      (focusable?.matches(':enabled') ? focusable : content).focus({ preventScroll: true });
      const anchor = el.closest<HTMLElement>('.switch') || el;
      const rect = anchor.getBoundingClientRect();
      content.scrollTop += rect.top - content.getBoundingClientRect().top - Math.max(14, (content.clientHeight - rect.height) / 2);
      anchor.classList.add('found');
      setTimeout(() => anchor.classList.remove('found'), 1500);
    }
  };

  function openSearch() {
    heading.hidden = true;
    finder.hidden = false;
    input.focus({ preventScroll: true });
    input.select();
  }
  function search() {
    if (!input.value.trim()) {
      if (!groups[activeTab].classList.contains('active')) { navigate(activeTab); openSearch(); }
      return;
    }
    rememberScroll();
    const matches = findSettings(input.value);
    tabs.hidden = tools.hidden = true;
    groups[activeTab].classList.remove('active');
    results.hidden = !matches.length;
    tip.textContent = matches.length ? `找到 ${matches.length} 项设置` : '没有找到设置。试试“右键”、“备份”或“关键词”。';
    results.replaceChildren();
    for (const hit of matches) {
      const button = document.createElement('button');
      button.innerHTML = `${icon(hit.page)}<span></span><small></small>${icon('chevron', 15)}`;
      q(button, 'span').textContent = hit.title;
      q(button, 'small').textContent = PAGES.find(t => t.id === hit.page)!.name;
      button.onclick = () => navigate(hit.page, hit.target);
      results.appendChild(button);
    }
    content.scrollTop = 0;
  }
  toggle.onclick = openSearch;
  cancel.onclick = () => { navigate(activeTab); toggle.focus({ preventScroll: true }); };
  input.oninput = search;
  input.onkeydown = e => {
    if (e.isComposing) return;
    const first = results.querySelector('button');
    if (e.key === 'Enter') { e.preventDefault(); first?.click(); }
    if (e.key === 'ArrowDown') { e.preventDefault(); first?.focus(); }
  };
  reload = () => {
    rememberScroll();
    setStatsRefresh(null);
    for (const [id, group] of Object.entries(groups)) {
      group.classList.remove('active');
      // 批处理中的停止按钮和未保存的云端输入不能被其他页面的操作冲掉。
      if (id === 'batch' || (id === 'cloud' && group.querySelector('[data-pending],[aria-busy="true"]'))) continue;
      group.replaceChildren();
    }
    if (input.value.trim()) search(); else navigate(activeTab);
  };
  for (const ev of ['keydown','keypress','keyup','input']) p.addEventListener(ev, e => e.stopPropagation());
  document.addEventListener('keydown', e => {
    if (!p.classList.contains('open') || document.querySelector('.bfb-modal-back') || e.isComposing) return;
    if (e.key === 'Escape' && !document.getElementById('bfb-ctxmenu')) {
      e.stopPropagation();
      if (!finder.hidden) { e.preventDefault(); cancel.click(); } else closePanel();
    } else if (p.contains(document.activeElement) && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      openSearch();
    }
  }, true);
  document.body.appendChild(p);
  return p;
}

export function openPanel(page?: PageId): void {
  const p = panel ||= buildPanel();
  if (!p.classList.contains('open')) {
    lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (page && typeof page === 'string') activeTab = page;
    reload();
    p.classList.add('open');
    p.focus({ preventScroll: true });
  } else if (page && typeof page === 'string') navigate(page);
}
function closePanel() {
  const search = panel?.querySelector<HTMLInputElement>('.bfb-finder input');
  if (search) search.value = '';
  // 用户刚输入但未保存的密钥不留在已关闭的页面中。
  for (const password of panel?.querySelectorAll<HTMLInputElement>('input[type=password]') || []) {
    if (password.value) { password.value = ''; password.dispatchEvent(new Event('input')); }
  }
  panel?.classList.remove('open');
  lastFocus?.focus({ preventScroll: true });
  lastFocus = null;
}
export function refreshPanelIfOpen(): void {
  if (panel?.classList.contains('open')) reload();
}
export function refreshStatsIfOpen(): void {
  if (activeTab === 'log' && hasStatsRefresh() && panel?.classList.contains('open')) runStatsRefresh();
}
