import { beforeEach, describe, expect, it } from 'vitest';
import { CONFIG, DEFAULT_CONFIG } from '../src/config';
import { rebuildRules } from '../src/match/engine';
import { adaptHomeRender, resetHomeComponentTree } from '../src/home-grid';
import { reviewNeighbor, type ReviewBatch } from '../src/home-review';
import { recordHomeBlock, resetHomeCounts, sessionBlocked } from '../src/stats';
import { normFeedItem } from '../src/cardinfo';
const video = { name: 'BiliVideoCard' };
const floor = {};
const node = (type: any, props: any = {}, children: any = null) => ({ __v_isVNode: true, type, props, children, patchFlag: 64, dynamicChildren: ['old'], key: props.key });
const bone = () => node(video, { skeleton: true });
const floorBone = () => node(floor, { skeleton: '' });
const anchor = () => node('div', { class: 'load-more-anchor', ref: 'observer' }, [floorBone()]);
beforeEach(() => { Object.assign(CONFIG, structuredClone(DEFAULT_CONFIG)); rebuildRules(); });
describe('首页渲染模型适配', () => {
  it('只从实际渲染的插槽保留拦截前顺序，同时覆盖 BV、UID 与点赞率', () => {
    CONFIG.block.bvids.push('BV1manual');
    CONFIG.block.uids.push('441');
    CONFIG.block.spamLikeRatio = 1;
    CONFIG.block.spamMinViews = 10;
    rebuildRules();
    const feed = (bvid: string, mid = 88, like = 15000) => node({ __name: 'FeedCard' }, {
      info: { bvid, title: bvid, owner: { mid }, stat: { view: 250000, like }, pic: '//i0.hdslb.com/bfs/a.jpg' },
    });
    const first = [feed('BV1kept'), feed('BV1manual'), feed('BV1author', 441), feed('BV1ratio', 18, 2), feed('BV1last')];
    const batches: ReviewBatch[] = [];
    const slots = adaptHomeRender(node({}, {}, { default: () => first, extra: () => [feed('BV1other')] }),
      undefined, batch => batches.push(batch)).children;
    expect(slots.default()).toEqual([first[0], first[4]]);
    slots.extra();
    expect(batches).toHaveLength(1);
    expect(batches[0].order).toEqual(['BV1kept', 'BV1manual', 'BV1author', 'BV1ratio', 'BV1last']);
    expect(batches[0].hits.map(hit => hit.info.bvid)).toEqual(['BV1manual', 'BV1author', 'BV1ratio']);
    expect(batches[0].hits[2].info.likes).toBe(2);
    CONFIG.reviewMode = true;
    rebuildRules();
    expect(slots.default()).toBe(first);
    expect(batches[1]).toEqual(batches[0]);
    CONFIG.allow.uids.push('441');
    rebuildRules();
    slots.default();
    expect(batches[2].hits.map(hit => hit.info.bvid)).toEqual(['BV1manual', 'BV1ratio']);
  });
  it('相邻卡被外部脚本移除或复用时，依靠仍存在的 BV 插回原位', () => {
    const order = ['BV6', 'BV7', 'BV8', 'BV9', 'BV10'];
    const cells = new Map([['BV6', 6], ['BV10', 10]]);
    expect(reviewNeighbor(order, 'BV8', cells)).toEqual({ cell: 10, after: false });
    cells.set('BV8', 8);
    expect(reviewNeighbor(order, 'BV7', cells)).toEqual({ cell: 8, after: false });
    cells.delete('BV10');
    expect(reviewNeighbor(order, 'BV9', cells)).toEqual({ cell: 8, after: true });
    expect(reviewNeighbor(order, 'BV0', cells)).toBeNull();
    expect(reviewNeighbor(order, 'BV8', new Map())).toBeNull();
  });
  it('原生组件复用对象时按新计数重判，并保持原树顺序', () => {
    CONFIG.block.minLikes = 10; rebuildRules();
    const info = { bvid: 'BV1rescore', title: '同一稿件', stat: { like: 2 } };
    const card = node(video, { info });
    const tree = node('div', {}, [bone(), card, anchor()]);
    expect(adaptHomeRender(tree).children).not.toContain(card);
    info.stat.like = 20;
    expect(adaptHomeRender(tree).children[1]).toBe(card);
    info.stat.like = 1;
    expect(adaptHomeRender(tree).children).not.toContain(card);
    expect(tree.children[1]).toBe(card);
  });
  it('实际首页的 __name FeedCard 连同注释、空片段和双层外壳移除，保留兄弟节点、哨兵和原数组', () => {
    CONFIG.block.bvids.push('BV1hide'); rebuildRules();
    const feed = (bvid: string) => node({ __name: 'FeedCard' }, { info: { bvid, title: bvid } });
    const inner = node('div', { class: 'bili-feed-card' }, [feed('BV1hide'), node(Symbol.for('v-cmt'))]);
    const hidden = node('div', { class: 'feed-card' }, [node(Symbol.for('v-fgt'), {}, [inner])]);
    const kept = node('div', { class: 'feed-card' }, [feed('BV1keep')]);
    const observer = node('div', { class: 'load-more-anchor', ref: 'original' }, [bone()]);
    const tree = node('div', {}, [hidden, kept, observer]);
    const out = adaptHomeRender(tree);
    expect(out.children).toHaveLength(2);
    expect(out.children[0]).toBe(kept);
    expect(out.children[1]).toBe(observer);
    expect(tree.children).toHaveLength(3);
    CONFIG.reviewMode = true;
    expect(adaptHomeRender(tree)).toBe(tree);
  });
  it('同批 BV 切换审查和 DOM 重建不重复计数，换一换后重新计数', () => {
    resetHomeCounts();
    const start = sessionBlocked;
    const info = { bvid: 'BV1once', title: '同一稿件' };
    CONFIG.block.bvids.push(info.bvid); rebuildRules();
    const feed = node({ __name: 'FeedCard' }, { info });
    expect(adaptHomeRender(feed)).toBeNull();
    CONFIG.reviewMode = true; rebuildRules();
    expect(adaptHomeRender(feed)).toBe(feed);
    recordHomeBlock('BV:BV1once', normFeedItem(info)!, 'DOM');
    CONFIG.reviewMode = false; rebuildRules();
    expect(adaptHomeRender(feed)).toBeNull();
    expect(sessionBlocked - start).toBe(1);
    resetHomeCounts();
    adaptHomeRender(feed);
    expect(sessionBlocked - start).toBe(2);
  });
  it('楼层类型在骨架后才出现时也能提前识别，不替换原生视频骨架', () => {
    const v = bone();
    const actual = node(floor, { info: { isFloor: true, list: [{title:'保留'}] } });
    const out = adaptHomeRender([floorBone(), v, actual]);
    expect(out[0].type).toBe(video);
    expect(out[1]).toBe(v);
    expect(out[2]).toBe(actual);
  });
  it('在原生 patch 前填齐隐形楼层骨架，保留加载哨兵 ref 和网格顺序', () => {
    const root = node('div', {}, [bone(), anchor(), floorBone()]);
    const adapted = adaptHomeRender(root);
    expect(adapted.children).toHaveLength(3);
    expect(adapted.children[1].props).toBe(root.children[1].props);
    expect(adapted.children[1].children[0].type).toBe(video);
    expect(adapted.children[2].type).toBe(video);
    expect(root.children[2].type).toBe(floor);
    expect(adapted.dynamicChildren).toBeNull();
    expect(adapted.patchFlag).toBe(-2);
  });
  it('ClientOnly 插槽仍由原生 Vue 调用，适配其返回值，不提前执行', () => {
    let calls = 0;
    const slot = Object.assign(() => { calls++; return [bone(), anchor()]; }, { _c: true, _d: true });
    const root = node({}, {}, { default: slot, _: 1, $stable: true });
    const adapted = adaptHomeRender(root);
    expect(calls).toBe(0); expect(adapted.children.default._c).toBe(true);
    expect(adapted.children._).toBe(2); expect(adapted.children.$stable).toBeUndefined();
    expect(adapted.children.default()[1].children[0].type).toBe(video);
    expect(calls).toBe(1);
  });
  it('命中卡片及其单卡 wrapper 一起从渲染数据删除，不留下空网格单元', () => {
    CONFIG.block.keywords.push('屏蔽'); rebuildRules();
    const root = node('div', {}, [node('div', { class: 'feed-card' }, [node(video, { info: { title: '屏蔽' } })]), node(video, { info: { title: '保留' } })]);
    expect(adaptHomeRender(root).children.map((x: any) => x.props.info.title)).toEqual(['保留']);
  });
  it('楼层卡的子视频本地去重过滤，展示项命中时使用保留项，不改原对象', () => {
    CONFIG.block.uids.push('100'); rebuildRules();
    const first = { title: '屏蔽', author: { mid: 100 } }, second = { title: '保留', author: { mid: 200 } };
    const info = { isFloor: true, list: [first, second], displayItem: first };
    const out = adaptHomeRender(node(floor, { info }));
    expect(out.props.info.list).toEqual([second]); expect(out.props.info.displayItem).toBe(second);
    expect(info.list).toEqual([first, second]);
  });
  it('暂停 / 审查模式保留原生卡片并使插槽更新生效', () => {
    const root = node('div', {}, [bone(), anchor()]);
    CONFIG.enabled = false; expect(adaptHomeRender(root).children[1].children[0].type).toBe(floor);
    CONFIG.enabled = true; CONFIG.reviewMode = true; expect(adaptHomeRender(root).children[1].children[0].type).toBe(floor);
  });
  it('屏蔽后开启审查，旧插槽闭包也必须恢复同一视频；关闭审查后再次隐藏', () => {
    CONFIG.block.keywords.push('屏蔽'); rebuildRules();
    const card = node(video, {info:{title:'屏蔽',bvid:'BVtest'}});
    const root = node({}, {}, {default:()=>[card],_:1,$stable:true});
    const adapted = adaptHomeRender(root);
    expect(adapted.children.default()).toEqual([]);
    CONFIG.reviewMode = true;
    expect(adapted.children.default()[0].props.info.bvid).toBe('BVtest');
    const reviewed = adaptHomeRender(root);
    expect(reviewed.children._).toBe(2);
    expect(reviewed.children.$stable).toBeUndefined();
    expect(reviewed.children.default()[0].props.info.bvid).toBe('BVtest');
    CONFIG.reviewMode = false;
    expect(reviewed.children.default()).toEqual([]);
  });
  it('刷新只替换原生推荐组件的 key，保留类型/props/ref，并在首次 render 前装上过滤', () => {
    const type={__name:'RecommendContainer_FloorAside'};let original=0,filter=0;
    const props={ref:'original',onVnodeBeforeMount:()=>{original++;}};
    const home={...node(type,props),component:{old:true},el:{old:true},ref:'vnode-ref'};
    const unrelated=node({__name:'Header'});
    const out=resetHomeComponentTree(node('div',{},[unrelated,home]),2,()=>{filter++;});
    expect(out.children[0]).toBe(unrelated);expect(out.children[1].type).toBe(type);expect(out.children[1].ref).toBe('vnode-ref');
    expect(out.children[1].key).toContain('bfb-home:2');expect(out.children[1].component).toBeNull();expect(home.component).toEqual({old:true});
    out.children[1].props.onVnodeBeforeMount(out.children[1]);expect(original).toBe(1);expect(filter).toBe(1);
  });
  it('父组件稳定插槽缓存不能复用上一推荐批次，不提前执行插槽', () => {
    let calls=0;const slot=Object.assign(()=>{calls++;return[node({__name:'RecommendContainer_Overseas'})];},{_c:true});
    const out=resetHomeComponentTree(node({}, {}, {default:slot,_:1,$stable:true}),3,()=>{});
    expect(calls).toBe(0);expect(out.children._).toBe(2);expect(out.children.default._c).toBe(true);
    expect(out.children.default()[0].key).toContain('bfb-home:3');expect(calls).toBe(1);
  });
});
