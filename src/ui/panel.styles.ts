// 设置面板样式：作为 import 的副作用注入（与 v0.0.5 一致——启动即注入，不等面板打开）。
  GM_addStyle(`
    .bfb-gutter-fix > *{margin-right:0 !important}
    /* 首页按断点用 nth-child 隐藏头部尾卡。审查时让完整视频序列参与原网格排版。 */
    .recommended-container_floor-aside > .container:has(.bfb-review) > .feed-card:has(.bili-video-card){display:block!important}
    .bfb-review{outline:2px solid #fb7299 !important;outline-offset:-2px;border-radius:8px;position:relative !important}
    .bfb-tag{position:absolute;top:6px;left:6px;z-index:9;display:flex;align-items:center;gap:6px;background:rgba(251,114,153,.95);color:#fff;border-radius:8px;padding:3px 6px;font-size:11px;font-family:system-ui,Arial;box-shadow:0 2px 6px rgba(0,0,0,.25)}
    .bfb-tag .rs{white-space:nowrap;max-width:160px;overflow:hidden;text-overflow:ellipsis}
    .bfb-tag button{border:none;border-radius:6px;background:#fff;color:#1b7a3d;font-size:11px;padding:2px 6px;cursor:pointer;white-space:nowrap}
    #bfb-badge{position:fixed;right:18px;bottom:18px;z-index:99999;background:#fb7299;color:#fff;border-radius:24px;padding:8px 14px;font-size:13px;cursor:grab;box-shadow:0 4px 14px rgba(0,0,0,.2);font-family:system-ui,Arial;user-select:none;touch-action:none}
    #bfb-badge.dragging{cursor:grabbing;transition:none}
    #bfb-badge.locked{left:auto!important;top:auto!important;right:18px!important;bottom:18px!important;width:max-content;max-width:calc(100vw - 36px);box-sizing:border-box;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer;touch-action:manipulation}
    /* BPX 常驻一个空举报容器；只有弹窗内容挂载且未被隐藏时才隐藏按钮。 */
    body:has(.bpx-player-dm-report-wrap:not([hidden],[aria-hidden="true"],[style*="display:none"],[style*="display: none"]) > :not([hidden],[aria-hidden="true"],[style*="display:none"],[style*="display: none"])) #bfb-badge{visibility:hidden!important;pointer-events:none}
    #bfb-badge.off{background:#999}
    #bfb-badge.warn{background:#e67e22}

    /* 只在脚本表面定义颜色，不影响站点原有主题。 */
    :is(#bfb-panel,#bfb-ctxmenu,#bfb-toasts,.bfb-modal-back){
      --bg:#f6f7fa;--paper:#fff;--soft:#f3f4f7;--hover:#ebedf2;--line:#e6e8ee;--edge:#d9dce4;
      --ink:#222634;--sub:#626979;--muted:#737988;--brand:#cf3566;--accent:#dc3a70;--on:#fff;--tint:#ffedf3;
      --danger:#bf3642;--danger-bg:#fff0f0;--success:#157650;--success-bg:#e6f7ef;--neutral:#768095;
      --glow:rgba(238,69,127,.16);--track:#b7bdca;
      color-scheme:light;color:var(--ink);font:14px/1.55 system-ui,"Microsoft YaHei UI","PingFang SC",sans-serif;
      font-variant-numeric:tabular-nums;text-align:left;letter-spacing:normal
    }
    @media(prefers-color-scheme:dark){
      :is(#bfb-panel,#bfb-ctxmenu,#bfb-toasts,.bfb-modal-back){
        --bg:#17191f;--paper:#21232b;--soft:#2a2d36;--hover:#343844;--line:#333640;--edge:#424754;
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
      width:clamp(690px,53vw,780px);max-width:100vw;overflow:hidden;background:var(--bg);border-left:1px solid var(--line);
      box-shadow:-14px 0 50px rgba(14,17,28,.19);overscroll-behavior:contain;visibility:hidden;transform:translateX(101%);
      transition:transform .21s cubic-bezier(.2,.8,.2,1),visibility 0s .21s;outline:0;isolation:isolate}
    #bfb-panel.open{visibility:visible;transform:none;transition-delay:0s}
    #bfb-panel .bfb-header{display:flex;align-items:center;gap:10px;flex:none;padding:15px 20px;background:var(--paper);border-bottom:1px solid var(--line)}
    #bfb-panel .brand-icon{display:grid;place-items:center;width:35px;height:35px;flex:none;border-radius:11px;background:var(--tint);color:var(--brand)}
    #bfb-panel .brand{font-size:16px;font-weight:700;letter-spacing:-.3px;line-height:1.2;overflow-wrap:anywhere}
    #bfb-panel .version,#bfb-panel .page-context{font-size:12px;padding:2px 7px;border-radius:6px;background:var(--soft);color:var(--sub);white-space:nowrap}
    #bfb-panel #bfb-check-update{margin-left:auto;white-space:nowrap;font-size:13px;padding:6px 10px;color:var(--sub);border-color:var(--line)}
    #bfb-panel .icon-btn{padding:5px;color:var(--sub);flex:none}
    #bfb-panel button:is(.icon-btn,#bfb-check-update):hover{color:var(--ink);background:var(--soft)}
    #bfb-panel #bfb-update-result{display:flex;align-items:center;gap:10px;padding:7px 20px;font-size:13px;background:var(--paper);border-bottom:1px solid var(--line)}
    #bfb-panel #bfb-update-result span{flex:1;min-width:0;overflow-wrap:anywhere}
    #bfb-panel #bfb-update-result button:not(.icon-btn){font-size:12px;color:var(--brand);padding:4px 7px;white-space:nowrap;background:var(--tint)}
    #bfb-panel #bfb-update-result[data-state=error]{color:var(--danger)}
    #bfb-panel a{color:var(--brand);text-decoration:none;font-size:inherit}
    #bfb-panel a:hover{text-decoration:underline}
    #bfb-panel #bfb-update-result a{white-space:nowrap;font-weight:600}
    #bfb-panel .bfb-workspace{display:grid;grid-template-columns:170px minmax(0,1fr);grid-template-rows:minmax(0,1fr);flex:1;min-height:0}
    #bfb-panel .bfb-side{display:flex;flex-direction:column;background:var(--paper);border-right:1px solid var(--line);min-width:0;min-height:0}
    #bfb-panel .bfb-finder{display:flex;align-items:center;gap:7px;position:relative;margin:18px 12px 8px;color:var(--muted);padding:0 9px;
      background:var(--soft);border-radius:9px;border:1px solid transparent;min-width:0}
    #bfb-panel .bfb-finder:focus-within{border-color:var(--accent);box-shadow:0 0 0 3px var(--glow);background:var(--paper)}
    #bfb-panel .bfb-finder input{flex:1;width:100%;height:35px;min-width:0;font-size:13px;color:var(--ink);padding:0;border:0;box-shadow:none;background:transparent;outline:none}
    #bfb-panel .bfb-finder button{padding:3px;margin-right:-4px}
    #bfb-panel .tabs{overflow-y:auto;overscroll-behavior:contain;padding:0 11px 14px;min-height:0}
    #bfb-panel .page-picker{display:none}
    #bfb-panel .nav-label{margin:18px 0 6px;padding:0 12px;font-size:11.5px;font-weight:600;color:var(--muted);letter-spacing:1px}
    #bfb-panel .tab{width:100%;justify-content:flex-start;text-align:left;color:var(--sub);font-size:14px;padding:9px 11px;gap:10px;margin:1px 0;white-space:nowrap}
    #bfb-panel .tab:hover{background:var(--soft);color:var(--ink)}
    #bfb-panel .tab.active{background:var(--tint);color:var(--brand);font-weight:650}
    #bfb-panel .bfb-content{padding:22px 22px 30px;min-width:0;overflow:auto;overscroll-behavior:contain;outline:0;overflow-anchor:none}
    #bfb-panel .page-head{display:flex;align-items:center;flex-wrap:wrap;gap:4px 10px;margin:0 1px 18px}
    #bfb-panel h2{font-size:21px;font-weight:700;line-height:1.4}
    #bfb-panel .page-context{border:1px solid var(--edge);background:transparent}
    #bfb-panel .page-head p{width:100%;font-size:13px;color:var(--sub)}
    #bfb-panel .bfb-group{display:none}
    #bfb-panel .bfb-group.active{display:block}
    #bfb-panel .bfb-results{border:1px solid var(--line);background:var(--paper);border-radius:13px;padding:6px}
    #bfb-panel .bfb-results button{width:100%;padding:12px 10px;gap:10px;text-align:left;color:var(--sub)}
    #bfb-panel .bfb-results button span{text-align:left;color:var(--ink);flex:1;font-size:14px}
    #bfb-panel .bfb-results button:hover{background:var(--soft)}
    #bfb-panel .bfb-results button:first-child{color:var(--brand);background:var(--tint)}
    #bfb-panel .bfb-results small{flex:none}
    #bfb-panel .found{outline:2px solid var(--accent);outline-offset:2px;border-radius:8px}
    #bfb-panel .sec{padding:16px 18px;border-radius:14px;border:1px solid var(--line);margin:0 0 14px;background:var(--paper);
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
    #bfb-panel .switch,#bfb-panel .sec>.switch:first-child,#bfb-panel .line-action{display:flex;justify-content:space-between;align-items:center;gap:14px;padding:11px 0;font-size:14px;font-weight:500;line-height:1.55}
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
      background:var(--paper);padding:8px 10px;color:var(--ink);font-size:13px;font-weight:400;width:100%;line-height:1.45
    }
    #bfb-panel :is(input:not([type=checkbox]),textarea,select):focus{border-color:var(--accent);box-shadow:0 0 0 3px var(--glow);outline:0}
    #bfb-panel .bfb-finder input:not([type=checkbox]),#bfb-panel .bfb-finder input:not([type=checkbox]):focus{background:none;border:none;box-shadow:none;padding:0}
    #bfb-panel input:disabled{color:var(--muted);background:var(--soft)}
    #bfb-panel :is(input,textarea)::placeholder{color:var(--muted);font-size:13px;opacity:1}
    #bfb-panel input:-webkit-autofill{-webkit-text-fill-color:var(--ink);box-shadow:0 0 0 1000px var(--paper) inset}
    #bfb-panel textarea{margin:10px 0 0;display:block;resize:vertical;min-height:75px}
    #bfb-panel .level-row input[type=number]{width:68px}
    #bfb-panel .pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
    #bfb-panel :is(.pair,.bfb-webdav-fields,label)>:is(input:not([type=checkbox]),select){display:block;margin-top:5px}
    #bfb-panel .numgrid{width:100%;border-collapse:collapse;table-layout:fixed;margin-top:12px;color:var(--ink);font-size:13px}
    #bfb-panel .numgrid th{font-weight:500;color:var(--sub);font-size:12px}
    #bfb-panel .numgrid :is(th,td){text-align:left;padding:4px 10px 4px 0}
    #bfb-panel .numgrid :is(th,td):last-child{padding-right:0}
    #bfb-panel .numgrid .u{font-size:12px;color:var(--sub)}
    #bfb-panel #bfb-range-notice,#bfb-panel [data-state=error]{color:var(--danger)}
    #bfb-panel [data-state=success]{color:var(--success)}
    #bfb-panel :is(.toolbar,.chip-bar,.row-actions,.list-tools){display:flex;gap:8px;align-items:center;flex-wrap:wrap}
    #bfb-panel .toolbar{margin-top:13px}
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
    #bfb-panel .bfb-webdav-fields{display:grid;gap:12px;margin-top:12px}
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

    #bfb-panel .field-head{display:flex;align-items:center;justify-content:flex-start;width:100%;gap:9px;padding:0;border:0;font-size:15px;text-align:left;font-weight:650}
    #bfb-panel .field-head:hover{color:var(--brand)}
    #bfb-panel .field-head .caret{margin-left:auto;color:var(--sub);transition:transform .15s}
    #bfb-panel .field-head[aria-expanded=true] .caret{transform:rotate(90deg)}
    #bfb-panel .field-head .cnt{font-size:12px;border-radius:8px;padding:1px 8px;background:var(--soft);color:var(--sub);font-weight:550}
    #bfb-panel .cnt:empty{display:none}
    #bfb-panel .field-body{margin-top:12px}
    #bfb-panel :is(.addrow,.chip-search){display:flex;gap:7px;min-width:0;align-items:stretch}
    #bfb-panel :is(.addrow,.chip-search) input{flex:1}
    #bfb-panel .list-tools{justify-content:space-between;margin-top:10px}
    #bfb-panel .list-tools:has(.chip-bar:empty){display:none}
    #bfb-panel .chip-search{flex:1 1 210px}
    #bfb-panel .chip-search input:not([type=checkbox]){padding:5px 10px}
    #bfb-panel .chip-bar{gap:5px}
    #bfb-panel .chips{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}
    #bfb-panel .chip{display:inline-flex;max-width:100%;gap:2px;padding:3px 5px 3px 10px;align-items:center;
      border-radius:8px;color:var(--ink);background:var(--soft);border:1px solid var(--line);font-size:13px;line-height:1.5}
    #bfb-panel .chip>span{min-width:0;overflow-wrap:anywhere}
    #bfb-panel .chip button{padding:2px 4px;flex:none;color:var(--sub);height:22px;font-size:11px}
    #bfb-panel .chip button:hover{background:var(--paper);color:var(--brand)}
    #bfb-panel .chip-toggle{margin-left:3px}
    #bfb-panel .chip.uidchip:before{content:"UID";color:var(--sub);font-size:10px;margin-right:4px;font-weight:600}
    #bfb-panel .chip.off>span{color:var(--muted);text-decoration:line-through}
    #bfb-panel .allow .chip:not(.off){color:var(--success);background:var(--success-bg)}
    #bfb-panel .chip[aria-pressed]{padding:5px 9px}
    #bfb-panel .chip[aria-pressed]:hover{border-color:var(--brand)}
    #bfb-panel .chip.sel[aria-pressed=true]{color:var(--brand);border-color:var(--brand);background:var(--tint)}
    #bfb-panel .chip.sel:after{content:"✓";font-weight:bold;margin-left:3px}
    #bfb-panel .bfb-pager{display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin:10px 0;font-size:12px;color:var(--sub)}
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
    #bfb-panel .metrics>div{padding:11px;background:var(--bg);border-radius:10px;font-size:12px;color:var(--sub)}
    #bfb-panel .metrics b{display:block;font-size:19px;margin-top:3px;color:var(--ink);line-height:1.3}
    #bfb-panel .metrics>div:first-child{background:var(--tint);color:var(--brand)}
    #bfb-panel .metrics>div:first-child b{color:inherit}
    #bfb-panel #bfb-log-tally{display:flex;align-items:center;flex-wrap:wrap;gap:6px 16px;margin:12px 0}
    #bfb-panel #bfb-log-tally b,#bfb-panel .rh-bar strong{color:var(--ink);font-weight:600}
    #bfb-panel .manage{font-size:13px}
    #bfb-panel .log-row{display:flex;align-items:center;gap:8px;border-bottom:1px solid var(--line);padding:10px 0}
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
    @media(max-height:720px){
      #bfb-panel .tab{padding-block:7px}
      #bfb-panel .nav-label{margin-top:10px}
      #bfb-panel .bfb-header{padding-block:10px}
      #bfb-panel .bfb-finder{margin-top:12px}
    }
    @media(max-width:710px){
      #bfb-panel{width:min(100vw,570px)}
      #bfb-panel .bfb-header{padding:12px 15px}
      #bfb-panel .bfb-workspace{display:flex;flex-direction:column}
      #bfb-panel .bfb-side{flex-direction:row;gap:10px;align-items:center;flex:none;padding:10px 14px;border:0;border-bottom:1px solid var(--line)}
      #bfb-panel .tabs{display:none}
      #bfb-panel select.page-picker{display:block;flex:0 1 45%;padding:6px 26px 6px 9px;height:37px;appearance:none;cursor:pointer;
        background-image:linear-gradient(45deg,transparent 49%,var(--sub) 50%),linear-gradient(135deg,var(--sub) 50%,transparent 51%);
        background-position:right 15px center,right 10px center;background-size:5px 5px;background-repeat:no-repeat}
      #bfb-panel .bfb-finder{flex:1;margin:0}
      #bfb-panel .bfb-content{flex:1;padding:16px 14px}
      #bfb-panel .sec{padding:15px}
      #bfb-panel .page-head{margin-bottom:14px}
      #bfb-panel h2{font-size:19px}
    }
    @media(max-width:480px){
      #bfb-panel .bfb-header{display:grid;grid-template-columns:auto minmax(0,1fr) auto auto;gap:0 8px;padding:10px 12px}
      #bfb-panel .brand-icon{grid-row:1/3;grid-column:1}
      #bfb-panel .brand{grid-area:1/2;font-size:14px}
      #bfb-panel .version{grid-area:2/2;justify-self:start;background:transparent;padding:0;font-size:11px}
      #bfb-panel #bfb-check-update{grid-area:1/3/3/4;font-size:12px;padding:6px}
      #bfb-panel #bfb-update-result{flex-wrap:wrap;gap:5px 10px;padding:9px 14px}
      #bfb-panel #bfb-update-result[data-state=available] span{flex:1 0 100%}
      #bfb-panel #bfb-update-result .icon-btn{margin-left:auto}
      #bfb-panel .x{grid-area:1/4/3/5}
      #bfb-panel .sec{padding:13px}
      #bfb-panel .bfb-content{padding:14px 10px}
      #bfb-panel .bfb-side{padding:9px 11px}
      #bfb-panel .metrics>div{padding:9px}
      #bfb-panel .metrics b{font-size:16px}
      #bfb-panel .toolbar{gap:7px}
      #bfb-panel button.act{font-size:12.5px;padding:7px 10px}
      #bfb-panel .bfb-webdav-fields .pair{grid-template-columns:1fr}
      #bfb-panel #bfb-log-list .log-row{align-items:stretch;flex-direction:column}
      #bfb-panel .bfb-pager{gap:5px}
      #bfb-panel .bfb-pager button{padding:4px 6px}
      #bfb-panel .snapshot small{font-size:11.5px}
    }
    @media(max-width:365px){
      #bfb-panel .brand-icon{display:none}
      #bfb-panel .brand,#bfb-panel .version{grid-column:1/3}
      #bfb-panel #bfb-check-update svg{display:none}
      #bfb-panel .metrics>div{padding:7px}
      #bfb-panel .metrics b{font-size:14px}
      #bfb-panel .bfb-pager>span{width:100%}
    }
    @media(prefers-reduced-motion:reduce){#bfb-panel,#bfb-panel *,#bfb-panel *::after{transition:none!important}}
  `);
