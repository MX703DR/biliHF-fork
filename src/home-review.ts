import { cacheCardInfo, type CardInfo } from './cardinfo';
import { CONFIG } from './config';
import { ATTR_BLOCKED } from './constants';
import { ruleVersion } from './match/engine';
import { dataVerdict, immediateVerdict } from './video-filter';
import { cellOf, isBilibiliHome, isUnsafeHideTarget, VIDEO_CARD_SELECTOR } from './page';
import { isolatedReviewStyle } from './ui/review.styles';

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
// 缓存命中信息和缩略图地址，不持有被其它插件修改过的整棵 DOM。
const captured = new WeakMap<HTMLElement, string>();
const marked = new WeakMap<HTMLElement, { id: string; version: number }>();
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
    entries.delete(bvid);
  }
}

// 同一批共用一份顺序。只有真正命中的卡才保存元数据，既不保留 Vue 树，也不修改推荐数组。
export function rememberHomeReviewBatch(grid: HTMLElement, { order, hits }: ReviewBatch): void {
  for (const { info, cover } of hits) {
    if (!validId(info.bvid)) continue;
    const old = entries.get(info.bvid);
    if (old && old.grid !== grid) removeSnapshot(old);
    const entry = old?.grid === grid ? old : { grid, info, order, index: -1, attempts: 0 };
    entry.order = order;
    entry.info = info;
    if (cover) entry.cover = cover;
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
  if (old && old.grid !== grid) removeSnapshot(old);
  const entry: ReviewEntry = old?.grid === grid ? old : { info, grid, order: [], index: -1, attempts: 0 };
  if (old === entry && captured.get(card) === info.bvid && (!CONFIG.reviewMode || entry.native === card)) return;
  captured.set(card, info.bvid);
  if (CONFIG.reviewMode) entry.native = card;
  entry.info = { ...info };
  const img = card.querySelector<HTMLImageElement>('.bili-video-card__cover img') ?? card.querySelector<HTMLImageElement>('picture img,img');
  const url = img?.currentSrc || img?.src;
  if (url && /^(?:https?:)?\/\/i\d+\.hdslb\.com\/bfs\//i.test(url)) entry.cover = url;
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

// 只用本次推荐流中已有的元数据。不要复制原卡的类名、内联隐藏样式或其它插件挂载的节点。
function dataCard({ info, cover, grid }: ReviewEntry): HTMLElement {
  const card = document.createElement('article');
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
  const slot = document.createElement('bfb-review-card');
  slot.className = 'bfb-review-slot';
  slot.setAttribute(ATTR_BLOCKED, '1');
  restoredCards.add(slot);
  cacheCardInfo(slot, entry.info);
  const root = slot.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = isolatedReviewStyle;
  const card = dataCard(entry);
  mark(card, reason, entry.info);
  root.append(style, card);
  entry.attempts++;
  entry.restored = slot;
  return slot;
}

// 元素在视口外不等于被隐藏。只检查盒子和样式，不用滚动、曝光或额外接口来判定。
function visible(el: HTMLElement | null): el is HTMLElement {
  if (!el?.isConnected) return false;
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;
  if (typeof el.checkVisibility === 'function') {
    return el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
  }
  for (let current: HTMLElement | null = el; current; current = current.parentElement) {
    const css = getComputedStyle(current);
    if (css.display === 'none' || css.visibility === 'hidden' || css.opacity === '0' || css.contentVisibility === 'hidden') return false;
  }
  return true;
}

const videoLink = 'a[href*="/video/BV"]';
const coverBox = '.bili-video-card__cover, .bfb-cover';
const titleText = '.bili-video-card__info--tit > a, .video-card-title, h3[title] > a, strong';
const reasonLabel = ':scope > .bfb-tag .rs';
const passButton = ':scope > .bfb-tag button';

// 与运行诊断共用同一判据。外壳占着一格，内部链接、标题或命中标记被清掉时仍然算失败。
export function reviewCardVisible(card: HTMLElement | undefined): boolean {
  if (!card || !visible(card)) return false;
  const link = card.querySelector<HTMLElement>(videoLink);
  const title = card.querySelector<HTMLElement>(titleText);
  const cover = card.querySelector<HTMLElement>(coverBox);
  const reason = card.querySelector<HTMLElement>(reasonLabel);
  const pass = card.querySelector<HTMLElement>(passButton);
  return visible(link) && getComputedStyle(link).pointerEvents !== 'none' && (!cover || visible(cover)) &&
    !!title?.textContent?.trim() && visible(title) &&
    !!reason?.textContent && visible(reason) && visible(pass) && getComputedStyle(pass).pointerEvents !== 'none';
}

function restoredCard(entry: ReviewEntry): HTMLElement | undefined {
  return entry.restored?.shadowRoot?.querySelector('article') ?? undefined;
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
  // 先挂标注，再合批读布局，最后统一写入。其它工具单独隐藏的内容不会进入 group。
  for (const entry of group) {
    const id = entry.info.bvid;
    const card = entry.native = cards.get(id);
    // 只删内卡时外壳仍在。不能让它占着空格，也不能遮住 Vue 已复用的新视频。
    if (!card && entry.cell?.parentElement === grid && entry.cell.matches('.feed-card,.bili-feed-card') &&
        !entry.cell.querySelector(VIDEO_CARD_SELECTOR) && !entry.cell.textContent?.trim()) cells.set(id, entry.cell);
    entry.cell = cells.get(id);
    if (entry.verdict?.version !== ruleVersion) {
      const verdict = dataVerdict(id, entry.info.title, entry.info.uid) || immediateVerdict(entry.info);
      entry.verdict = { version: ruleVersion, reason: verdict?.reason ?? null };
    }
    const reason = entry.verdict.reason;
    // 其它脚本反复剥离标注时，不与它抢写原卡。每个版本只在同一原卡上尝试补标一次。
    const previous = card && marked.get(card);
    if (reason && card && (previous?.id !== id || previous.version !== ruleVersion)) {
      mark(card, reason, entry.info);
      marked.set(card, { id, version: ruleVersion });
    }
    const fallback = restoredCard(entry);
    if (reason && fallback) mark(fallback, reason, entry.info);
  }
  const checks = group.map(entry => {
    const reason = entry.verdict?.reason;
    const native = !!reason && reviewCardVisible(entry.native);
    const restored = reason && !native && entry.restored?.parentElement === grid &&
      visible(entry.restored) && reviewCardVisible(restoredCard(entry)) ? entry.restored : undefined;
    return { entry, reason, native, restored };
  });
  const missing: { entry: ReviewEntry; reason: string }[] = [];
  for (const { entry, reason, native, restored } of checks) {
    const id = entry.info.bvid;
    if (!reason || native) {
      removeSnapshot(entry);
      entry.attempts = 0;
      continue;
    }
    if (!restored) {
      removeSnapshot(entry);
      if (entry.attempts < 2) missing.push({ entry, reason });
      continue;
    }
    // 原生卡可能先删除再挂回。保留已显示的隔离卡，直到原生内容可以接管。
    entry.replaced = entry.cell;
    entry.replaced?.setAttribute('data-bfb-replaced', '');
    cells.set(id, restored);
  }
  for (const { entry, reason } of missing) {
    const { info, order, index } = entry;
    const original = cells.get(info.bvid);
    const near = reviewNeighbor(order, info.bvid, cells);
    const anchor = original || (near ? (near.after ? near.cell.nextElementSibling : near.cell) :
      grid.children[index] || grid.querySelector(':scope > .load-more-anchor'));
    if (original) {
      entry.replaced = original;
      original.setAttribute('data-bfb-replaced', '');
    }
    const restored = restore(entry, reason, mark);
    grid.insertBefore(restored, anchor);
    cells.set(info.bvid, restored);
  }
  // 新建的隔离卡在下一帧验证一次。若外部反复删除，最多尝试两次，不陷入互删互补。
  if (missing.length) invalidateReview();
  watch?.observe(grid, { childList: true });
  const attrs = { attributes: true, attributeFilter: ['hidden', 'style', 'class'] };
  for (const entry of group) {
    if (!entry.verdict?.reason) continue;
    if (entry.restored) watch?.observe(entry.restored, attrs);
    if (entry.cell && !entry.native) watch?.observe(entry.cell, { childList: true, subtree: true });
    // 只监听命中卡和其祖先。不对整个页面的预览、播放进度或封面角标变化做重排。
    for (let el = entry.native; el && el !== grid; el = el.parentElement ?? undefined) {
      watch?.observe(el, { ...attrs, childList: true });
    }
    if (entry.native) {
      for (const selector of [videoLink, coverBox, titleText, '.bili-video-card__info--tit', ':scope > .bfb-tag', reasonLabel, passButton]) {
        const node = entry.native.querySelector(selector);
        if (node) watch?.observe(node, { ...attrs, childList: true });
      }
    }
  }
}

function invalidateReview(): void {
  dirty = true;
  if (activeMark) scheduleHomeReview(activeMark);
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
    watch ??= new MutationObserver(records => {
      // 忽略播放器等组件动态加载脚本和预取资源的变化。
      if (records.some(r => r.target !== document.head || [...r.addedNodes, ...r.removedNodes].some(node =>
        node instanceof Element && node.matches('style,link[rel="stylesheet"]')))) invalidateReview();
    });
    watch.disconnect();
    if (!entries.size) return;
    // 用户样式或净化插件可能晚于首页加载，也可能在运行中切换主题或清理规则。
    if (document.head) watch.observe(document.head, { childList: true });
    if (document.body) watch.observe(document.body, { attributes: true, attributeFilter: ['class'] });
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
  let native = 0, restored = 0, hidden = 0, missing = 0;
  for (const entry of entries.values()) {
    if (!entry.grid.isConnected || !entry.verdict?.reason) continue;
    if (entry.restored?.parentElement === entry.grid && visible(entry.restored) && reviewCardVisible(restoredCard(entry))) {
      restored++;
      if (entry.native?.isConnected) hidden++;
    } else if (reviewCardVisible(entry.native)) native++;
    else missing++;
  }
  const detail = restored ? `（原卡缺失 ${restored - hidden}，内容不全或隐藏 ${hidden}）` : '';
  return `首页审查 · 原卡 ${native} · 原位补回 ${restored}${detail} · 未显示 ${missing}`;
}
