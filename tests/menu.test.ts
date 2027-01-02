import { afterEach, describe, expect, it, vi } from 'vitest';
import { CONFIG } from '../src/config';
import { onContextMenu, shouldUseNativeContextMenu } from '../src/ui/menu/context';
import { findCard, onForeignControl } from '../src/ui/menu/locate';

describe('右键菜单', () => {
  afterEach(() => {
    CONFIG.invertShiftRightClick = false;
    vi.unstubAllGlobals();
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
