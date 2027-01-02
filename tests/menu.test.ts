import { afterEach, describe, expect, it, vi } from 'vitest';
import { CONFIG } from '../src/config';
import * as cards from '../src/cardinfo';
import * as overlay from '../src/ui/menu/overlay';
import { closeCtxMenu, menuCardInfo, onContextMenu, shouldUseNativeContextMenu } from '../src/ui/menu/context';
import { findCard, onForeignControl } from '../src/ui/menu/locate';

describe('右键菜单', () => {
  afterEach(() => {
    closeCtxMenu();
    CONFIG.invertShiftRightClick = false;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('首页卡片复用后重新读取当前 BV，打开菜单时不做深度 UID 解析', () => {
    const cached = { bvid: 'BV101', up: '原作者' } as cards.CardInfo;
    const current = { bvid: 'BV1012', up: '新作者' } as cards.CardInfo;
    const card = { querySelector: () => ({ getAttribute: () => '/video/BV1012/?from=home' }) } as unknown as HTMLElement;
    cards.cacheCardInfo(card, cached);
    const extract = vi.spyOn(cards, 'extractCardInfo').mockReturnValue(current);
    expect(menuCardInfo(card)).toBe(current);
    expect(extract).toHaveBeenCalledWith(card, false);
  });

  it('屏蔽与拉黑紧邻，鼠标右键复用卡片缓存且无须同步测量布局', () => {
    class Node {
      tagName = 'DIV';
      dataset: Record<string, string> = {};
      style = { setProperty: vi.fn() };
      children: Node[] = [];
      appendChild(child: Node) { this.children.push(child); }
      setAttribute = vi.fn();
      remove = vi.fn();
      matches(selector: string) { return selector.includes('div.bili-video-card'); }
      closest() { return null; }
      querySelector() { return { getAttribute: () => '/video/BV101/' }; }
      get offsetWidth(): number { throw new Error('不应读取菜单宽度'); }
      get offsetHeight(): number { throw new Error('不应读取菜单高度'); }
    }
    const target = new Node(), root = new Node();
    vi.stubGlobal('Element', Node);
    vi.stubGlobal('document', { createElement: () => new Node() });
    const getSelection = vi.fn();
    vi.stubGlobal('window', { getSelection });
    vi.spyOn(overlay, 'getOverlayRoot').mockReturnValue(root as unknown as ShadowRoot);
    const extract = vi.spyOn(cards, 'extractCardInfo');
    cards.cacheCardInfo(target as unknown as Element, { bvid: 'BV101', up: '测试' } as cards.CardInfo);
    onContextMenu({
      target, button: 2, clientX: 20, clientY: 30, shiftKey: false,
      composedPath: () => [target], preventDefault: vi.fn(), stopPropagation: vi.fn(),
    } as unknown as MouseEvent);
    expect(extract).not.toHaveBeenCalled();
    expect(getSelection).not.toHaveBeenCalled();
    expect(root.children[0].children.map(row => row.dataset.icon)).toEqual([
      'userMinus', 'black', 'allow', 'video', 'hide', undefined, 'base',
    ]);
    const video = root.children[0].children.find(row => row.dataset.icon === 'video');
    expect(video?.children[0]).toMatchObject({ textContent: '屏蔽此视频 ', children: [{ textContent: 'BV101' }] });
  });

  it.each(['.gz_shielding_button', '.sponsorBlockCategoryPill'])('不接管卡片内其它工具的 %s', selector => {
    class Control {
      matches(selectors: string) { return selectors.split(',').includes(selector); }
      closest(selectors: string) { return this.matches(selectors) ? this : null; }
    }
    vi.stubGlobal('Element', Control);
    const target = new Control();
    const host = Object.assign(new Control(), { localName: 'bfb-review-card', matches: () => false });
    const event = { target, composedPath: () => [target, host] } as unknown as MouseEvent;
    expect(onForeignControl(event)).toBe(true);
    expect(findCard(event)).toBeNull();
    expect(findCard({ composedPath: () => [host] } as unknown as MouseEvent)).toBe(host);
  });

  it('已被其它工具取消的右键事件不再处理', () => {
    const composedPath = vi.fn(() => []);
    onContextMenu({ defaultPrevented: true, composedPath } as unknown as MouseEvent);
    expect(composedPath).not.toHaveBeenCalled();
  });

  it('默认与反转模式的四种组合互为镜像', () => {
    expect(shouldUseNativeContextMenu(false, false)).toBe(false);
    expect(shouldUseNativeContextMenu(true, false)).toBe(true);
    expect(shouldUseNativeContextMenu(false, true)).toBe(true);
    expect(shouldUseNativeContextMenu(true, true)).toBe(false);
  });

  it('Shift + 右键完全绕过插件菜单并保留浏览器默认行为', () => {
    const preventDefault = vi.fn();
    const stopPropagation = vi.fn();
    const composedPath = vi.fn(() => []);
    const event = {
      shiftKey: true,
      preventDefault,
      stopPropagation,
      composedPath,
    } as unknown as MouseEvent;

    onContextMenu(event);

    expect(preventDefault).not.toHaveBeenCalled();
    expect(stopPropagation).not.toHaveBeenCalled();
    expect(composedPath).not.toHaveBeenCalled();
  });

  it('开启反转后，普通右键完全绕过插件菜单', () => {
    CONFIG.invertShiftRightClick = true;
    const preventDefault = vi.fn();
    const stopPropagation = vi.fn();
    const composedPath = vi.fn(() => []);
    const event = {
      shiftKey: false,
      preventDefault,
      stopPropagation,
      composedPath,
    } as unknown as MouseEvent;

    onContextMenu(event);

    expect(preventDefault).not.toHaveBeenCalled();
    expect(stopPropagation).not.toHaveBeenCalled();
    expect(composedPath).not.toHaveBeenCalled();
  });
});
