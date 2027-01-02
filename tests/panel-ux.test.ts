import { afterEach, describe, expect, it, vi } from 'vitest';
import { banner, version, updateURL } from '../src/meta.js';
import { VERSION } from '../src/constants';
import { bindUpdate, checkForUpdate, remoteVersion } from '../src/ui/panel/update';
import { pageBounds } from '../src/ui/pagination';
import { FILTER_PAGES, TOOL_PAGES, findSettings, PAGES } from '../src/ui/panel/navigation';

describe('手动检查更新', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('沿用脚本的更新地址和安装包，支持两种换行符', () => {
    expect(banner.match(/^\/\/ @name(?::[\w-]+)? +biliHF-fork$/gm)).toHaveLength(3);
    expect(updateURL).toBe('https://raw.githubusercontent.com/MX703DR/biliHF-fork/main/biliHoyoFairy.user.js');
    expect(banner).toContain('@updateURL    ' + updateURL);
    expect(banner).toContain('@downloadURL  ' + updateURL);
    expect(remoteVersion(banner)).toBe(version);
    expect(remoteVersion(banner.replace(/\r?\n/g, '\r\n') + 'throw new Error()')).toBe(version);
  });
  it.each([
    banner.replace('@name ', '@other '), banner.replace('MX703DR', 'somebody'),
    banner.replace(version, 'bad-data'), '<html>' + banner, banner.slice(0, 700),
  ])('忽略其他项目、无效或不完整的响应 %#', s => {
    expect(() => remoteVersion(s)).toThrow('有效版本');
  });
  it('并发点击只产生一次匿名请求，读取 206 响应头，不执行远端代码', async () => {
    const request = vi.fn();
    vi.stubGlobal('GM_xmlhttpRequest', request);
    const a = checkForUpdate(), b = checkForUpdate();
    expect(a).toBe(b);
    expect(request).toHaveBeenCalledOnce();
    const options = request.mock.calls[0][0];
    expect(options).toMatchObject({ url: updateURL, method: 'GET', anonymous: true, nocache: true, headers: { Range: 'bytes=0-8191' } });
    options.onload({ status: 206, responseText: banner + 'throw new Error()' });
    await expect(a).resolves.toBe(version);
  });
  it('失败可重试，服务器忽略 Range 时也能读完整文件', async () => {
    const request = vi.fn().mockImplementationOnce(opts => opts.ontimeout())
      .mockImplementationOnce(opts => opts.onload({ status: 503 }))
      .mockImplementationOnce(opts => opts.onload({ status: 200, responseText: banner }));
    vi.stubGlobal('GM_xmlhttpRequest', request);
    await expect(checkForUpdate()).rejects.toThrow('超时');
    await expect(checkForUpdate()).rejects.toThrow('503');
    await expect(checkForUpdate()).resolves.toBe(version);
  });
  it('只用一个按钮重试和检查，确认后从当前页交给油猴，不额外打开空白标签', async () => {
    const open = vi.fn();
    vi.stubGlobal('window', { open });
    const link = { href: '', target: '', rel: '', click: vi.fn() };
    const createElement = vi.fn(() => link);
    vi.stubGlobal('document', { createElement });
    const request = vi.fn().mockImplementationOnce(opts => opts.ontimeout())
      .mockImplementationOnce(opts => opts.onload({ status: 206, responseText: banner.replace(version, VERSION) }))
      .mockImplementationOnce(opts => opts.onload({ status: 206, responseText: banner.replace(version, '99.1.0') }));
    vi.stubGlobal('GM_xmlhttpRequest', request);
    const button = { dataset: {}, disabled: false } as HTMLButtonElement;
    bindUpdate(button);
    const click = () => button.onclick!({} as PointerEvent);
    await click();
    expect(button.disabled).toBe(false);
    expect(button.title).toContain('超时');
    await click();
    expect(button.textContent).toBe('已是最新');
    await click();
    expect(button.textContent).toBe('更新 v99.1.0');
    expect(createElement).not.toHaveBeenCalled();
    await click();
    expect(open).not.toHaveBeenCalled();
    expect(createElement).toHaveBeenCalledWith('a');
    expect(link).toMatchObject({ href: updateURL, target: '_self', rel: 'noreferrer' });
    expect(link.click).toHaveBeenCalledOnce();
    expect(request).toHaveBeenCalledTimes(3);
  });
});

describe('设置导航与分页', () => {
  it('顶部和工具栏的短标签都能搜到对应分区，每个分区只有一个入口', () => {
    expect(new Set(PAGES.map(page => page.id)).size).toBe(PAGES.length);
    expect(FILTER_PAGES.length + 1).toBe(6);
    expect(TOOL_PAGES[0].id).toBe('backup');
    for (const page of PAGES) {
      expect(findSettings(page.label).some(hit => hit.page === page.id)).toBe(true);
    }
  });
  it('支持全角字母、大小写、跨词搜索和空搜索', () => {
    expect(findSettings('ＰＩＬＩplus')[0].target).toBe('bfb-wd-piliplus-path');
    expect(findSettings('shIFt 右键')[0].page).toBe('base');
    expect(findSettings('评论 关键词').every(x => x.page === 'comment')).toBe(true);
    expect(findSettings('  ')).toEqual([]);
    expect(findSettings('导出').some(x => x.page === 'backup')).toBe(true);
    expect(findSettings('恢复默认')[0].target).toBe('bfb-reset');
    for (const page of PAGES) expect(findSettings(page.name).some(hit => hit.page === page.id)).toBe(true);
  });
  it('翻到最后一页仍然能看到尾项，删除或搜索后页码回落', () => {
    expect(pageBounds(1618, 18, 90)).toEqual({ pages: 90, page: 90, start: 1602, end: 1618 });
    expect(pageBounds(1602, 18, 90)).toMatchObject({ page: 89, end: 1602 });
    expect(pageBounds(1, 18, 89)).toEqual({ pages: 1, page: 1, start: 0, end: 1 });
    expect(pageBounds(0, 18, NaN)).toEqual({ pages: 1, page: 1, start: 0, end: 0 });
  });
});
