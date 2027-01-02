import { cacheCardInfo, type CardInfo } from './cardinfo';
import { CONFIG } from './config';
import { ATTR_API, ATTR_BLOCKED, PROCESSED } from './constants';
import { ruleVersion } from './match/engine';
import { dataVerdict, immediateVerdict } from './video-filter';
import { cellOf, isBilibiliHome, isUnsafeHideTarget, VIDEO_CARD_SELECTOR } from './page';
import { capMapSet } from './util';

export interface ReviewBatch {
  order: string[];
  hits: { info: CardInfo; cover?: string }[];
}

interface ReviewEntry {
  info: CardInfo;
  grid: HTMLElement;
  order: readonly string[];
  index: number;
  cover?: string;
  native?: HTMLElement;
  cell?: HTMLElement;
  verdict?: { version: number; reason: string | null };
  attempts: number;
  restored?: HTMLElement;
  replaced?: HTMLElement;
}

const entries = new Map<string, ReviewEntry>();
// 保留最近的原卡快照。长时间向下滚动时，较早的卡仍可用轻量数据恢复。
const templates = new Map<string, HTMLElement>();
const restoredCards = new WeakSet<HTMLElement>();
export const isRestoredHomeReviewCard = (card: HTMLElement): boolean => restoredCards.has(card);
const cardId = (el: Element) => el.querySelector('a[href*="/video/BV"]')?.getAttribute('href')
  ?.match(/\/video\/(BV[0-9A-Za-z]+)(?=[/?#]|$)/)?.[1];
const validId = (id: string) => /^BV[0-9A-Za-z]+$/.test(id);
let dirty = false;
let scheduled = false;
let reviewing = false;
let checkedVersion = -1;
let watch: MutationObserver | undefined;
let activeMark: Mark | undefined;

function removeSnapshot(entry: ReviewEntry): void {
  entry.restored?.remove();
  entry.replaced?.removeAttribute('data-bfb-replaced');
  entry.restored = entry.replaced = undefined;
}

export function pruneHomeReview(): void {
  for (const [bvid, entry] of entries) {
    if (entry.grid.isConnected) continue;
    removeSnapshot(entry);
    templates.delete(bvid);
    entries.delete(bvid);
  }
}

// 同一批共用一份顺序。只有真正命中的卡才保存元数据，既不保留 Vue 树，也不修改推荐数组。
export function rememberHomeReviewBatch(grid: HTMLElement, { order, hits }: ReviewBatch): void {
  for (const { info, cover } of hits) {
    if (!validId(info.bvid)) continue;
    const old = entries.get(info.bvid);
    if (old && old.grid !== grid) {
      removeSnapshot(old);
      templates.delete(info.bvid);
    }
    const entry = old?.grid === grid ? old : { grid, info, order, index: -1, attempts: 0 };
    entry.order = order;
    entry.info = info;
    entry.cover = cover;
    entries.set(info.bvid, entry);
  }
  dirty = true;
  if (activeMark) scheduleHomeReview(activeMark);
}

// 手动屏蔽必须在发送原生反馈之前留存，此时 Vue 尚未复用原格。
// DOM 兜底只记录相邻稿件，完整顺序由渲染层提供。
export function rememberHomeReviewCard(card: Element, info: CardInfo): void {
  if (!validId(info.bvid) || !isBilibiliHome() || !(card instanceof HTMLElement) || !card.isConnected ||
      restoredCards.has(card) || cardId(card) !== info.bvid) return;
  const cell = cellOf(card);
  const grid = cell.parentElement;
  if (!grid || isUnsafeHideTarget(cell)) return;
  const old = entries.get(info.bvid);
  if (old && old.grid !== grid) {
    removeSnapshot(old);
    templates.delete(info.bvid);
  }
  const entry: ReviewEntry = old?.grid === grid ? old : { info, grid, order: [], index: -1, attempts: 0 };
  if (templates.has(info.bvid) && (!CONFIG.reviewMode || entry.native === card)) return;
  if (CONFIG.reviewMode) entry.native = card;
  entry.info = { ...info };
  if (!templates.has(info.bvid)) capMapSet(templates, info.bvid, card.cloneNode(true) as HTMLElement, 100);
  if (!entry.order.length) {
    entry.index = Array.prototype.indexOf.call(grid.children, cell);
    const order: string[] = [];
    for (let i = Math.max(0, entry.index - 5); i <= entry.index + 5; i++) {
      const id = grid.children[i] && cardId(grid.children[i]);
      if (id) order.push(id);
    }
    entry.order = order;
  }
  entries.set(info.bvid, entry);
  dirty = true;
}

// 先找同一批中最近的仍在场的后继，再找前驱。按 BV 定位，避免 Vue 复用元素或
// 其他脚本删除相邻多格时，按旧下标将卡片插到错误的位置。
export function reviewNeighbor<T>(order: readonly string[], id: string, cells: Map<string, T>): { cell: T; after: boolean } | null {
  const at = order.indexOf(id);
  if (at < 0) return null;
  for (let i = at + 1; i < order.length; i++) if (cells.has(order[i])) return { cell: cells.get(order[i])!, after: false };
  for (let i = at - 1; i >= 0; i--) if (cells.has(order[i])) return { cell: cells.get(order[i])!, after: true };
  return null;
}

// 数据层命中、原站未成功挂载且从未产生过 DOM 时，按本次渲染数据还原最小视频卡。
// 不复制相邻视频的交互和链接，不解析外部 HTML，不请求视频详情。
function dataCard({ info, cover, grid }: ReviewEntry): HTMLElement {
  const card = document.createElement('div');
  card.className = 'bili-video-card bfb-data-card';
  const link = document.createElement('a');
  link.href = '/video/' + info.bvid + '/';
  link.target = '_blank';
  link.rel = 'noopener';
  const picture = document.createElement('div');
  picture.className = 'bfb-cover';
  if (typeof cover === 'string' && /^(?:https?:)?\/\/i\d+\.hdslb\.com\/bfs\//i.test(cover)) {
    const image = document.createElement('img');
    image.loading = 'lazy';
    image.alt = '';
    // 沿用当前首页的缩略图规格，尽量复用浏览器缓存，避免拉取原尺寸封面。
    const sample = grid.querySelector<HTMLImageElement>('.bili-video-card picture img')?.currentSrc;
    const suffix = sample?.match(/@\d+w_\d+h_1c_!web-home-[\w-]+\.(?:avif|webp)$/)?.[0];
    const url = cover.replace(/^(?:http:)?\/\//, 'https://');
    image.src = suffix && /\.(?:jpg|png|webp)$/i.test(url) ? url + suffix : url;
    picture.append(image);
  }
  if (info.duration && info.duration > 0) {
    const duration = document.createElement('span');
    const seconds = Math.floor(info.duration);
    const clock = [Math.floor(seconds / 60) % 60, seconds % 60];
    if (seconds >= 3600) clock.unshift(Math.floor(seconds / 3600));
    duration.textContent = clock.map(unit => String(unit).padStart(2, '0')).join(':');
    picture.append(duration);
  }
  const title = document.createElement('strong');
  title.textContent = info.title || info.bvid;
  link.append(picture, title);
  const owner = document.createElement('a');
  owner.textContent = info.up || info.uid;
  if (/^\d+$/.test(info.uid)) {
    owner.href = 'https://space.bilibili.com/' + info.uid;
    owner.target = '_blank';
    owner.rel = 'noopener';
  }
  card.append(link, owner);
  return card;
}

type Mark = (card: HTMLElement, reason: string, info: CardInfo) => void;
function restore(entry: ReviewEntry, reason: string, mark: Mark): HTMLElement {
  // 独立网格格子避免再次命中按 .feed-card 删除节点的清理器。里面优先使用本站原卡。
  const slot = document.createElement('div');
  slot.className = 'bfb-review-slot';
  const template = templates.get(entry.info.bvid);
  const card = template ? template.cloneNode(true) as HTMLElement : dataCard(entry);
  card.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
  card.removeAttribute('id');
  card.removeAttribute(ATTR_API);
  card.removeAttribute('hidden');
  card.removeAttribute('aria-hidden');
  for (const prop of ['display', 'visibility', 'opacity', 'pointer-events']) card.style.removeProperty(prop);
  card.querySelectorAll('.bfb-tag').forEach(el => el.remove());
  card.setAttribute(PROCESSED, '1');
  card.setAttribute(ATTR_BLOCKED, '1');
  restoredCards.add(card);
  cacheCardInfo(card, entry.info);
  mark(card, reason, entry.info);
  slot.append(card);
  entry.attempts++;
  entry.restored = slot;
  return slot;
}

function visible(card: HTMLElement, grid: HTMLElement): boolean {
  for (let el: HTMLElement | null = card; el && el !== grid; el = el.parentElement) {
    const css = getComputedStyle(el);
    if (css.display === 'none' || css.visibility === 'hidden' || css.opacity === '0') return false;
  }
  return true;
}

function reconcile(grid: HTMLElement, group: ReviewEntry[], mark: Mark): void {
  for (const entry of group) entry.replaced?.removeAttribute('data-bfb-replaced');
  const cards = new Map<string, HTMLElement>();
  const cells = new Map<string, HTMLElement>();
  for (const card of grid.querySelectorAll<HTMLElement>(VIDEO_CARD_SELECTOR)) {
    if (restoredCards.has(card) || card.closest('.recommended-swipe')) continue;
    const id = cardId(card);
    if (!id) continue;
    cards.set(id, card);
    const cell = cellOf(card);
    if (cell instanceof HTMLElement && cell.parentElement === grid) cells.set(id, cell);
  }
  // 先读取可见性，再一次性插入。仅处理本脚本命中项，不恢复其它脚本单独过滤的内容。
  const missing: { entry: ReviewEntry; reason: string }[] = [];
  for (const entry of group) {
    const id = entry.info.bvid;
    const card = entry.native = cards.get(id);
    // 只删内卡时外壳仍在。保留它作为锚点，不能再让空格占据一列，也不能遮住已复用的新视频。
    if (!card && entry.cell?.parentElement === grid && entry.cell.matches('.feed-card,.bili-feed-card') &&
        !entry.cell.querySelector(VIDEO_CARD_SELECTOR) && !entry.cell.textContent?.trim()) cells.set(id, entry.cell);
    entry.cell = cells.get(id);
    if (entry.replaced && entry.replaced !== cells.get(id)) removeSnapshot(entry);
    if (entry.verdict?.version !== ruleVersion) {
      const verdict = dataVerdict(id, entry.info.title, entry.info.uid) || immediateVerdict(entry.info);
      entry.verdict = { version: ruleVersion, reason: verdict?.reason ?? null };
    }
    const reason = entry.verdict.reason;
    if (!reason || (card && visible(card, grid))) {
      removeSnapshot(entry);
      entry.attempts = 0;
      if (reason && card) mark(card, reason, entry.info);
    } else if (entry.restored?.firstElementChild?.isConnected) {
      entry.replaced?.setAttribute('data-bfb-replaced', '');
      mark(entry.restored.firstElementChild as HTMLElement, reason, entry.info);
      cells.set(id, entry.restored);
    } else {
      removeSnapshot(entry);
      if (entry.attempts < 2) missing.push({ entry, reason });
    }
  }
  for (const { entry, reason } of missing) {
    const { info, order, index } = entry;
    const original = cells.get(info.bvid);
    const near = reviewNeighbor(order, info.bvid, cells);
    const anchor = original || (near ? (near.after ? near.cell.nextElementSibling : near.cell) :
      grid.children[index] || grid.querySelector(':scope > .load-more-anchor'));
    if (original instanceof HTMLElement) {
      entry.replaced = original;
      original.setAttribute('data-bfb-replaced', '');
    }
    const restored = restore(entry, reason, mark);
    grid.insertBefore(restored, anchor);
    cells.set(info.bvid, restored);
  }
  // 只看网格增删及命中卡的外层显隐。站点的角标、预览、播放器不触发整页重扫。
  watch?.observe(grid, { childList: true });
  for (const entry of group) {
    if (!entry.verdict?.reason) continue;
    if (entry.restored) watch?.observe(entry.restored, { childList: true });
    if (entry.cell && !entry.native) watch?.observe(entry.cell, { childList: true, subtree: true });
    for (let el = entry.native; el && el !== grid; el = el.parentElement ?? undefined) {
      watch?.observe(el, { childList: el !== entry.native, attributes: true, attributeFilter: ['hidden', 'style', 'class'] });
    }
  }
}

export function scheduleHomeReview(mark: Mark): void {
  if (!CONFIG.enabled || !CONFIG.reviewMode || !isBilibiliHome()) {
    activeMark = undefined;
    watch?.disconnect();
    if (!reviewing) return;
    reviewing = false;
    for (const entry of entries.values()) {
      removeSnapshot(entry);
      entry.native = entry.cell = undefined;
      entry.attempts = 0;
    }
    return;
  }
  activeMark = mark;
  if (scheduled || !entries.size || (reviewing && checkedVersion === ruleVersion && !dirty)) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    if (!CONFIG.enabled || !CONFIG.reviewMode || !isBilibiliHome()) return;
    pruneHomeReview();
    reviewing = true;
    checkedVersion = ruleVersion;
    dirty = false;
    watch ??= new MutationObserver(() => {
      dirty = true;
      if (activeMark) scheduleHomeReview(activeMark);
    });
    watch.disconnect();
    const groups = new Map<HTMLElement, ReviewEntry[]>();
    for (const entry of entries.values()) {
      if (!groups.has(entry.grid)) groups.set(entry.grid, []);
      groups.get(entry.grid)!.push(entry);
    }
    for (const [grid, group] of groups) reconcile(grid, group, mark);
  });
}

export function homeReviewSummary(): string {
  if (!CONFIG.enabled || !CONFIG.reviewMode || !isBilibiliHome()) return '';
  let native = 0, restored = 0, missing = 0;
  for (const entry of entries.values()) {
    if (!entry.grid.isConnected || !entry.verdict?.reason) continue;
    if (entry.restored?.isConnected && visible(entry.restored, entry.grid)) restored++;
    else if (entry.native?.isConnected && visible(entry.native, entry.grid)) native++;
    else missing++;
  }
  return `首页审查 · 原卡 ${native} · 原位补回 ${restored} · 未显示 ${missing}`;
}
