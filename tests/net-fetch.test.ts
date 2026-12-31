import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CONFIG, DEFAULT_CONFIG } from '../src/config';
import { rebuildRules } from '../src/match/engine';
import { installNetworkHooks, filterFeedJson, advanceHomeFeedEpoch } from '../src/net';
import { health } from '../src/health';
import { adaptHomeRender } from '../src/home-grid';
import { completeHomeInfo } from '../src/home-feed';
import { normFeedItem } from '../src/cardinfo';
import { immediateVerdict } from '../src/video-filter';
const url = 'https://api.bilibili.com/x/web-interface/popular?pn=1';
beforeEach(() => { Object.assign(CONFIG, structuredClone(DEFAULT_CONFIG)); CONFIG.block.keywords.push('屏蔽词'); rebuildRules(); });
afterEach(() => vi.unstubAllGlobals());
const response = (body: any) => {
  const r = new Response(typeof body === 'string' ? body : JSON.stringify(body), { headers: { 'Content-Type': 'application/json', 'content-length': '999', 'content-encoding': 'gzip' } });
  Object.defineProperties(r, { url: { value: url }, type: { value: 'cors' }, redirected: { value: true } });
  return r;
};
function setup(r: Response) {
  const fetch = vi.fn().mockResolvedValue(r);
  const W = { fetch, Response, Headers, DOMException };
  vi.stubGlobal('unsafeWindow', W); installNetworkHooks();
  return { W, fetch };
}
describe('fetch 响应契约', () => {
  it('同一 BV 从广告位回到普通推荐时清除旧广告属性，继续保留原始点赞数', () => {
    const feed = 'https://api.bilibili.com/x/web-interface/wbi/index/top/feed/rcmd?fresh_type=3';
    const item = { bvid: 'BV1oldpromoted', title: '稿件' };
    const apply = (data: object) => filterFeedJson(feed, { code: 0, data: { item: [data] } }, true);
    apply({ ...item, goto: 'ad', stat: { like: 99 } });
    expect(completeHomeInfo(normFeedItem(item)!).isAd).toBe(true);
    apply({ ...item, goto: 'av' });
    expect(completeHomeInfo(normFeedItem(item)!)).toMatchObject({ isAd: false, likes: 99 });
  });
  it.each([3, 4])('首页原生推荐 fresh_type=%i 保留命中项供审查，关闭后按原顺序重新过滤', async (type) => {
    CONFIG.block.minLikes = 10; rebuildRules();
    const item = ['保留甲', '屏蔽词甲', '低赞', '保留乙', '屏蔽词乙'].map((title, index) => ({
      title, bvid: 'BV1review' + type + index, stat: { like: index === 2 ? 3 : 30 },
    }));
    const raw = response({ code: 0, data: { item, cursor: '原生游标' } });
    const h = setup(raw);
    const res = await h.W.fetch('https://api.bilibili.com/x/web-interface/wbi/index/top/feed/rcmd?fresh_type=' + type);
    expect(res).toBe(raw);
    const { data } = await res.json();
    expect(data).toEqual({ item, cursor: '原生游标' });
    const slot = adaptHomeRender({ __v_isVNode: true, type: {}, children: { default: () =>
      data.item.map((info: any) => ({ __v_isVNode: true, type: { __name: 'FeedCard' }, props: { info } })) } });
    const shown = () => slot.children.default().map((node: any) => node.props.info);
    for (let round = 0; round < 2; round++) {
      expect(shown()).toEqual([item[0], item[3]]);
      CONFIG.reviewMode = true; rebuildRules();
      expect(shown()).toEqual(item);
      const reasons = shown().map(({ bvid, title }: any) => immediateVerdict(completeHomeInfo(normFeedItem({ bvid, title })!))?.reason);
      expect(reasons).toEqual([null, '关键词:屏蔽词', '点赞<10', null, '关键词:屏蔽词']);
      CONFIG.reviewMode = false; rebuildRules();
    }
    expect(shown()).toEqual([item[0], item[3]]);
    expect(h.fetch).toHaveBeenCalledOnce();
  });
  it('下载等待 / 正常完成 / 网络错误都正确结算在途计数', async () => {
    let resolve!: (r: Response) => void;
    const W = { fetch: (_url?: unknown) => new Promise<Response>(r => { resolve = r; }), Response, Headers, DOMException };
    vi.stubGlobal('unsafeWindow', W); installNetworkHooks();
    const before = health.pendingResponses; const p = W.fetch(url);
    expect(health.pendingResponses).toBe(before + 1);
    resolve(response({ code: 0, data: { list: [] } })); await p; expect(health.pendingResponses).toBe(before);
    const broken = { fetch: (_url?: unknown) => Promise.reject(new Error('network')), Response, Headers, DOMException };
    vi.stubGlobal('unsafeWindow', broken); installNetworkHooks();
    await expect(broken.fetch(url)).rejects.toThrow('network'); expect(health.pendingResponses).toBe(before);
  });
  it('删项后正文/clone 一致，保留 url/type/redirected 并删除失效的长度和压缩头', async () => {
    const h = setup(response({ code: 0, data: { list: [{ title: '屏蔽词' }, { title: '保留' }] } }));
    const out = await h.W.fetch(url);
    expect(out.url).toBe(url); expect(out.type).toBe('cors'); expect(out.redirected).toBe(true);
    expect(out.headers.has('content-length')).toBe(false); expect(out.headers.has('content-encoding')).toBe(false);
    const copy = out.clone(); expect(copy.url).toBe(url); expect(copy.type).toBe('cors'); expect(copy.redirected).toBe(true);
    expect(await copy.json()).toEqual({ code: 0, data: { list: [{ title: '保留' }] } }); expect(await out.json()).toEqual({ code: 0, data: { list: [{ title: '保留' }] } });
  });
  it('无命中和不相干的接口返回同一个原生 Response，不改其字节/元数据', async () => {
    const r = response({ code: 0, data: { list: [{ title: '保留' }] } }); const h = setup(r);
    expect(await h.W.fetch(url)).toBe(r); expect(await h.W.fetch('https://api.bilibili.com/x/web-interface/nav')).toBe(r);
  });
  it('URL 对象和 Request 输入也能过滤，不重建 Request', async () => {
    const h = setup(response({ code: 0, data: { list: [{ title: '屏蔽词' }] } }));
    const input = new URL(url); expect((await (await h.W.fetch(input)).json()).data.list).toEqual([]); expect(h.fetch.mock.calls[0][0]).toBe(input);
    const r = response({ code: 0, data: { list: [{ title: '屏蔽词' }] } }); const h2 = setup(r); const request = new Request(url);
    expect((await (await h2.W.fetch(request)).json()).data.list).toEqual([]); expect(h2.fetch.mock.calls[0][0]).toBe(request);
  });
  it('无效 JSON 仍按原样返回，AbortSignal 取消不能被容错吞掉', async () => {
    const r = response('invalid'); const h = setup(r); expect(await h.W.fetch(url)).toBe(r);
    const controller = new AbortController(); const p = h.W.fetch(url, { signal: controller.signal }); controller.abort();
    await expect(p).rejects.toMatchObject({ name: 'AbortError' });
  });
  it('合法空列表也记为解析成功，不误报接口结构坏了', () => {
    const before = health.feedParsed; expect(filterFeedJson(url, { code: 0, data: { list: [] } })).toBe(0); expect(health.feedParsed).toBe(before + 1);
  });
  it('完整刷新之前在途的旧批次不能迟到追加回新列表', async () => {
    const h = setup(response({ code: 0, data: { item: [{ title: '旧批次' }] } }));
    const rcmd = 'https://api.bilibili.com/x/web-interface/wbi/index/top/feed/rcmd?fetch_row=4&w_rid=unchanged';
    const old = h.W.fetch(rcmd); advanceHomeFeedEpoch();
    await expect(old).rejects.toMatchObject({ name: 'AbortError' });
    const fresh = await h.W.fetch(rcmd); expect((await fresh.json()).data.item).toEqual([{ title: '旧批次' }]);
  });
  it('旧风控/结束响应也取消，不能污染新组件的分页状态', async () => {
    const h = setup(response({ code: 62011, message: 'no more' }));
    const p = h.W.fetch('https://api.bilibili.com/x/web-interface/wbi/index/top/feed/rcmd?fresh_type=4');
    advanceHomeFeedEpoch(); await expect(p).rejects.toMatchObject({ name: 'AbortError' });
  });
  it('WEB 登录请求的 URL、Request、凭据和自定义头原样送到原生 fetch', async () => {
    const h = setup(response({ code: 0, data: { item: [] } }));
    const u = 'https://api.bilibili.com/x/web-interface/wbi/index/top/feed/rcmd?fresh_type=3&uniq_id=keep&w_rid=signed';
    const init = { credentials: 'include' as const, headers: { 'X-Session-Test': 'keep' } };
    await h.W.fetch(u, init); expect(h.fetch.mock.calls[0]).toEqual([u, init]);
    const r = new Request(u, { credentials: 'include' }); await h.W.fetch(r); expect(h.fetch.mock.calls[1][0]).toBe(r);
  });
});
