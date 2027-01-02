import { afterEach, describe, expect, it, vi } from 'vitest';
import { CONFIG } from '../src/config';
import { ATTR_BLOCKED, PROCESSED } from '../src/constants';
import * as cards from '../src/cardinfo';
import * as filtering from '../src/video-filter';
import { inspectChangedCard } from '../src/dom';
import { reviewCardVisible } from '../src/home-review';
import { addShadowRoot, shadowRoots } from '../src/shadow';

const initialReview = CONFIG.reviewMode;
afterEach(() => { CONFIG.reviewMode = initialReview; vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('首页跨插件审查', () => {
  it('不把本脚本的隔离卡注册成页面扫描目标', () => {
    const root = { host: { localName: 'bfb-review-card' } } as ShadowRoot;
    addShadowRoot(root);
    expect(shadowRoots.has(root)).toBe(false);
  });

  it.each([
    ['正常', true], ['没有内卡', false], ['链接宽度为零', false], ['封面隐藏', false],
    ['标题被清空', false], ['原因被移除', false], ['按钮不可点击', false],
  ] as const)('%s', (state, expected) => {
    const box = {
      isConnected: true, textContent: '测试',
      getBoundingClientRect: () => ({ width: 380, height: 214 }),
      checkVisibility: () => true,
    };
    const button = { ...box };
    vi.stubGlobal('getComputedStyle', (el: unknown) => ({
      pointerEvents: el === button && state === '按钮不可点击' ? 'none' : 'auto',
    }));
    const card = {
      ...box,
      querySelector(selector: string) {
        if (state === '没有内卡') return null;
        if (selector.includes('button')) return button;
        if (selector.includes('href') && state === '链接宽度为零') return { ...box, getBoundingClientRect: () => ({ width: 0, height: 200 }) };
        if (selector.includes('cover') && state === '封面隐藏') return { ...box, checkVisibility: () => false };
        if (selector.includes('strong') && state === '标题被清空') return { ...box, textContent: '' };
        if (selector.includes('.rs') && state === '原因被移除') return null;
        return box;
      },
    };
    expect(reviewCardVisible(card as unknown as HTMLElement)).toBe(expected);
  });
});

describe('审查标签被原生重绘清除后修复', () => {
  it.each([
    { review: true, blocked: true, outlined: true, tag: false, repair: true },
    { review: true, blocked: true, outlined: false, tag: true, repair: true },
    { review: true, blocked: true, outlined: true, tag: true, repair: false },
    { review: false, blocked: true, outlined: true, tag: false, repair: false },
    { review: true, blocked: false, outlined: false, tag: false, repair: false },
  ])('%j', ({ review, blocked, outlined, tag, repair }) => {
    CONFIG.reviewMode = review;
    const info: cards.CardInfo = { title: '测试卡片', up: '作者', uid: '123', bvid: '', partition: '', duration: null, views: null, likes: null, isLive: false, isAd: false };
    vi.spyOn(cards, 'extractCardInfo').mockReturnValue(info);
    vi.spyOn(cards, 'cachedCardInfo').mockReturnValue(info);
    vi.spyOn(filtering, 'immediateVerdict').mockReturnValue({ info, reason: '关键词', version: 0 });
    // 这里只断言重新排队；DOM 实际提交/按钮操作由真实浏览器回归覆盖。
    vi.stubGlobal('queueMicrotask', () => {});
    const el: any = {
      nodeType: 1, isConnected: true, setAttribute: vi.fn(),
      closest: (selector: string) => selector.includes('div.bili-video-card') ? el : null,
      querySelector: () => tag ? {} : null,
      hasAttribute: (name: string) => name === PROCESSED || (name === ATTR_BLOCKED && blocked),
      classList: { contains: () => outlined },
    };
    inspectChangedCard(el);
    expect(el.setAttribute.mock.calls.some(([name]: string[]) => name === PROCESSED)).toBe(repair);
  });
});
