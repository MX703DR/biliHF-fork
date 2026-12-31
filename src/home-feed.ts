// 首页原数组由 B 站管理。首屏、换一换、下滑都只保存判定所需的字段，
// 在 Vue 渲染时选择显示项。切换审查不重发请求，也不需要重建分页顺序。
import { normFeedItem } from './cardinfo';
import type { CardInfo } from './cardinfo';
import { capMapSet } from './util';

const metadata = new Map<string, CardInfo>();

export function rememberHomeItems(items: readonly unknown[]): void {
  for (const item of items) {
    const info = normFeedItem(item);
    if (!info?.bvid) continue;
    const previous = metadata.get(info.bvid);
    // 换一换可能再次推荐同一 BV，最新响应的数值优先，转换后的 head 只补缺失字段。
    const current = previous && compatible(info, previous) ? mergeHomeInfo(info, previous) : info;
    // 广告和直播是本次展示的属性，同一 BV 重新以普通稿件投放时不能继承旧标签。
    if (item && typeof item === 'object' && ('goto' in item || 'card_goto' in item)) {
      current.isAd = info.isAd;
      current.isLive = info.isLive;
    }
    capMapSet(metadata, info.bvid, current, 2000);
  }
}

// 重建规则会使旧判定失效。审查时仍需精确播放量、点赞数等 DOM 里没有的原始数据。
export function completeHomeInfo(info: CardInfo): CardInfo {
  const raw = info.bvid && metadata.get(info.bvid);
  if (!raw || !compatible(info, raw)) return info;
  return mergeHomeInfo(raw, info);
}

function compatible(a: CardInfo, b: CardInfo): boolean {
  return (!a.uid || !b.uid || a.uid === b.uid) && (!a.title || !b.title || a.title === b.title);
}

function mergeHomeInfo(primary: CardInfo, fallback: CardInfo): CardInfo {
  return {
    ...primary, title: primary.title || fallback.title, uid: primary.uid || fallback.uid,
    up: primary.up || fallback.up, partition: primary.partition || fallback.partition, link: primary.link || fallback.link,
    views: primary.views ?? fallback.views, likes: primary.likes ?? fallback.likes, duration: primary.duration ?? fallback.duration,
    isAd: primary.isAd || fallback.isAd, isLive: primary.isLive || fallback.isLive,
  };
}
