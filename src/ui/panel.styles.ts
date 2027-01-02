// 设置面板样式：作为 import 的副作用注入（与 v0.0.5 一致——启动即注入，不等面板打开）。
  GM_addStyle(`
    .bfb-gutter-fix > *{margin-right:0 !important}
    /* 首页按断点用 nth-child 隐藏头部尾卡。审查时让完整视频序列参与原网格排版。 */
    :where(.recommended-container_floor-aside > .container:has(.bfb-review)) > .feed-card:where(:has(.bili-video-card):not([data-bfb-replaced])){display:block!important}
    .bfb-review{outline:2px solid #fb7299 !important;outline-offset:-2px;border-radius:8px;position:relative !important}
    .bfb-review-slot{display:block!important;min-width:0}
    .bfb-review-slot>.bfb-review{display:block!important;visibility:visible!important;opacity:1!important}
    :is(#app,#i_cecream,body) [data-bfb-replaced]{display:none!important}
    .bfb-data-card .bfb-cover{position:relative;aspect-ratio:16/9;background:#30323a;border-radius:6px;overflow:hidden}
    .bfb-data-card .bfb-cover img{width:100%;height:100%;object-fit:cover}
    .bfb-data-card .bfb-cover span{position:absolute;bottom:6px;right:6px;color:#fff;background:#0009;font:500 13px/1.45 system-ui;padding:0 4px;border-radius:4px}
    .bfb-data-card strong{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:15px;line-height:1.45;margin:10px 4px 5px}
    .bfb-data-card>a:last-of-type{display:block;margin:0 4px 6px;font-size:13px;color:var(--text3,#888)}
    .bfb-tag{position:absolute;top:6px;left:6px;z-index:9;display:flex;align-items:center;gap:6px;max-width:calc(100% - 12px);box-sizing:border-box;background:#862044;color:#fff;border:1px solid #ff94b4;border-radius:7px;padding:3px 5px 3px 8px;font:600 12px/1.5 system-ui,sans-serif;box-shadow:0 2px 8px #0004}
    .bfb-tag .rs{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .bfb-tag button{border:none;border-radius:4px;background:#fff;color:#146041;font-size:12px;padding:2px 6px;cursor:pointer;white-space:nowrap}
    #bfb-badge{position:fixed;right:18px;bottom:18px;z-index:99999;background:#fb7299;color:#fff;border-radius:24px;padding:8px 14px;font-size:13px;cursor:grab;box-shadow:0 4px 14px rgba(0,0,0,.2);font-family:system-ui,Arial;user-select:none;touch-action:none}
    #bfb-badge.dragging{cursor:grabbing;transition:none}
    #bfb-badge.locked{left:auto!important;top:auto!important;right:18px!important;bottom:18px!important;width:max-content;max-width:calc(100vw - 36px);box-sizing:border-box;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer;touch-action:manipulation}
    /* BPX 常驻一个空举报容器；只有弹窗内容挂载且未被隐藏时才隐藏按钮。 */
    body:has(.bpx-player-dm-report-wrap:not([hidden],[aria-hidden="true"],[style*="display:none"],[style*="display: none"]) > :not([hidden],[aria-hidden="true"],[style*="display:none"],[style*="display: none"])) #bfb-badge{visibility:hidden!important;pointer-events:none}
    #bfb-badge.off{background:#999}
    #bfb-badge.warn{background:#e67e22}

    /* 只在脚本表面定义颜色，不影响站点原有主题。 */
    :is(#bfb-panel,#bfb-ctxmenu,#bfb-toasts,.bfb-modal-back){
      --bg:#eef1f6;--paper:#fff;--input:#f9fbfe;--soft:#eef1f6;--hover:#e3e8f1;--line:#dce1e9;--edge:#c2cad8;
      --blue:#195cb2;--teal:#067268;--violet:#7340b6;--amber:#995308;
      --ink:#222634;--sub:#626979;--muted:#737988;--brand:#cf3566;--accent:#dc3a70;--on:#fff;--tint:#ffedf3;
      --danger:#bf3642;--danger-bg:#fff0f0;--success:#157650;--success-bg:#e6f7ef;--neutral:#768095;
      --glow:rgba(238,69,127,.16);--track:#b7bdca;
      color-scheme:light;color:var(--ink);font:14px/1.55 system-ui,"Microsoft YaHei UI","PingFang SC",sans-serif;
      font-variant-numeric:tabular-nums;text-align:left;letter-spacing:normal
    }
    @media(prefers-color-scheme:dark){
      :is(#bfb-panel,#bfb-ctxmenu,#bfb-toasts,.bfb-modal-back){
        --bg:#101219;--paper:#1e222d;--input:#141822;--soft:#313746;--hover:#40485a;--line:#343b4b;--edge:#505a70;
        --blue:#8bc2ff;--teal:#66decb;--violet:#caabff;--amber:#ffc477;
        --ink:#eff1f7;--sub:#b5baca;--muted:#a2a9b9;--brand:#ff93b7;--accent:#ff88ad;--on:#351221;--tint:#422938;
        --danger:#ff989f;--danger-bg:#44272f;--success:#7cdfb4;--success-bg:#203c35;--neutral:#949db0;
        --track:#505664;color-scheme:dark
      }
    }
    :is(#bfb-panel,#bfb-ctxmenu,#bfb-toasts,.bfb-modal-back) *{box-sizing:border-box;font-family:inherit;letter-spacing:normal}
    :is(#bfb-panel,#bfb-ctxmenu,#bfb-toasts) :is(button,input,textarea,select),.bfb-modal-back :is(button,input){margin:0;font-size:inherit;color:inherit;line-height:1.45}
    :is(#bfb-panel,#bfb-ctxmenu,#bfb-toasts) button,.bfb-modal-back button{
      appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;min-width:0;
      border:1px solid transparent;background:none;color:var(--ink);border-radius:8px;
      font-size:13px;font-weight:500;cursor:pointer;padding:7px 12px;transition:background .14s,color .14s,border-color .14s
    }
    :is(#bfb-panel,#bfb-ctxmenu,#bfb-toasts,.bfb-modal-back) button:disabled{opacity:.52;cursor:default}
    :is(#bfb-panel,#bfb-ctxmenu,#bfb-toasts,.bfb-modal-back) :is(button,a,summary,input):focus-visible{outline:2px solid var(--brand);outline-offset:2px}
    :is(#bfb-panel,#bfb-ctxmenu,#bfb-toasts,.bfb-modal-back) .bfb-icon{flex:none;display:block;vertical-align:middle;pointer-events:none;stroke:currentColor;fill:none}
    #bfb-panel [hidden]{display:none!important}
    #bfb-panel :is(p,h2,h3,h4,fieldset){margin:0;padding:0;color:inherit;line-height:1.5}
    #bfb-panel fieldset{border:0;min-inline-size:0}
    #bfb-panel,#bfb-panel *{scrollbar-width:thin;scrollbar-color:var(--edge) transparent}
    #bfb-panel{box-sizing:border-box;position:fixed;inset:0 0 0 auto;z-index:100000;display:flex;flex-direction:column;
      width:400px;max-width:94vw;overflow:hidden;background:var(--bg);border-left:1px solid var(--line);
      box-shadow:-6px 0 25px rgba(14,17,28,.16);overscroll-behavior:contain;visibility:hidden;transform:translateX(101%);
      transition:transform .21s cubic-bezier(.2,.8,.2,1),visibility 0s .21s;outline:0;isolation:isolate}
    #bfb-panel.open{visibility:visible;transform:none;transition-delay:0s}
    #bfb-panel .bfb-header{display:flex;align-items:center;gap:5px;flex:none;padding:10px 10px 6px 14px;background:var(--paper)}
    #bfb-panel :is(.bfb-heading,.bfb-finder){display:flex;flex:1;gap:8px;align-items:center;min-width:0;height:36px}
    #bfb-panel .brand-icon{display:grid;place-items:center;width:34px;height:34px;flex:none;border-radius:10px;background:var(--tint);color:var(--brand)}
    #bfb-panel .brand{font-size:14.5px;font-weight:700;letter-spacing:-.2px;line-height:1.3;min-width:0;white-space:nowrap}
    #bfb-panel .brand small{display:flex;align-items:center;gap:7px;font-size:11.5px;line-height:1.4;font-weight:500;color:var(--muted);margin-top:1px}
    #bfb-panel .page-context:not(:empty)::before{content:"";display:inline-block;width:3px;height:3px;border-radius:50%;background:currentColor;margin:0 7px 3px 0}
    #bfb-panel #bfb-check-update{white-space:nowrap;flex:none;font-size:12px;padding:6px 8px;color:var(--sub);border-color:var(--line);gap:4px}
    #bfb-panel .icon-btn{padding:5px;color:var(--sub);flex:none}
    #bfb-panel .search-toggle{margin-left:auto}
    #bfb-panel button:is(.icon-btn,#bfb-check-update):hover{color:var(--ink);background:var(--soft)}
    #bfb-panel #bfb-update-result{display:flex;align-items:center;flex-wrap:wrap;gap:5px 10px;padding:7px 13px;font-size:13px;background:var(--paper);border-bottom:1px solid var(--line)}
    #bfb-panel #bfb-update-result span{flex:1;min-width:0;overflow-wrap:anywhere}
    #bfb-panel #bfb-update-result[data-state=available] span{flex:1 0 100%}
    #bfb-panel #bfb-update-result .icon-btn{margin-left:auto}
    #bfb-panel #bfb-update-result button:not(.icon-btn){font-size:12px;color:var(--brand);padding:4px 7px;white-space:nowrap;background:var(--tint)}
    #bfb-panel #bfb-update-result[data-state=error]{color:var(--danger)}
    #bfb-panel a{color:var(--brand);text-decoration:none;font-size:inherit}
    #bfb-panel a:hover{text-decoration:underline}
    #bfb-panel #bfb-update-result a{white-space:nowrap;font-weight:600}
    #bfb-panel .bfb-finder label{display:flex;flex:1;align-items:center;gap:7px;min-width:0;padding:0 10px;cursor:text;
      color:var(--muted);background:var(--soft);border-radius:9px;border:1px solid transparent}
    #bfb-panel .bfb-finder label:focus-within{border-color:var(--accent);box-shadow:0 0 0 3px var(--glow);background:var(--paper)}
    #bfb-panel .bfb-finder input{flex:1;height:33px;outline:none}
    #bfb-panel .cancel-search{padding:5px 4px;color:var(--brand);flex:none}
    #bfb-panel :is(.tabs,.tool-tabs){display:grid;grid-template-columns:repeat(6,minmax(0,1fr));align-items:center;flex:none}
    #bfb-panel .tabs{padding:1px 9px 9px;background:var(--paper);border-bottom:1px solid var(--line)}
    #bfb-panel .tab{position:relative;white-space:nowrap;color:var(--sub);font-size:13.5px;padding:6px 0;border:0}
    #bfb-panel .tab:hover{color:var(--ink);background:var(--soft)}
    #bfb-panel .tab.active{color:var(--brand);font-weight:650}
    #bfb-panel .tabs .tab.active{background:var(--accent);color:var(--on)}
    #bfb-panel .tool-tabs{padding:3px;margin:10px 11px 0;background:var(--soft);border-radius:10px}
    #bfb-panel .tool-tabs .tab{font-size:12.5px;padding:6px 0;border-radius:7px}
    #bfb-panel .tool-tabs .tab:hover{background:var(--hover)}
    #bfb-panel .tool-tabs .active,#bfb-panel .tool-tabs .active:hover{background:var(--paper);color:var(--brand);box-shadow:0 1px 4px #0002,inset 0 0 0 1px var(--accent)}
    #bfb-panel .bfb-content{flex:1;min-height:0;min-width:0;padding:11px 11px 18px;overflow:auto;overscroll-behavior:contain;outline:0;overflow-anchor:none}
    #bfb-panel .page-tip:not(:empty){margin:0 3px 9px;font-size:12.5px;color:var(--sub)}
    #bfb-panel .bfb-group{display:none}
    #bfb-panel .bfb-group.active{display:block}
    #bfb-panel .bfb-results{border:1px solid var(--line);background:var(--paper);border-radius:13px;padding:6px}
    #bfb-panel .bfb-results button{width:100%;padding:10px 8px;gap:8px;text-align:left;color:var(--sub)}
    #bfb-panel .bfb-results button span{text-align:left;color:var(--ink);flex:1;font-size:13px;overflow-wrap:anywhere}
    #bfb-panel .bfb-results button:hover{background:var(--soft)}
    #bfb-panel .bfb-results button:first-child{color:var(--brand);background:var(--tint)}
    #bfb-panel .bfb-results small{flex:none}
    #bfb-panel .found{outline:2px solid var(--accent);outline-offset:2px;border-radius:8px}
    #bfb-panel .sec{padding:13px 14px;border-radius:12px;border:1px solid var(--line);margin:0 0 10px;background:var(--paper);
      box-shadow:0 1px 3px rgba(20,24,50,.025);min-width:0;overflow-wrap:anywhere}
    #bfb-panel h3,#bfb-panel .sec>label:first-child{font-size:15px;font-weight:650;display:flex;align-items:center;justify-content:space-between;gap:8px}
    #bfb-panel h3{margin-bottom:8px}
    #bfb-panel h3:has(+.switch){margin-bottom:2px}
    #bfb-panel h4,#bfb-panel .preset-title{margin:14px 0 6px;color:var(--sub);font-size:13px;font-weight:600}
    #bfb-panel :is(.hint,.stat,.bfb-sub-status,.bfb-sub-url){font-size:12.5px;line-height:1.65;color:var(--sub);overflow-wrap:anywhere}
    #bfb-panel :is(.stat,.hint,.bfb-sub-url):not(:empty){margin-top:7px}
    #bfb-panel .empty{width:100%;padding:10px 0;color:var(--muted);font-size:12.5px;text-align:center}
    #bfb-panel code{background:var(--soft);padding:1px 4px;font:12px/1.55 ui-monospace,Consolas,monospace;border-radius:4px;overflow-wrap:anywhere}
    #bfb-panel small{display:block;color:var(--sub);font-size:12px;line-height:1.55;font-weight:400}
    #bfb-panel label{display:block;font-size:13px;font-weight:550;color:var(--ink);line-height:1.5}
    #bfb-panel .switch,#bfb-panel .sec>.switch:first-child,#bfb-panel .line-action{display:flex;justify-content:space-between;align-items:center;gap:11px;padding:9px 0;font-size:13.5px;font-weight:500;line-height:1.5}
    #bfb-panel .switch{cursor:pointer;user-select:none}
    #bfb-panel .switch:first-child,#bfb-panel .sec>.switch:first-child{padding-top:0}
    #bfb-panel .switch:last-child,#bfb-panel .line-action:last-child{padding-bottom:0}
    #bfb-panel .switch+.switch,#bfb-panel .line-action,#bfb-panel #bfb-api-body,#bfb-panel .level-row+.switch{border-top:1px solid var(--line)}
    #bfb-panel .line-action:not(.snapshot){margin-top:13px}
    #bfb-panel .switch small,#bfb-panel .line-action small{margin-top:3px}
    #bfb-panel .switch:has(input:disabled),#bfb-panel fieldset:disabled .switch{cursor:default;color:var(--muted)}
    #bfb-panel .switch input[type=checkbox]{appearance:none;-webkit-appearance:none;position:relative;display:block;border:none;flex:0 0 37px;
      padding:0;width:37px;height:21px;background:var(--track);border-radius:18px;cursor:pointer;transition:background .15s}
    #bfb-panel .switch input[type=checkbox]::after{content:"";position:absolute;left:3px;top:3px;width:15px;height:15px;
      background:white;border-radius:50%;box-shadow:0 1px 3px #0003;transition:transform .16s}
    #bfb-panel .switch input[type=checkbox]:checked{background:var(--accent)}
    #bfb-panel .switch input[type=checkbox]:checked::after{transform:translateX(16px)}
    #bfb-panel .switch input[type=checkbox]:disabled{opacity:.48;cursor:default}
    #bfb-panel .level-row{display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:6px 0 12px}
    #bfb-panel #bfb-api-body .switch{padding:11px 0}
    #bfb-panel :is(input:not([type=checkbox]),textarea,select){
      max-width:100%;min-width:0;box-sizing:border-box;border:1px solid var(--edge);border-radius:8px;
      background:var(--input);padding:8px 10px;color:var(--ink);font-size:13px;font-weight:400;width:100%;line-height:1.45
    }
    #bfb-panel :is(input:not([type=checkbox]),textarea,select):focus{border-color:var(--accent);box-shadow:0 0 0 3px var(--glow);outline:0}
    #bfb-panel .bfb-finder input:not([type=checkbox]),#bfb-panel .bfb-finder input:not([type=checkbox]):focus{background:none;border:none;box-shadow:none;padding:0}
    #bfb-panel input:disabled{color:var(--muted);background:var(--soft)}
    #bfb-panel :is(input,textarea)::placeholder{color:var(--muted);font-size:13px;opacity:1}
    #bfb-panel input:-webkit-autofill{-webkit-text-fill-color:var(--ink);box-shadow:0 0 0 1000px var(--paper) inset}
    #bfb-panel textarea{margin:10px 0 0;display:block;resize:vertical;min-height:75px}
    #bfb-panel .level-row input[type=number]{width:68px}
    #bfb-panel .pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
    #bfb-panel :is(.pair,.bfb-webdav-fields,label)>:is(input:not([type=checkbox]),select){display:block;margin-top:5px}
    #bfb-panel .bfb-finder label input[type=search]{margin:0}
    #bfb-panel .numgrid{width:100%;border-collapse:collapse;table-layout:fixed;margin-top:12px;color:var(--ink);font-size:13px}
    #bfb-panel .numgrid th{font-weight:500;color:var(--sub);font-size:12px}
    #bfb-panel .numgrid :is(th,td){text-align:left;padding:4px 10px 4px 0}
    #bfb-panel .numgrid :is(th,td):last-child{padding-right:0}
    #bfb-panel .numgrid .u{font-size:12px;color:var(--sub)}
    #bfb-panel #bfb-range-notice,#bfb-panel [data-state=error]{color:var(--danger)}
    #bfb-panel [data-state=success]{color:var(--success)}
    #bfb-panel :is(.toolbar,.chip-bar,.row-actions,.list-tools){display:flex;gap:8px;align-items:center;flex-wrap:wrap}
    #bfb-panel .toolbar{margin-top:11px;gap:7px}
    #bfb-panel button.act{font-size:12.5px;padding:7px 10px}
    #bfb-panel button.act,#bfb-panel .addrow button:not(.chip-search-x),#bfb-panel .chip-act.primary{
      background:var(--accent);color:var(--on);font-weight:600;border:1px solid transparent
    }
    #bfb-panel button:is(.act,.chip-act):hover:not(:disabled),#bfb-panel .addrow button:hover{filter:brightness(.95)}
    #bfb-panel button:is(.ghost,.chip-act,.chip-search-x,.log-pass,.log-blk,.log-undo),#bfb-panel .bfb-pager button{background:var(--soft);color:var(--ink);font-weight:500}
    #bfb-panel button:is(.ghost,.chip-act,.chip-search-x,.log-pass,.log-undo):hover:not(:disabled),#bfb-panel .bfb-pager button:hover:not(:disabled){background:var(--hover)}
    #bfb-panel button:is(.act.danger,.log-blk,.sub-del,.chip-act.primary){background:var(--danger-bg);color:var(--danger)}
    #bfb-panel button:is(.act.danger,.log-blk,.sub-del,.chip-act.primary):hover{border-color:var(--danger);background:var(--danger-bg)}
    #bfb-panel :is(.act,.chip-act,.log-pass,.log-undo,.log-blk){white-space:normal;text-align:center}
    #bfb-panel :is(h3 button.act,.chip-act,.log-pass,.log-blk,.log-undo,.bfb-pager button,.chip-search-x){font-size:12px;padding:5px 9px;border-radius:7px}
    #bfb-panel .line-action button{flex:none}
    #bfb-panel .snapshot strong{font-size:14px;font-weight:600}
    #bfb-panel .bfb-webdav-fields{display:grid;gap:9px;margin-top:10px}
    #bfb-panel :is([data-page=cloud],[data-page=backup]) .toolbar button.act{flex:1 1 auto;padding-inline:6px}
    #bfb-panel .bfb-webdav-fields+.hint+.switch{padding:15px 0 0}
    #bfb-panel .cloud-save{display:flex;align-items:center;gap:10px;justify-content:space-between;padding:0 2px;color:var(--sub);font-size:12px;line-height:1.6}
    #bfb-panel .cloud-save button{flex:none}
    #bfb-panel .cloud-save:has([data-state=pending]){position:sticky;bottom:0;padding:12px;background:var(--paper);border:1px solid var(--edge);border-radius:11px;box-shadow:0 5px 24px #0001}
    #bfb-panel .cloud-save:has([data-state=pending]) button{background:var(--accent);color:var(--on)}
    #bfb-panel details.help{margin-top:12px;font-size:12px}
    #bfb-panel summary{cursor:pointer;font-weight:550;line-height:1.6}
    #bfb-panel details.help summary{color:var(--sub)}
    #bfb-panel details summary:hover{color:var(--brand)}
    #bfb-panel details.maintenance summary{color:var(--danger);font-size:14px}

    #bfb-panel .field{--tone:var(--violet);padding:0;container-type:inline-size}
    #bfb-panel .field[data-kind=text]{--tone:var(--blue)}
    #bfb-panel .field[data-kind=user]{--tone:var(--teal)}
    #bfb-panel .field[data-kind=video]{--tone:var(--amber)}
    #bfb-panel .field.allow{--tone:var(--success)}
    #bfb-panel .field-head{display:flex;align-items:center;justify-content:flex-start;width:100%;gap:8px;padding:10px 12px;border:0;font-size:15px;text-align:left;font-weight:650;border-radius:11px;background:color-mix(in srgb,var(--tone) 9%,var(--paper))}
    #bfb-panel .field-head[aria-expanded=true]{border-radius:11px 11px 0 0;border-bottom:1px solid var(--line)}
    #bfb-panel .field-head:hover{color:var(--tone)}
    #bfb-panel .field-icon{display:grid;place-items:center;width:24px;height:24px;color:var(--tone);background:var(--paper);border-radius:7px}
    #bfb-panel .field-icon .bfb-icon{stroke-width:2.2}
    #bfb-panel .field-head .caret{margin-left:auto;color:var(--sub);transition:transform .15s}
    #bfb-panel .field-head[aria-expanded=true] .caret{transform:rotate(90deg)}
    #bfb-panel .field-head .cnt{font-size:12px;border-radius:12px;padding:1px 8px;background:var(--paper);color:var(--tone);font-weight:650}
    #bfb-panel .cnt:empty{display:none}
    #bfb-panel .field-body{padding:12px}
    #bfb-panel :is(.addrow,.chip-search){display:flex;gap:7px;min-width:0;align-items:stretch}
    #bfb-panel :is(.addrow,.chip-search) input{flex:1}
    #bfb-panel .list-tools{justify-content:space-between;margin-top:10px;border-top:1px solid var(--line);padding-top:10px}
    #bfb-panel .list-tools:has(.chip-bar:empty){display:none}
    #bfb-panel .chip-search{flex:1 1 152px}
    #bfb-panel .chip-search input:not([type=checkbox]){padding:5px 10px}
    #bfb-panel .chip-bar{gap:5px}
    #bfb-panel .chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
    #bfb-panel .chips:empty{display:none}
    #bfb-panel .chips :is(.wide,.empty){flex-basis:100%}
    #bfb-panel .chip{display:flex;flex:1 1 calc(50% - 3px);min-width:0;gap:1px;padding:3px 3px 3px 8px;align-items:center;text-align:left;
      border-radius:8px;color:var(--ink);background:color-mix(in srgb,var(--tone) 11%,var(--paper));border:1px solid color-mix(in srgb,var(--tone) 32%,var(--paper));font-size:13px;line-height:1.45}
    #bfb-panel .chip.regex{--tone:var(--violet)}
    #bfb-panel .chip .rule-value{flex:1;min-width:0;overflow-wrap:anywhere;margin-right:3px}
    #bfb-panel .chip .rule-badge{color:var(--tone);font-size:10px;font-weight:700;white-space:nowrap;margin-right:4px}
    #bfb-panel .chip.regex .rule-badge,#bfb-panel .chip.off .rule-badge{padding:1px 5px;font-size:11px;background:var(--paper);border-radius:5px}
    #bfb-panel .chip button{padding:0;flex:none;width:23px;height:24px;border:0;border-radius:5px;color:var(--sub)}
    #bfb-panel .chip button.chip-toggle{color:var(--tone)}
    #bfb-panel .chip-toggle .bfb-icon{stroke-width:2.8}
    #bfb-panel .chip button.chip-delete{color:var(--danger)}
    #bfb-panel .chip .chip-toggle:hover{color:var(--ink);background:var(--paper)}
    #bfb-panel .chip .chip-delete:hover{background:var(--danger-bg);box-shadow:inset 0 0 0 1px var(--danger)}
    #bfb-panel .chip.off{--tone:var(--sub);border:1px dashed var(--edge);background:var(--bg)}
    #bfb-panel .chip.off .rule-value{color:var(--muted);text-decoration:line-through}
    #bfb-panel .chip.off .chip-toggle{color:var(--success);background:var(--success-bg)}
    @container (max-width:325px){#bfb-panel .chip{flex-basis:100%}}
    #bfb-panel .chip[aria-pressed]{padding:5px 9px}
    #bfb-panel .chip[aria-pressed]:hover{border-color:var(--brand)}
    #bfb-panel .chip.sel[aria-pressed=true]{color:var(--brand);border-color:var(--brand);background:var(--tint)}
    #bfb-panel .chip.sel:after{content:"✓";font-weight:bold;margin-left:3px}
    #bfb-panel .bfb-pager{display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin:10px 0;font-size:12px;color:var(--sub)}
    #bfb-panel .bfb-pager button{padding:4px 6px}
    #bfb-panel .bfb-pager>span{margin-right:auto}
    #bfb-panel .bfb-pager label{display:inline-flex;align-items:center;gap:4px;font-size:12px;color:var(--sub)}
    #bfb-panel .bfb-pager input[type=number]{width:46px;margin:0;appearance:textfield;font-size:12px;padding:4px;text-align:center}
    #bfb-panel .bfb-pager input::-webkit-inner-spin-button{appearance:none}
    #bfb-panel .bfb-pager b{font-weight:500}
    #bfb-panel .bfb-sub-row{border:1px solid var(--line);border-radius:10px;padding:12px;margin-top:10px}
    #bfb-panel .bfb-sub-row .switch{flex-direction:row-reverse;padding:0}
    #bfb-panel .bfb-sub-row .chip-bar{margin-top:8px}
    #bfb-panel #bfb-presets .toolbar{gap:6px;margin-top:6px}
    #bfb-panel #bfb-presets button{font-size:12.5px;padding:6px 10px}
    #bfb-panel .metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
    #bfb-panel .metrics>div{padding:9px;background:var(--bg);border-radius:10px;font-size:12px;color:var(--sub)}
    #bfb-panel .metrics b{display:block;font-size:16px;margin-top:3px;color:var(--ink);line-height:1.3}
    #bfb-panel .metrics>div:first-child{background:var(--tint);color:var(--brand)}
    #bfb-panel .metrics>div:first-child b{color:inherit}
    #bfb-panel #bfb-log-tally{display:flex;align-items:center;flex-wrap:wrap;gap:6px 16px;margin:12px 0}
    #bfb-panel #bfb-log-tally b,#bfb-panel .rh-bar strong{color:var(--ink);font-weight:600}
    #bfb-panel .manage{font-size:13px}
    #bfb-panel .log-row{display:flex;flex-direction:column;gap:8px;border-bottom:1px solid var(--line);padding:10px 0}
    #bfb-panel .log-row:last-child{border-bottom:0;padding-bottom:0}
    #bfb-panel .log-tx{flex:1;min-width:0;overflow-wrap:anywhere;font-size:13px;line-height:1.65}
    #bfb-panel .log-tx small{margin-top:3px}
    #bfb-panel .log-link{color:inherit}
    #bfb-panel .log-link:hover,#bfb-panel .log-rs{color:var(--brand)}
    #bfb-panel .log-src{background:var(--soft);color:var(--sub);font-weight:500;font-size:11px;border-radius:5px;padding:1px 5px}
    #bfb-panel .row-actions{gap:5px;justify-content:flex-end}
    #bfb-panel .rh-bar{display:grid;grid-template-columns:minmax(0,1.5fr) 1fr 62px;align-items:center;gap:10px;margin-top:8px;font-size:13px}
    #bfb-panel .rh-bar span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    #bfb-panel .rh-bar i{background:var(--soft);height:6px;border-radius:6px}
    #bfb-panel .rh-bar b{display:block;height:100%;background:var(--accent);border-radius:6px}
    #bfb-panel .rh-bar strong{text-align:right}
    #bfb-panel .rh-items{font-size:13px;color:var(--sub);padding-top:6px}
    #bfb-panel .rh-items .log-tx{color:var(--ink)}
    #bfb-panel #bfb-wd-devices{margin-top:12px}
    #bfb-panel .bfb-webdav-fields label{min-width:0}
    #bfb-ctxmenu{position:fixed;z-index:100002;width:272px;max-width:calc(100vw - 16px);max-height:calc(100vh - 16px);
      border-radius:13px;background:var(--paper);border:1px solid var(--line);box-shadow:0 12px 40px #0003;padding:6px;overflow:auto;overscroll-behavior:contain}
    #bfb-ctxmenu .bfb-ctx-item{text-align:left;display:flex;width:100%;justify-content:flex-start;gap:10px;white-space:normal;
      padding:9px 11px;font-size:13px;line-height:1.5;overflow-wrap:anywhere}
    #bfb-ctxmenu .bfb-ctx-item:hover,#bfb-ctxmenu .bfb-ctx-item:focus-visible{color:var(--brand);background:var(--tint);outline:none}
    #bfb-ctxmenu .bfb-ctx-item.danger{color:var(--danger)}
    #bfb-ctxmenu .bfb-ctx-item.danger:hover{background:var(--danger-bg)}
    #bfb-ctxmenu .ctx-divider{margin:5px 8px;height:1px;background:var(--line)}
    #bfb-toasts{position:fixed;right:18px;bottom:70px;z-index:100001;display:flex;flex-direction:column;gap:8px;max-width:calc(100vw - 36px);pointer-events:none}
    #bfb-toasts .bfb-toast{pointer-events:auto;display:flex;align-items:center;gap:12px;max-width:350px;cursor:pointer;padding:12px 15px;line-height:1.55;font-size:13px;
      background:var(--paper);color:var(--ink);box-shadow:0 6px 28px rgba(10,14,25,.18);border-radius:11px;border:1px solid var(--line);border-left:4px solid var(--accent)}
    #bfb-toasts .bfb-toast-msg{flex:1;min-width:0;overflow-wrap:anywhere;max-height:36vh;overflow:auto}
    #bfb-toasts .success{border-left-color:var(--success)}
    #bfb-toasts .warn{border-left-color:#e39830}
    #bfb-toasts .error{border-left-color:var(--danger)}
    #bfb-toasts .bfb-toast-act{flex:none;background:var(--tint);color:var(--brand);padding:5px 10px}
    .bfb-modal-back{position:fixed;inset:0;z-index:100003;display:grid;place-items:center;background:rgba(12,15,23,.48);padding:14px;overflow:auto;overscroll-behavior:contain}
    .bfb-modal-back .bfb-modal{display:flex;flex-direction:column;background:var(--paper);border:1px solid var(--line);width:min(420px,90vw);border-radius:17px;padding:22px;box-shadow:0 12px 50px #0003}
    .bfb-modal-back .bfb-modal-title{font-weight:650;font-size:17px}
    .bfb-modal-back .danger .bfb-modal-title{color:var(--danger)}
    .bfb-modal-back .bfb-modal-msg{padding:12px 0 0;white-space:pre-line;font-size:14px;line-height:1.7;overflow-wrap:anywhere;color:var(--sub);max-height:52vh;overflow:auto}
    .bfb-modal-back .bfb-modal-btns{display:flex;justify-content:flex-end;gap:10px;margin-top:20px}
    .bfb-modal-back .bfb-modal-btn{color:var(--on);background:var(--accent);min-width:72px;padding:8px 15px}
    .bfb-modal-back .bfb-modal-btn.danger{color:white;background:#c53548}
    .bfb-modal-back .bfb-modal-btn.ghost{color:var(--ink);background:var(--soft)}
    .bfb-modal-back input.bfb-modal-input{background:var(--soft);border:1px solid var(--edge);color:var(--ink);border-radius:8px;padding:9px 11px;margin-top:10px}
    @media(max-width:410px){
      #bfb-panel .bfb-heading{gap:5px}
      #bfb-panel #bfb-check-update svg{display:none}
      #bfb-panel .bfb-header{padding-inline:10px 7px}
      #bfb-panel .bfb-content{padding-inline:8px}
      #bfb-panel .tool-tabs{margin-inline:8px}
      #bfb-panel .sec:not(.field){padding:12px}
      #bfb-panel .toolbar{gap:6px}
      #bfb-panel button.act{padding:7px 9px}
    }
    @media(max-width:375px){
      #bfb-panel .brand{font-size:13.5px}
      #bfb-panel .tabs{padding:0 4px 6px}
      #bfb-panel .tab{font-size:12.5px}
      #bfb-panel .tool-tabs .tab{font-size:12px}
      #bfb-panel .metrics>div{padding:7px}
      #bfb-panel .metrics b{font-size:14px}
      #bfb-panel .bfb-pager>span{width:100%}
      #bfb-panel .bfb-webdav-fields .pair{grid-template-columns:1fr}
      #bfb-panel [data-page=cloud] .toolbar button.act{padding-inline:4px}
      #bfb-panel .snapshot small{font-size:11.5px}
    }
    @media(max-width:315px){
      #bfb-panel .brand-icon{display:none}
      #bfb-panel .brand{white-space:normal;overflow-wrap:anywhere}
      #bfb-panel .tabs,#bfb-panel .tool-tabs{grid-template-columns:repeat(3,minmax(0,1fr))}
      #bfb-panel .tab{padding-block:5px}
    }
    @media(max-height:800px){
      #bfb-panel .bfb-header{padding-block:7px 3px}
      #bfb-panel .bfb-content{padding-block:9px 8px}
      #bfb-panel .tool-tabs{margin-top:8px}
      #bfb-panel [data-page=cloud] .sec{padding-block:11px;margin-bottom:8px}
      #bfb-panel .bfb-webdav-fields{margin-top:7px;gap:7px}
      #bfb-panel [data-page=cloud] details.help{margin-top:8px}
    }
    @media(max-height:490px){
      #bfb-panel .bfb-header{padding-block:4px}
      #bfb-panel .tab{padding-block:5px}
      #bfb-panel .tool-tabs{margin-top:5px}
      #bfb-panel .bfb-content{padding-top:6px}
    }
    @media(prefers-reduced-motion:reduce){#bfb-panel,#bfb-panel *,#bfb-panel *::after{transition:none!important}}
  `);
