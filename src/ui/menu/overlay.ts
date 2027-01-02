// 右键和悬停共用一个固定浮层。菜单的开关不改变首页 DOM，也不会触发第三方卡片扫描。
const menuCSS = `
  #bfb-ctxmenu {
    --width:272px;
    position:absolute;left:clamp(8px,var(--x),100% - var(--width) - 8px);top:0;
    z-index:1;pointer-events:auto;box-sizing:border-box;
    /* 百分比相对菜单自身。长名字换行、窄窗口和贴边定位都由浏览器一次布局完成。 */
    transform:translateY(clamp(8px,var(--y),100vh - 100% - 8px));
    width:var(--width);max-width:calc(100% - 16px);max-height:calc(100% - 16px);
    padding:6px;overflow:auto;overscroll-behavior:contain;user-select:none;
    color:var(--ink);background:var(--paper);border:1px solid var(--line);border-radius:10px;box-shadow:0 6px 20px #0002;
  }
  .bfb-ctx-item {
    appearance:none;display:flex;align-items:center;box-sizing:border-box;gap:10px;cursor:pointer;
    width:100%;min-width:0;margin:0;padding:8px 11px;border:0;border-radius:5px;
    font:inherit;font-size:13px;font-weight:500;line-height:1.5;text-align:left;
    overflow-wrap:anywhere;white-space:normal;color:inherit;background:none
  }
  .bfb-icon{flex:none;display:block;color:var(--sub);pointer-events:none}
  .bfb-ctx-item:is([data-icon="userMinus"],[data-icon="video"],[data-icon="list"]) .bfb-icon{color:var(--blue)}
  .bfb-ctx-item[data-icon="black"] .bfb-icon{color:var(--danger)}
  .bfb-ctx-item:is(:hover,:focus-visible){background:var(--soft)}
  .bfb-ctx-item:focus-visible{outline:1px solid var(--sub);outline-offset:-1px}
  .ctx-divider{margin:5px 8px;height:1px;background:var(--line)}
`;

export let overlayHost: HTMLElement | null = null;
let overlayRoot: ShadowRoot | null = null;
export function getOverlayRoot(): ShadowRoot {
  if (overlayRoot) {
    if (!overlayRoot.host.isConnected) document.documentElement.appendChild(overlayRoot.host);
    return overlayRoot;
  }
  const host = document.createElement('div');
  host.id = 'bfb-overlay-host';
  host.style.cssText = 'position:fixed;inset:0;z-index:100002;pointer-events:none;contain:strict';
  const root = host.attachShadow({ mode: 'open' });
  const st = document.createElement('style');
  st.textContent = menuCSS +
    '.blk{position:fixed;pointer-events:auto;background:rgba(251,114,153,.95);color:#fff;border-radius:8px;padding:4px 10px;font-size:12px;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.28);font-family:system-ui,Arial;user-select:none;display:none}' +
    '.blk:hover{background:#fb7299}' +
    '.hidev{position:fixed;pointer-events:auto;background:rgba(45,45,52,.92);color:#fff;border-radius:8px;padding:4px 10px;font-size:12px;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.28);font-family:system-ui,Arial;user-select:none;display:none}' +
    '.hidev:hover{background:#2d2d34}';
  root.appendChild(st);
  (document.documentElement || document.body).appendChild(host);
  overlayHost = host;
  overlayRoot = root;
  return root;
}
