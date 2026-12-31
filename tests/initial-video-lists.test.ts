// 首屏列表的纯数据判定；SSR 接管时序保留在 initial-data.test.ts。
import { beforeEach, describe, expect, it } from 'vitest';
import { CONFIG, DEFAULT_CONFIG } from '../src/config';
import { rebuildRules } from '../src/match/engine';
import { filterInitialState, initialVideoLists, unwrapState } from '../src/initial-data';
import { normFeedItem } from '../src/cardinfo';
import { adaptHomeRender } from '../src/home-grid';
import { completeHomeInfo } from '../src/home-feed';
import { blockedLog } from '../src/stats';
import { health } from '../src/health';
beforeEach(() => { Object.assign(CONFIG, structuredClone(DEFAULT_CONFIG)); rebuildRules(); });
describe('SSR 首屏数据', () => {
  it('支持原始和转换后两份 Pinia 列表，UID/点赞数不因转换而丢失', () => {
    const raw = { bvid: 'BV1initial', title: '视频', owner: { mid: 9, name: 'UP' }, stat: { like: 4 } };
    const head = { bvid: raw.bvid, title: raw.title, author: raw.owner, stats: raw.stat, isAd: false };
    expect(normFeedItem(head)).toMatchObject({ uid: '9', up: 'UP', likes: 4, isAd: false });
    CONFIG.block.uids.push('9'); rebuildRules(); const before = blockedLog.length;
    const state = { feed: { data: { recommend: { item: [raw] }, head: { recommend: [head] } } }, carousel: { item: [raw] }, videoData: raw };
    expect(filterInitialState(state)).toBe(0);
    const render = () => adaptHomeRender(state.feed.data.head.recommend.map(info => ({
      __v_isVNode: true, type: { __name: 'FeedCard' }, props: { info },
    })));
    expect(render()).toHaveLength(0);
    expect(blockedLog.length - before).toBe(1);
    expect(state.feed.data.head.recommend[0]).toBe(head);
    expect(state.feed.data.recommend.item[0]).toBe(raw);
    CONFIG.reviewMode = true; rebuildRules();
    expect(render()[0].props.info).toBe(head);
    expect(completeHomeInfo(normFeedItem({ title: raw.title, bvid: raw.bvid })!)).toMatchObject({ uid: '9', likes: 4 });
    CONFIG.reviewMode = false; rebuildRules();
    expect(render()).toHaveLength(0); expect(blockedLog.length - before).toBe(1);
    expect(state.carousel.item).toHaveLength(1); expect(state.videoData).toBe(raw);
  });
  it('hydrate 后通过 ref.value 取得响应式数组，而非操作脱钩的旧副本', () => {
    const list = [{ title: '屏蔽词', bvid: 'BV1ref' }];
    const ref = { __v_isRef: true, value: { recommend: { item: list }, head: { recommend: list } } };
    const state = { feed: { data: ref } };
    expect(unwrapState(ref)).toBe(ref.value); expect(initialVideoLists(state)).toEqual([list]);
    CONFIG.block.keywords.push('屏蔽词'); rebuildRules(); expect(filterInitialState(state)).toBe(0);
    expect(ref.value.head.recommend).toBe(list);
    expect(list.map(x => x.bvid)).toEqual(['BV1ref']);
  });
  it('搜索/视频页只处理显式的列表字段，不递归破坏播放数据', () => {
    CONFIG.block.bvids.push('BV1current'); rebuildRules();
    const state = { videoData: { bvid: 'BV1current', title: '当前视频' }, related: [{ bvid: 'BV1current', title: '推荐' }] };
    expect(filterInitialState(state)).toBe(1); expect(state.videoData.bvid).toBe('BV1current');
  });
  it('审查模式和停用时不删除首屏列表', () => {
    CONFIG.reviewMode = true; CONFIG.block.keywords.push('屏蔽词'); rebuildRules();
    const state = { videoList: [{ title: '屏蔽词' }] }; expect(filterInitialState(state)).toBe(0); expect(state.videoList).toHaveLength(1);
  });
  it('首屏自检计数合并所有已知列表，同 BV 的 raw/head 副本不重复计数', () => {
    const raw = [{ bvid: 'BV1first', title: '一' }, { bvid: 'BV1second', title: '二' }];
    const state = { feed: { data: { recommend: { item: raw }, head: { recommend: structuredClone(raw) } } }, videoList: [{ bvid: 'BV1third', title: '三' }] };
    const before = { items: health.initialItems, kept: health.initialKept };
    expect(filterInitialState(state)).toBe(0);
    expect(health.initialItems - before.items).toBe(3); expect(health.initialKept - before.kept).toBe(3);
  });
  it('综合搜索的 Pinia 分组与用户投稿预览都在 hydrate 前过滤，保留用户及分页', () => {
    CONFIG.block.keywords.push('屏蔽词'); rebuildRules();
    const user = { mid: 9, uname: 'UP', res: [{ bvid: 'BV1preview', title: '屏蔽词' }, { bvid: 'BV1keep', title: '保留' }] };
    const data = { page: 2, numResults: 100, result: [
      { result_type: 'bili_user', data: [user] },
      { result_type: 'video', data: [{ bvid: 'BV1search', title: '<em>屏蔽词</em>' }] },
      { result_type: 'media_bangumi', data: [{ title: '屏蔽词' }] },
    ] };
    const state = { searchResponse: { searchAllResponse: { __v_isRef: true, value: data } } };
    expect(filterInitialState(state)).toBe(2);
    expect(user.res.map((x) => x.bvid)).toEqual(['BV1keep']);
    expect(data.result[0].data[0]).toBe(user); expect(data.result[1].data).toHaveLength(0);
    expect(data.result[2].data).toHaveLength(1); expect(data.page).toBe(2); expect(data.numResults).toBe(100);
  });
  it('搜索投稿预览从用户卡片继承 UID，白名单不会因为预览缺 owner 而失效', () => {
    CONFIG.block.keywords.push('屏蔽词'); CONFIG.allow.uids.push('9'); rebuildRules();
    const previews = [{ bvid: 'BV1allowed', title: '屏蔽词' }];
    const state = { searchResponse: { searchAllResponse: { result: [{ result_type: 'bili_user', data: [{ mid: 9, uname: 'UP', res: previews }] }] } } };
    expect(filterInitialState(state)).toBe(0); expect(previews).toHaveLength(1);
    expect(previews[0]).not.toHaveProperty('owner');
  });
  it('视频搜索的 Pinia 单独列表可过滤，而用户搜索结果本身不当成视频删除', () => {
    CONFIG.block.uids.push('9'); CONFIG.block.keywords.push('屏蔽词'); rebuildRules();
    const state = { searchTypeResponse: { searchTypeResponse: { result: [{ type: 'video', bvid: 'BV1type', title: '屏蔽词' }] } } };
    expect(filterInitialState(state)).toBe(1);
    const users = { searchTypeResponse: { searchTypeResponse: { result: [{ type: 'bili_user', mid: 9, uname: 'UP' }] } } };
    expect(filterInitialState(users)).toBe(0); expect(users.searchTypeResponse.searchTypeResponse.result).toHaveLength(1);
  });
});
