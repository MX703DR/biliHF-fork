// 首页原生楼层骨架/加载哨兵不是视频数组的一部分。适配原生渲染模型，在 Vue patch 之前
// 移除命中项、把隐形楼层占位换成同页的原生视频骨架；不改卡片 UI、不补拉推荐。
import { CONFIG } from './config';
import { normFeedItem } from './cardinfo';
import { sourceVerdict } from './video-filter';
import { recordHomeBlock, resetHomeCounts } from './stats';
import { logErr } from './logging';
import { isBilibiliHome } from './page';
import { pruneHomeReview, rememberHomeReviewBatch, type ReviewBatch } from './home-review';
import { completeHomeInfo } from './home-feed';
import { health } from './health';

const NAMES = new Set(['RecommendContainer_FloorAside', 'RecommendContainer_Overseas']);
const CARD_NAMES = new Set(['FeedCard', 'BiliVideoCard', 'BiliLiveCard']);
// 首页 FeedCard 使用 <script setup> 的 __name，内层 BiliVideoCard 使用 name。
const componentName = (type: any): string | undefined => type?.__name || type?.name;
const adapters = new Set<any>();
const owners = new Map<any, { generation: number }>();
let nativeVideoTemplate: any;
const hasClass = (node: any, name: string) => typeof node?.props?.class === 'string' && node.props.class.split(/\s+/).includes(name);
// Vue 模板里的裸 Boolean 属性在 VNode 中是空字符串，不能按 truthy 判断。
const isSkeleton = (props: any) => props?.skeleton === true || props?.skeleton === '';
const cloneChildren = (node: any, children: any) => ({ ...node, children, dynamicChildren: null, patchFlag: -2 });

// 未改动的分支保留 Vue 的 block 优化。只有第一次删项/替换才复制前缀。
function mapChildren(nodes: any[], visit: (node: any) => any): any[] {
  let changed: any[] | undefined;
  for (let i = 0; i < nodes.length; i++) {
    const child = visit(nodes[i]);
    if (!changed && child !== nodes[i]) changed = nodes.slice(0, i);
    if (changed && child !== null) changed.push(child);
  }
  return changed || nodes;
}

const emptyContent = (child: any): boolean => child == null ||
  (Array.isArray(child) && child.every(emptyContent)) ||
  child.type === Symbol.for('v-cmt') ||
  (child.type === Symbol.for('v-fgt') && Array.isArray(child.children) && child.children.every(emptyContent));

function blocked(item: any, batch?: ReviewBatch): boolean {
  // Vue 可能继续调用上一轮保存的插槽闭包，必须按调用时的模式判定。
  if (!CONFIG.enabled || (CONFIG.reviewMode && !batch)) return false;
  const normalized = normFeedItem(item);
  if (!normalized) return false;
  const info = completeHomeInfo(normalized);
  if (batch && info.bvid) batch.order.push(info.bvid);
  const v = sourceVerdict(info);
  if (!v?.reason) return false;
  if (batch && info.bvid) batch.hits.push({ info: v.info, cover: item.pic || item.cover });
  if (CONFIG.reviewMode) return false;
  health.homeGridFiltered = true;
  recordHomeBlock(v.reason, v.info, 'NET');
  return true;
}

/** 保留哨兵的 DOM、ref 和 IntersectionObserver，不能直接删除它或把它挪到网格之外。 */
export function adaptHomeRender(tree: any, videoTemplate?: any, onBatch?: (batch: ReviewBatch) => void): any {
  let template = videoTemplate;
  const floorTypes = new Set<any>();
  const discover = (node: any) => {
    if (Array.isArray(node)) { node.forEach(discover); return; }
    if (!node || typeof node !== 'object') return;
    if (componentName(node.type) === 'BiliVideoCard') template ||= node;
    if (node.props?.info?.isFloor) floorTypes.add(node.type);
    if (hasClass(node, 'load-more-anchor') && Array.isArray(node.children)) {
      for (const ch of node.children) if (isSkeleton(ch?.props) && ch.type && typeof ch.type === 'object') floorTypes.add(ch.type);
    }
    if (Array.isArray(node.children)) node.children.forEach(discover);
  };
  // 每棵树只预扫一次，延迟执行的插槽各自预扫，避免每层 children 重走整个子树。
  let batch: ReviewBatch | undefined;
  const adapt = (root: any) => {
    // 每个延迟插槽独立记录实际参与排版的稿件。接口池包含未展示的备选，不能用它推断位置。
    batch = onBatch && CONFIG.enabled ? { order: [], hits: [] } : undefined;
    if (CONFIG.enabled && !CONFIG.reviewMode) discover(root);
    const result = visit(root);
    if (batch?.hits.length) onBatch?.(batch);
    batch = undefined;
    return result;
  };
  const visit = (node: any): any => {
    if (Array.isArray(node)) return mapChildren(node, visit);
    if (!node || typeof node !== 'object' || !node.__v_isVNode) return node;
    const p = node.props;
    if (CONFIG.enabled && !CONFIG.reviewMode && isSkeleton(p) && template && node.type !== template.type && floorTypes.has(node.type)) {
      return { ...template, key: node.key, props: { skeleton: true, animation: p.animation },
        scopeId: node.scopeId, slotScopeIds: node.slotScopeIds,
        ref: null, el: null, component: null, children: null, dynamicChildren: null, patchFlag: -2 };
    }
    let out = node;
    if (CONFIG.enabled && !CONFIG.reviewMode && p?.info?.isFloor && Array.isArray(p.info.list)) {
      const list = p.info.list.filter((item: any) => !blocked(item));
      if (!list.length) return null;
      if (list.length !== p.info.list.length) out = { ...node, props: { ...p, info: { ...p.info, list,
        displayItem: list.includes(p.info.displayItem) ? p.info.displayItem : list[0] } }, dynamicChildren: null, patchFlag: -2 };
    } else if (p?.info && !isSkeleton(p) && CARD_NAMES.has(componentName(node.type) || '') && blocked(p.info, batch)) return null;
    if (Array.isArray(out.children)) {
      const children = visit(out.children);
      if (children === out.children) return out;
      // v-if 留下的注释/空 Fragment 不占格，但它们外层的 feed-card 会占格。
      if ((hasClass(out, 'feed-card') || hasClass(out, 'bili-feed-card')) && children.every(emptyContent)) return null;
      out = cloneChildren(out, children);
    } else if (out.children && typeof out.children === 'object') {
      // ClientOnly 的默认插槽稍后才执行，须在插槽返回 VNode 后、原生 patch 前适配。
      const slots = { ...out.children };
      for (const key of Object.keys(slots)) if (typeof slots[key] === 'function') {
        const original = slots[key];
        const wrapped = (...args: any[]) => adapt(original(...args));
        Object.assign(wrapped, original);
        slots[key] = wrapped;
      }
      // 原生编译插槽标为 STABLE(1)，Vue 会沿用旧函数；适配后的插槽必须标为 DYNAMIC(2)。
      slots._ = 2;
      delete slots.$stable;
      out = cloneChildren(out, slots);
    }
    return out;
  };
  return adapt(tree);
}

/** 只为原生推荐组件换 key，卸载旧分页闭包、重建原站哨兵，不复制 UI 或 API。 */
export function resetHomeComponentTree(tree: any, generation: number, beforeMount: (node: any) => void): any {
  if (Array.isArray(tree)) return mapChildren(tree, node => resetHomeComponentTree(node, generation, beforeMount));
  if (!tree || typeof tree !== 'object' || !tree.__v_isVNode) return tree;
  if (NAMES.has(componentName(tree.type) || '')) {
    const original = tree.props?.onVnodeBeforeMount;
    return { ...tree, key: `bfb-home:${generation}:${String(tree.key ?? componentName(tree.type))}`,
      props: { ...tree.props, onVnodeBeforeMount: (node: any, ...args: any[]) => {
        if (Array.isArray(original)) original.forEach(fn => fn(node, ...args)); else original?.(node, ...args);
        beforeMount(node);
      } }, el: null, component: null, dynamicChildren: null, patchFlag: -2 };
  }
  if (Array.isArray(tree.children)) {
    const children = resetHomeComponentTree(tree.children, generation, beforeMount);
    return children === tree.children ? tree : cloneChildren(tree, children);
  }
  if (tree.children && typeof tree.children === 'object') {
    const slots = { ...tree.children };
    for (const key of Object.keys(slots)) if (typeof slots[key] === 'function') {
      const original = slots[key];
      slots[key] = Object.assign((...args: any[]) => resetHomeComponentTree(original(...args), generation, beforeMount), original);
    }
    slots._ = 2; delete slots.$stable;
    return cloneChildren(tree, slots);
  }
  return tree;
}

function attachRender(instance: any): void {
  if (!instance || adapters.has(instance) || typeof instance.render !== 'function') return;
  const original = instance.render;
  const onBatch = (batch: ReviewBatch) => queueMicrotask(() => {
    if (instance.isUnmounted) return;
    const root = instance.subTree?.el;
    if (!(root instanceof HTMLElement)) return;
    const grid = root.matches('.container') ? root : root.querySelector<HTMLElement>(':scope > .container');
    if (grid?.isConnected) rememberHomeReviewBatch(grid, batch);
  });
  instance.render = function (this: any, ...args: any[]) {
    const tree = original.apply(this, args);
    try { return adaptHomeRender(tree, nativeVideoTemplate, onBatch); } catch (e) { logErr('首页渲染适配', e); return tree; }
  };
  adapters.add(instance);
}

function attachOwner(parent: any): void {
  if (!parent || owners.has(parent) || typeof parent.render !== 'function' || typeof parent.proxy?.$forceUpdate !== 'function') return;
  const state = { generation: 0 }; const original = parent.render;
  parent.render = function (this: any, ...args: any[]) {
    const tree = original.apply(this, args);
    return state.generation ? resetHomeComponentTree(tree, state.generation, node => attachRender(node.component)) : tree;
  };
  owners.set(parent, state);
}

export function canResetHomeFeedView(): boolean { return [...owners.keys()].some(parent => !parent.isUnmounted); }

export async function resetHomeFeedView(): Promise<void> {
  resetHomeCounts();
  const updates: Promise<unknown>[] = [];
  for (const [parent, state] of owners) {
    if (parent.isUnmounted) { owners.delete(parent); continue; }
    state.generation++; parent.proxy.$forceUpdate(); updates.push(parent.proxy.$nextTick());
  }
  await Promise.all(updates);
  if (updates.length) pruneHomeReview();
  for (const instance of adapters) if (instance.isUnmounted) adapters.delete(instance);
}

function attach(app: any): void {
  let videoTemplate: any;
  const instances: any[] = [];
  const seen = new Set<any>();
  const walk = (node: any) => {
    if (!node || typeof node !== 'object' || seen.has(node)) return;
    seen.add(node);
    if (componentName(node.type) === 'BiliVideoCard') videoTemplate ||= node;
    if (node.component) {
      if (NAMES.has(componentName(node.component.type) || '')) instances.push(node.component);
      walk(node.component.subTree);
    }
    if (Array.isArray(node.children)) node.children.forEach(walk);
  };
  walk(app?._container?._vnode);
  // 只保留创建骨架需要的组件类型，避免换一换后仍引用首张卡的组件树和 DOM。
  if (videoTemplate) nativeVideoTemplate = {
    __v_isVNode: true, __v_skip: true, type: videoTemplate.type, shapeFlag: videoTemplate.shapeFlag,
    ctx: null, dirs: null, transition: null, suspense: null, anchor: null, appContext: null,
  };
  for (const instance of instances) {
    attachOwner(instance.parent); attachRender(instance);
    instance.proxy?.$forceUpdate?.();
  }
}

export function refreshHomeGrid(): void {
  for (const instance of adapters) {
    if (instance.isUnmounted) adapters.delete(instance);
    else instance.proxy?.$forceUpdate?.();
  }
}

/** 捕捉 Vue 在 root 上发布 app 的同一个微任务；安装后立即重绘，避免 250ms DOM 轮询。 */
export function installHomeGrid(): void {
  if (!isBilibiliHome()) return;
  const watched = new WeakSet<Element>();
  const observer = new MutationObserver(() => inspect());
  const connect = (app: any) => {
    attach(app);
    if (adapters.size) observer.disconnect();
  };
  const inspect = () => {
    for (const root of document.querySelectorAll('#app, #i_cecream')) {
      if (watched.has(root)) continue;
      watched.add(root);
      const r = root as any;
      if (r.__vue_app__) { connect(r.__vue_app__); continue; }
      const d = Object.getOwnPropertyDescriptor(r, '__vue_app__');
      if (d && (!d.configurable || d.get || d.set)) continue;
      let app: any;
      Object.defineProperty(r, '__vue_app__', { configurable: true, enumerable: true, get: () => app,
        set: (value) => { app = value; try { connect(value); } catch (e) { logErr('首页组件发现', e); } } });
    }
  };
  observer.observe(document, { childList: true, subtree: true });
  inspect();
  setTimeout(() => observer.disconnect(), 15000);
}
