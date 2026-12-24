import type { CardInfo } from './cardinfo';
import { CONFIG } from './config';
import { ATTR_API, ATTR_BLOCKED, PROCESSED } from './constants';
import { ruleVersion } from './match/engine';
import { dataVerdict, immediateVerdict } from './video-filter';
import { cellOf, isBilibiliHome, isUnsafeHideTarget, VIDEO_CARD_SELECTOR } from './page';

interface Slot {
  original: HTMLElement;
  parent: HTMLElement;
  previous: Element | null;
  next: Element | null;
  index: number;
}

interface ReviewEntry {
  info: CardInfo;
  slots: Slot[];
  template: HTMLElement;
  native?: HTMLElement;
  verdict?: { version: number; reason: string | null };
  attempted: boolean;
  restored?: HTMLElement;
  marked?: HTMLElement;
}

const entries = new Map<string, ReviewEntry>();
const restoredCards = new WeakSet<HTMLElement>();
export const isRestoredHomeReviewCard = (card: HTMLElement): boolean => restoredCards.has(card);

// Vue 重新创建原 BV 时优先使用能正常交互的原生卡，不能再补一份快照。
export function noteHomeReviewCard(card: HTMLElement, bvid: string): void {
  const entry = entries.get(bvid);
  if (entry && card.isConnected && !restoredCards.has(card)) entry.native = card;
}

export function pruneHomeReview(): void {
  for (const [bvid, entry] of entries) {
    if (entry.slots[entry.slots.length - 1].parent.isConnected) continue;
    entry.restored?.remove();
    entries.delete(bvid);
  }
}

function videoLink(bvid: string): string {
  return `a[href*="/video/${bvid}/"],a[href$="/video/${bvid}"],a[href*="/video/${bvid}?"]`;
}

export function rememberHomeReviewCard(card: Element, info: CardInfo): void {
  if (!isBilibiliHome() || !(card instanceof HTMLElement) || !card.isConnected ||
      !/^BV[0-9A-Za-z]+$/.test(info.bvid) || !card.querySelector(videoLink(info.bvid)) ||
      restoredCards.has(card)) return;
  const old = entries.get(info.bvid);
  if (old?.slots[0].original === card) return;
  const cell = cellOf(card);
  if (isUnsafeHideTarget(cell)) return;
  const slots: Slot[] = [];
  for (let el: HTMLElement | null = card; el?.parentElement; el = el.parentElement) {
    const parent = el.parentElement;
    slots.push({ original: el, parent, previous: el.previousElementSibling, next: el.nextElementSibling,
      index: Array.prototype.indexOf.call(parent.children, el) });
    if (el === cell) break;
  }
  if (!slots.length) return;
  old?.restored?.remove();
  entries.delete(info.bvid);
  // 只保存一份外层快照，按相对下标即可找到内层模板，避免逐层深拷贝封面和整张卡。
  const template = slots[slots.length - 1].original.cloneNode(true) as HTMLElement;
  entries.set(info.bvid, { info: { ...info }, slots, template, attempted: old?.attempted ?? false });
  if (entries.size > 100) {
    const first = entries.keys().next().value!;
    entries.get(first)?.restored?.remove();
    entries.delete(first);
  }
}

let scheduled = false;
let reviewing = false;

function removeSnapshot(entry: ReviewEntry): void {
  entry.restored?.remove();
  entry.restored = entry.marked = undefined;
}

export function scheduleHomeReview(mark: (card: HTMLElement, reason: string, info: CardInfo) => void): void {
  if (!entries.size) return;
  if (!CONFIG.enabled || !CONFIG.reviewMode || !isBilibiliHome()) {
    if (!reviewing) return;
    reviewing = false;
    for (const entry of entries.values()) {
      removeSnapshot(entry);
      entry.attempted = false;
    }
    return;
  }
  reviewing = true;
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    if (!CONFIG.enabled || !CONFIG.reviewMode || !isBilibiliHome()) return;
    pruneHomeReview();
    for (const [bvid, entry] of entries) {
      const outer = entry.slots.length - 1;
      const cell = entry.slots[outer].original;
      const changed = entry.verdict?.version !== ruleVersion;
      if (changed) {
        const verdict = dataVerdict(bvid, entry.info.title, entry.info.uid) || immediateVerdict(entry.info);
        entry.verdict = { version: ruleVersion, reason: verdict?.reason ?? null };
      }
      const reason = entry.verdict?.reason;
      const originalBack = [entry.native, entry.slots[0].original].some(el => el?.isConnected && el.querySelector(videoLink(bvid)));
      if (!reason || originalBack) {
        removeSnapshot(entry);
        continue;
      }
      if (changed && entry.marked?.isConnected) mark(entry.marked, reason, entry.info);
      // 外部移除也保留本轮的恢复记录，否则每次 DOM 扫描都会重插同一张卡。
      if (entry.attempted) continue;
      // 原格已被其它稿件复用时，在网格层恢复，不能往新视频内部塞第二张卡。
      const occupied = cell.isConnected && (cell.matches(VIDEO_CARD_SELECTOR) || cell.querySelector(VIDEO_CARD_SELECTOR));
      const level = occupied ? outer : entry.slots.findIndex(({ parent }) => parent.isConnected);
      const slot = entry.slots[level];
      let template = entry.template;
      for (let i = outer - 1; i >= level; i--) template = template.children[entry.slots[i].index] as HTMLElement;
      const restored = template.cloneNode(true) as HTMLElement;
      const card = level === 0 ? restored : restored.querySelector<HTMLElement>(VIDEO_CARD_SELECTOR);
      if (!card) continue;
      // 脱离原组件的卡使用屏蔽前的原站标记。清除旧状态，避免扫描器和原卡争夺显隐。
      for (const el of [restored, ...restored.querySelectorAll('[id], [data-bfb-done], [data-bfb-blocked], .bfb-review')]) {
        el.removeAttribute('id');
        el.removeAttribute(PROCESSED);
        el.removeAttribute(ATTR_BLOCKED);
        el.removeAttribute(ATTR_API);
        el.classList.remove('bfb-review');
      }
      restored.querySelectorAll('.bfb-tag').forEach(el => el.remove());
      card.setAttribute(PROCESSED, '1');
      restoredCards.add(card);
      mark(card, reason, entry.info);
      const { parent, next, previous, index } = slot;
      const anchor = occupied && cell.parentElement === parent ? cell : next?.parentElement === parent ? next :
        previous?.parentElement === parent ? previous.nextElementSibling : parent.children[index] || null;
      entry.attempted = true;
      parent.insertBefore(restored, anchor);
      entry.restored = restored;
      entry.marked = card;
    }
  });
}
