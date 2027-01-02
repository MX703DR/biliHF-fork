// 右键菜单：视频卡 / 评论 / 播放页 UP 三种上下文，共用同一个菜单渲染。
import { icon } from '../icons';
import type { Icon } from '../icons';
import { CONFIG } from '../../config';
import { PROCESSED } from '../../constants';
import { cachedCardInfo, extractCardInfo, type CardInfo } from '../../cardinfo';
import { readCmt } from '../../comments';
import { blockVideo } from '../../dom';
import { blacklistUp } from '../../blacklist';
import { sendHomeBlockFeedback } from '../../home-feedback';
import { rememberHomeReviewCard } from '../../home-review';
import { addToList } from '../../rules';
import { toast } from '../toast';
import { refreshPanelIfOpen, openPanel } from '../hooks';
import { findCard, findCommentHost, findVideoPageUp, onForeignControl } from './locate';
import { confirmBlacklist } from './shared';
import { getOverlayRoot } from './overlay';

// 播放页 UP 的右键菜单。与卡片菜单的差别：没有「隐藏这一张」（你正在看它，没有卡可隐），
// 屏蔽/拉黑的效果要等下次推荐才看得到，所以文案里说清楚。
function showVideoPageUpMenu(e: MouseEvent): void {
  const info = findVideoPageUp(e);
  if (!info) return;
  const label = info.up || 'UID ' + info.uid;

  e.preventDefault();
  e.stopPropagation();

  const items: CtxItem[] = [];
  const sel = selectedText();
  if (sel) {
    items.push({
      icon: 'list', label: `屏蔽含「${sel}」关键词`,
      act: () => {
        addToList(CONFIG.block.keywords, sel);
        toast(`已加入关键词：${sel}`);
        refreshPanelIfOpen();
      },
    });
  }
  items.push({
    icon: 'userMinus', label: `屏蔽 UP「${label}」`,
    act: () => {
      addToList(CONFIG.block.uids, info.uid);
      toast(`已屏蔽 UP：${label}（此后不再向你推荐其视频）`);
      refreshPanelIfOpen();
    },
  });
  items.push({
    icon: 'black', label: '拉黑 UP 主（同步到账号）',
    act: () => {
      confirmBlacklist(label).then((ok) => {
        if (ok) blacklistUp(info, refreshPanelIfOpen);
      });
    },
  });
  items.push({
    icon: 'allow', label: '将 UP 主加入白名单',
    act: () => {
      addToList(CONFIG.allow.uids, info.uid);
      toast(`已加入白名单：${label}`);
      refreshPanelIfOpen();
    },
  });
  if (info.bvid) {
    items.push({
      icon: 'video', label: '屏蔽此视频', bvid: info.bvid,
      act: () => {
        addToList(CONFIG.block.bvids, info.bvid);
        toast(`已屏蔽视频：${info.bvid}`);
        refreshPanelIfOpen();
      },
    });
  }
  items.push({ icon: 'base', label: '打开设置面板', act: openPanel });

  renderCtxMenu(e, items);
}

interface CtxItem {
  icon: Icon;
  label: string;
  bvid?: string;
  act: () => void;
}

let ctxMenuEl: HTMLElement | null = null;
export function closeCtxMenu(): void {
  if (ctxMenuEl) {
    ctxMenuEl.remove();
    ctxMenuEl = null;
  }
}

// Chromium 在首页刚追加卡片时读取空选区也会同步重算整页样式。
// 选区变化时只记录是否有范围，具体文字仅在打开菜单时读取。
let hasSelection = false;
export function onMenuSelectionChange(): void {
  hasSelection = window.getSelection()?.type === 'Range';
}

function selectedText(): string {
  if (!hasSelection) return '';
  const t = window.getSelection()?.toString().trim() || '';
  return t.length <= 30 ? t : '';
}

/** 默认 Shift 是原生菜单逃生键；反转后普通右键原生、Shift + 右键才交给插件。 */
export function shouldUseNativeContextMenu(shiftKey: boolean, inverted: boolean): boolean {
  return shiftKey !== inverted;
}

// 首页长列表直接复用判定时提取的信息。Vue 可能已复用元素，先校验当前卡的 BV。
export function menuCardInfo(card: HTMLElement): CardInfo {
  const cached = cachedCardInfo(card);
  if (cached && card.localName === 'bfb-review-card') return cached;
  if (cached?.bvid && cached.up) {
    const href = card.querySelector('a[href*="/video/"]')?.getAttribute('href');
    if (href?.match(/\/video\/(BV[0-9A-Za-z]+)/)?.[1] === cached.bvid) return cached;
  }
  return extractCardInfo(card, false);
}

// 只在真正点击屏蔽 UP 且缺少 UID 时才解析整张卡。不能把复用后的新作者写进名单。
function blockUid(card: HTMLElement, info: CardInfo): string {
  if (info.uid) return info.uid;
  const fresh = extractCardInfo(card, true);
  return fresh.up === info.up && fresh.bvid === info.bvid ? fresh.uid : '';
}

export function onContextMenu(e: MouseEvent): void {
  // 先关掉上一个菜单：下面几条分支都可能直接 return（右键在空白处、拿不到任何信息的卡…），
  // 不先关的话旧菜单会一直挂在屏幕上。
  closeCtxMenu();
  // 原生菜单分支不定位页面元素，也不调用 preventDefault / stopPropagation。
  if (shouldUseNativeContextMenu(e.shiftKey, CONFIG.invertShiftRightClick)) return;
  if (!CONFIG.enabled || !CONFIG.rightClickBlock || onForeignControl(e)) return;

  // 评论区右键（优先于视频卡）：在评论上右键 → 屏蔽该评论用户 / 选中文本加评论关键词
  if (CONFIG.comment.enabled) {
    const cmtHost = findCommentHost(e);
    if (cmtHost) {
      const c = readCmt(cmtHost);
      const citems: CtxItem[] = [];
      const csel = selectedText();
      if (csel) {
        citems.push({
          icon: 'list', label: `屏蔽评论关键词「${csel}」`,
          act: () => {
            addToList(CONFIG.comment.keywords, csel);
            toast(`已加入评论关键词：${csel}`);
            refreshPanelIfOpen();
          },
        });
      }
      if (c.uname) {
        citems.push({
          icon: 'userMinus', label: `屏蔽评论用户「${c.uname}」`,
          act: () => {
            addToList(CONFIG.comment.userNames, c.uname);
            toast(`已屏蔽评论用户：${c.uname}`);
            refreshPanelIfOpen();
          },
        });
      }
      if (citems.length) {
        e.preventDefault();
        e.stopPropagation();
        renderCtxMenu(e, citems);
        return;
      }
    }
  }

  const card = findCard(e);
  if (!card) return showVideoPageUpMenu(e); // 不是卡片 → 试试播放页的 UP 信息区
  const info = menuCardInfo(card);
  if (!info.up && !info.bvid) return;

  e.preventDefault();
  e.stopPropagation();

  const items: CtxItem[] = [];
  const sel = selectedText();
  if (sel) {
    items.push({
      icon: 'list', label: `屏蔽含「${sel}」关键词`,
      act: () => {
        addToList(CONFIG.block.keywords, sel);
        toast(`已加入关键词：${sel}`);
        refreshPanelIfOpen();
      },
    });
  }
  if (info.up) {
    const up = info.up;
    items.push({
      icon: 'userMinus', label: `屏蔽 UP「${up}」`,
      act: () => {
        const uid = blockUid(card, info);
        const added = uid ? addToList(CONFIG.block.uids, uid) : addToList(CONFIG.block.upNames, up);
        if (added) {
          rememberHomeReviewCard(card, info);
          sendHomeBlockFeedback(card, info.bvid);
        }
        toast(`已屏蔽 UP：${up}`);
        refreshPanelIfOpen();
      },
    });
    items.push({
      icon: 'black', label: '拉黑 UP 主（同步到账号）',
      act: () => {
        confirmBlacklist(up).then((ok) => {
          if (!ok) return;
          rememberHomeReviewCard(card, info);
          sendHomeBlockFeedback(card, info.bvid);
          blacklistUp(info, refreshPanelIfOpen, card);
        });
      },
    });
    items.push({
      icon: 'allow', label: '将 UP 主加入白名单',
      act: () => {
        addToList(CONFIG.allow.upNames, up);
        toast(`已加入白名单：${up}`);
        refreshPanelIfOpen();
      },
    });
  }
  if (info.bvid) {
    const bvid = info.bvid;
    items.push({
      icon: 'video', label: '屏蔽此视频', bvid,
      act: () => {
        if (addToList(CONFIG.block.bvids, bvid)) {
          rememberHomeReviewCard(card, info);
          sendHomeBlockFeedback(card, bvid);
        }
        toast(`已屏蔽视频：${bvid}`);
        refreshPanelIfOpen();
      },
    });
  }
  items.push({
    icon: 'hide', label: '临时隐藏这张卡片',
    act: () => {
      card.setAttribute(PROCESSED, '1');
      blockVideo(card, '手动', info);
    },
  });
  items.push({ icon: 'base', label: '打开设置面板', act: openPanel });

  renderCtxMenu(e, items);
}

// 在鼠标处弹出自定义菜单（视频卡 / 评论 共用）。
function renderCtxMenu(e: MouseEvent, items: CtxItem[]) {
  const menu = document.createElement('div');
  menu.id = 'bfb-ctxmenu';
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', '屏蔽操作');
  // 保留各场景的操作顺序，屏蔽 UP 与拉黑相邻，仅在设置前分隔。
  const rows = items.map((it, index) => {
    if (index && it.icon === 'base') {
      const line = document.createElement('div');
      line.className = 'ctx-divider';
      menu.appendChild(line);
    }
    const row = document.createElement('button');
    row.type = 'button';
    row.setAttribute('role', 'menuitem');
    row.className = 'bfb-ctx-item';
    row.dataset.icon = it.icon;
    row.innerHTML = icon(it.icon, 15);
    const label = document.createElement('span');
    label.textContent = it.bvid ? it.label + ' ' : it.label;
    if (it.bvid) {
      const id = document.createElement('code');
      id.textContent = it.bvid;
      label.appendChild(id);
    }
    row.appendChild(label);
    row.onclick = () => { closeCtxMenu(); it.act(); };
    menu.appendChild(row);
    return row;
  });
  menu.onkeydown = e => e.stopPropagation();
  menu.style.setProperty('--x', e.clientX + 'px');
  menu.style.setProperty('--y', e.clientY + 'px');
  getOverlayRoot().appendChild(menu);
  ctxMenuEl = menu;
  // 鼠标打开时不抢焦点或强制同步布局。键盘唤起时仍聚焦第一项。
  if (e.button !== 2 || ('pointerType' in e && !e.pointerType)) rows[0]?.focus({ preventScroll: true });
}

export function onMenuKeyDown(e: KeyboardEvent): void {
  const menu = ctxMenuEl;
  if (!menu) return;
  if (e.key === 'Escape' || e.key === 'Tab') {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
    closeCtxMenu();
    return;
  }
  const direction = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
  if (!direction) return;
  e.preventDefault();
  e.stopPropagation();
  const rows = Array.from(menu.querySelectorAll('button'));
  const index = rows.indexOf(getOverlayRoot().activeElement as HTMLButtonElement);
  const next = index < 0 ? (direction === 1 ? 0 : rows.length - 1) : (index + direction + rows.length) % rows.length;
  rows[next]?.focus();
}
