// 只处理首页单卡外壳。空骨架在 .load-more-anchor 内，不参与收起。
const grid = ':where(body:has(>#bfb-badge:not(.off))) :is(.recommended-container_floor-aside,.recommended-container_overseas)>.container';
// 等待本脚本异步判定时会临时写 visibility，保留这种卡的原位。
const hidden = ':is(:empty,[hidden],[style*="display: none"],[style*="display:none"],:not([data-bfb-api]):is([style*="visibility: hidden"],[style*="visibility:hidden"]))';
export const homeReviewLayout = `
  /* 放宽原站头部的数量上限，保留其它工具的内联隐藏和 !important。 */
  ${grid}:has(.bfb-review,bfb-review-card)>.feed-card:has(.bili-video-card):not([hidden],[data-bfb-replaced]){display:block}
  :is(#app,#i_cecream,body) [data-bfb-replaced]{display:none!important}
  /* 其它脚本只移除或隐藏了唯一的内层时，自动收起空外壳。节点复用后自动失效。 */
  ${grid}>:is(.feed-card,.bili-feed-card):empty,
  ${grid}>:is(.feed-card,.bili-feed-card):has(>:is(.bili-video-card,.bili-feed-card):only-child${hidden}),
  ${grid}>.feed-card:has(>.bili-feed-card:only-child>.bili-video-card:only-child${hidden}){display:none!important}
`;

// 原生卡和隔离卡使用同一套命中标注。
export const reviewStyle = `
    .bfb-review{outline:2px solid #fb7299 !important;outline-offset:-2px;border-radius:8px;position:relative !important}
    .bfb-tag{position:absolute;top:6px;left:6px;z-index:9;display:flex;align-items:center;gap:6px;max-width:calc(100% - 12px);box-sizing:border-box;background:#862044;color:#fff;border:1px solid #ff94b4;border-radius:7px;padding:3px 5px 3px 8px;font:600 12px/1.5 system-ui,sans-serif;box-shadow:0 2px 8px #0004}
    .bfb-tag .rs{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .bfb-tag button{border:none;border-radius:4px;background:#fff;color:#146041;font-size:12px;padding:2px 6px;cursor:pointer;white-space:nowrap}
`;

// 仅在命中卡的原内容已不可用时挂到独立的 ShadowRoot，不向页面注入卡片布局样式。
export const isolatedReviewStyle = `
  :host{display:block;min-width:0}
  article{display:block;color:var(--text1,inherit);font-family:system-ui,sans-serif}
  a{display:block;text-decoration:none;color:inherit}
  a:hover{color:var(--brand_blue,#00aeec)}
  .bfb-cover{aspect-ratio:16/9;position:relative;background:var(--graph_bg_regular,#80808026);border-radius:8px;overflow:hidden}
  img{width:100%;height:100%;object-fit:cover}
  .bfb-cover span{position:absolute;bottom:6px;right:6px;color:#fff;background:#0009;font:500 13px/1.45 system-ui;padding:0 4px;border-radius:4px}
  strong{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;font-size:15px;font-weight:500;line-height:1.45;min-height:2.9em;margin:10px 6px 5px}
  article>a:last-of-type{margin:0 6px;padding-bottom:6px;font-size:13px;color:var(--text3,#888);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  ${reviewStyle}
`;
