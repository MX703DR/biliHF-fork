// ==UserScript==
// @name         biliHF-fork
// @name:zh-CN   biliHF-fork
// @name:en      biliHF-fork
// @namespace    https://github.com/MX703DR/biliHF-fork
// @version      1.5.4
// @description  B站(bilibili/哔哩哔哩)推荐流净化与屏蔽脚本：屏蔽黑流量、引战视频、商业广告与不想看的 UP 主。支持按 标签/UP主/UID/关键词(可正则)/分区/时长/播放量/BV 精准过滤；覆盖首页/热门/排行榜/搜索/播放页/动态/评论区；白名单优先防误伤；右键一键屏蔽/拉黑(同步账号黑名单)；内置预置关键词库与规则订阅。
// @description:en  Clean up & block the bilibili recommendation feed: hide clickbait, flame-bait, ads and unwanted UP owners. Filter by tag/UP/UID/keyword(regex)/category/duration/views/BV across home, popular, ranking, search, video, dynamic pages and comments; whitelist priority; one-click block synced to the account blacklist; preset keyword library and rule subscriptions.
// @author       gendu-amd
// @match        https://www.bilibili.com/*
// @match        https://search.bilibili.com/*
// @match        https://t.bilibili.com/*
// @match        https://space.bilibili.com/*
// @updateURL    https://raw.githubusercontent.com/MX703DR/biliHF-fork/main/biliHoyoFairy.user.js
// @downloadURL  https://raw.githubusercontent.com/MX703DR/biliHF-fork/main/biliHoyoFairy.user.js
// @connect      api.bilibili.com
// @connect      dav.jianguoyun.com
// @connect      raw.githubusercontent.com
// @connect      cdn.jsdelivr.net
// @connect      gitee.com
// @connect      *
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_addValueChangeListener
// @grant        GM_deleteValue
// @grant        GM_addStyle
// @grant        GM_xmlhttpRequest
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// @run-at       document-start
// @license      MIT
// ==/UserScript==

"use strict";
(() => {
  // src/meta.js
  var version = "1.5.4";
  var scriptName = "biliHF-fork";
  var updateURL = "https://raw.githubusercontent.com/MX703DR/biliHF-fork/main/biliHoyoFairy.user.js";

  // src/constants.ts
  var VERSION = typeof GM_info !== "undefined" && GM_info.script && GM_info.script.version || version;
  var STORE_KEY = "bfb_config_v2";
  var STORE_BACKUP_KEY = "bfb_config_corrupt_backup";
  var STATS_KEY = "bfb_stats_v1";
  var BACKUP_KEY = "bfb_backups_v1";
  var BACKUP_MAX = 5;
  var SHRINK_ALERT_MIN = 5;
  var SCHEMA_VERSION = 1;
  var SUB_STORE_KEY = "bfb_subs_v1";
  var WEBDAV_SETTINGS_KEY = "bfb_webdav_v1";
  var METADATA_KEY = "bfb_metadata_v1";
  var REQUEST_BUDGET_KEY = "bfb_request_budget_v1";
  var BADGE_POSITION_KEY = "bfb_badge_position_v1";
  var BLACKLIST_MANAGE_URL = "https://account.bilibili.com/account/blacklist";
  var ATTR_API = "data-bfb-api";
  var ATTR_BLOCKED = "data-bfb-blocked";
  var PROCESSED = "data-bfb-done";
  var COMMENT_BOTS = /* @__PURE__ */ new Set([
    "机器工具人",
    "有趣的程序员",
    "AI视频小助理",
    "AI视频小助理总结一下",
    "AI笔记侠",
    "AI视频助手",
    "哔哩哔理点赞姬",
    "课代表猫",
    "AI课代表呀",
    "木几萌Moe",
    "星崽丨StarZai",
    "AI沈阳美食家",
    "AI头脑风暴",
    "GPT_5",
    "Juice_AI",
    "AI全文总结",
    "AI视频总结",
    "AI总结视频",
    "AI工具集",
    "Ai的评论",
    "AI识片酱",
    "AI知识总结",
    "AI小精灵呀",
    "AI课程教学",
    "Ai好记",
    "MilkyAi",
    "视频AI问答助手"
  ]);
  var COMMENT_AD_RE = /(bili2233\.cn|b23\.tv)\/(mall-|cm-)|领券|gaoneng\.bilibili\.com/i;
  var UNSAFE_KEYS = /* @__PURE__ */ new Set(["__proto__", "constructor", "prototype"]);
  var BLOCKED_LOG_MAX = 300;
  var SAVE_DEBOUNCE_MS = 1200;
  var SYNC_COALESCE_MS = 300;
  var STARTUP_SUMMARY_MS = 3500;
  var GUTTER_RECALC_MS = 200;
  var LIST_SEARCH_MIN = 8;
  var CHIP_RENDER_MAX = 18;
  var NAME_RESOLVE_MAX = 20;
  var RISK_CODES = /* @__PURE__ */ new Set([-352, -412, -509, -799]);

  // src/selectors.ts
  var VIDEO_CARD_SELECTORS = [
    "div.bili-video-card",
    // 首页 / 分区 / 搜索
    "div.video-page-card-small",
    // 播放页右侧推荐
    "li.bili-rank-list-video__item",
    // 分区右侧热门
    "div.video-card",
    // 综合热门 / 每周必看 / 入站必刷
    "li.rank-item",
    // 排行榜
    "div.video-card-reco",
    "div.video-card-common",
    "div.bili-dyn-list__item",
    // 动态信息流与个人空间动态（t / space.bilibili.com）
    "div.floor-card.single-card"
    // 首页信息流里的「直播推荐」单卡（链向 live.bilibili.com）
  ];
  var DYNAMIC_CARD_SELECTOR = "div.bili-dyn-list__item";
  var DYNAMIC_ITEM_SELECTOR = ".bili-dyn-item";
  var DYNAMIC_AUTHOR_SELECTOR = ".bili-dyn-item__header";
  var DYNAMIC_TEXT_SELECTOR = ".bili-dyn-content .bili-rich-text__content, .bili-dyn-content__orig__desc, .bili-dyn-card-video__title, .dyn-card-opus__title, .dyn-card-opus__summary";
  var VIDEO_PAGE_UP_BOX = ".up-info-container, .membersinfo-upcard, .up-detail, .video-info-container";
  var VIDEO_PAGE_UP_NAME = ".up-name, .up-name__text";
  var PAGE_HEADER_SELECTOR = ".bili-header, #biliMainHeader, #bili-header-container";
  var CELL_CONTAINERS = [
    "div.feed-card",
    // 首页信息流网格项（.container 的直接子元素，必须优先）
    "div.floor-single-card",
    // 首页「直播推荐」单卡的带宽高占位外层，只隐内层会留黑框
    "div.bili-feed-card",
    // 兜底：无外层 .feed-card 的场景（旧版式/其它信息流）
    "div.video-card-container"
    // BewlyCat 的网格项（内层才是 .video-card）；不登记会留空洞
  ];
  var UNSAFE_HIDE_CONTAINERS = ".container, .feed2, .bili-feed4, #i_cecream, #app, .bili-header";
  var SWIPE_BANNER = ".recommended-swipe";
  var HOME_RECOMMEND_CONTAINER = ".recommended-container_floor-aside";
  var SEARCH_VIDEO_CONTAINER = ".video-list";
  var HOME_ROLL_BUTTON = ".roll-btn";
  var HOME_FULL_REFRESH = ".flexible-roll-btn-inner";
  var CARD_TITLE_SELECTORS = [
    ".bili-video-card__info--tit",
    ".video-name",
    "h3[title]",
    ".title",
    ".bili-dyn-card-video__title",
    // 动态内视频标题
    ".dyn-card-opus__title",
    // 动态专栏/图文标题
    ".bili-dyn-content__orig__desc",
    // 动态正文（文字动态，便于关键词命中）
    ".video-card-title"
    // BewlyCat 卡片标题
  ];
  var CARD_UP_SELECTORS = [
    ".bili-video-card__info--author",
    ".up-name__text",
    ".up-name",
    ".bili-video-card__info--owner span",
    ".upname .name",
    ".bili-dyn-title__text",
    // 动态发布者
    ".channel-name"
    // BewlyCat 的 UP 名（其作者链接仍是 //space.bilibili.com/{mid}，UID 照常抠得到）
  ];
  var CARD_PARTITION_SELECTORS = [".bili-video-card__info--tag", ".rcmd-tag"];
  var CARD_DURATION_SELECTORS = [
    ".bili-video-card__stats__duration",
    ".duration",
    ".bili-dyn-card-video__duration",
    ".video-card-cover-stats__item--duration"
    // BewlyCat
  ];
  var CARD_VIEWS_SELECTORS = [
    ".bili-video-card__stats--item",
    ".play-text",
    ".cover-stat-view .video-card-cover-stats__value"
    // BewlyCat
  ];
  var CARD_LIKES_SELECTORS = [".cover-stat-like .video-card-cover-stats__value"];
  var CARD_MID_ATTR_SELECTOR = "[data-mid],[data-up-mid],[data-user-id]";
  var CARD_MID_ATTRS = ["data-mid", "data-up-mid", "data-user-id"];
  var LIVE_CARD_SELECTOR = '.bili-live-card, [class*="live-card"]';
  var AD_CARD_SELECTOR = '.bili-video-card__info--ad,a[href*="cm.bilibili.com"],a[href*="//mall.bilibili.com"],a[href*="specialRecommendByOp"]';
  var HOTSEARCH_SELECTORS = [
    ".trending",
    ".search-panel .trending-list",
    ".search-panel-popover .trending",
    '.bili-header [class*="trending"]',
    '.center-search-container [class*="trending"]',
    '.search-panel [class*="trending"]',
    '.history-panel [class*="trending"]'
  ];
  var COMMENT_TAGS = {
    "BILI-COMMENT-THREAD-RENDERER": false,
    "BILI-COMMENT-REPLY-RENDERER": true
  };
  function isCommentTag(tagName) {
    return COMMENT_TAGS[tagName] !== void 0;
  }

  // src/page.ts
  var IS_SEARCH = location.host === "search.bilibili.com";
  function isBilibiliHome() {
    return location.hostname === "www.bilibili.com" && (location.pathname === "/" || location.pathname === "/index.html");
  }
  function pageType() {
    const h = location.href;
    if (location.host === "t.bilibili.com" || location.host === "space.bilibili.com" && /^\/\d+\/dynamic(?:\/|$)/.test(location.pathname)) return "动态";
    if (h.includes("/v/popular/rank") || h.includes("/ranking")) return "排行榜";
    if (h.includes("/v/popular")) return "热门";
    if (IS_SEARCH) return "搜索页";
    if (isBilibiliHome()) return "首页";
    if (h.includes("/video/")) return "播放页";
    return "其他";
  }
  var VIDEO_CARD_SELECTOR = VIDEO_CARD_SELECTORS.join(",");
  var UNPROCESSED_CARD_SELECTOR = VIDEO_CARD_SELECTORS.map((s) => s + `:not([${PROCESSED}])`).join(",");
  function cellOf(el) {
    for (const sel of CELL_CONTAINERS) {
      const fc = el.closest(sel);
      if (fc) return fc;
    }
    if (IS_SEARCH && el.parentElement && el.parentElement !== document.body) return el.parentElement;
    return el;
  }
  function isUnsafeHideTarget(el) {
    if (!el || el === document.body || el === document.documentElement) return true;
    if (el.matches && el.matches(UNSAFE_HIDE_CONTAINERS)) return true;
    try {
      if (el.querySelectorAll(VIDEO_CARD_SELECTOR).length > 1) return true;
    } catch (e) {
    }
    return false;
  }

  // src/health.ts
  var API_RE = /api\.bilibili\.com\/x\/|\/x\/web-interface\//;
  var FEED_LIKE_RE = /\/(feed\/rcmd|ranking\/v\d|popular|archive\/related|search\/type|search\/all)/;
  var health = {
    apiSeen: 0,
    // 见到的 B 站数据接口请求数（含未被 hook 的）
    feedLike: 0,
    // 其中「形似推荐流」的请求数（判断该不该报警的前提）
    feedMatched: 0,
    // 命中 FEED_HOOKS 的响应数
    feedParsed: 0,
    // 命中后又成功取出可过滤列表的响应数
    initialParsed: 0,
    // 成功识别的首屏状态数（单独记，不能掩盖后续网络管线的失败）
    initialItems: 0,
    initialKept: 0,
    feedKept: 0,
    pendingFilters: 0,
    pendingResponses: 0,
    // 请求尚在下载 / 过滤，不能提前断言接口结构坏了
    feedItems: 0,
    // 累计经过拦截层判定的列表项数
    feedLikes: 0,
    // 其中**带到了点赞数**的条数。点赞类规则的命根子：接口不给这个字段，
    // 那些规则在信息流上就是死的，而这种失效完全无声——正是要靠计数器才看得出来。
    cardsSeen: 0,
    // DOM 兜底层识别到的视频卡数
    homeGridFiltered: false,
    // 首页已在 Vue 层过滤，保留的原数组长度不能代表可见卡片数
    signedSkipped: 0,
    // 因携带 WBI 签名(w_rid)而放弃改写的请求数（见 net.ts SIGNED_RE）
    noteRequest(url) {
      if (!url || !API_RE.test(url)) return;
      this.apiSeen++;
      if (FEED_LIKE_RE.test(url)) this.feedLike++;
    }
  };
  var ready = false;
  function markHealthReady() {
    ready = true;
  }
  function healthDegraded() {
    if (!ready) return false;
    if (health.feedLike > 0 && health.feedMatched === 0) return true;
    if (health.feedMatched > 0 && health.feedParsed === 0 && !health.pendingFilters && !health.pendingResponses) return true;
    return missingCards();
  }
  function missingCards() {
    return !health.pendingFilters && !health.pendingResponses && !health.homeGridFiltered && pageType() !== "其他" && health.cardsSeen === 0 && (health.feedParsed === 0 && health.initialParsed === 0 || health.feedKept > 0 || health.initialKept > 0);
  }
  var timings = /* @__PURE__ */ new Map();
  var timingOn = false;
  function setTimingEnabled(on) {
    timingOn = on;
    if (!on) timings.clear();
  }
  function timed(label, fn) {
    if (!timingOn || typeof performance === "undefined") return fn();
    const t0 = performance.now();
    try {
      return fn();
    } finally {
      const dt = performance.now() - t0;
      let e = timings.get(label);
      if (!e) timings.set(label, e = { n: 0, ms: 0, max: 0 });
      e.n++;
      e.ms += dt;
      if (dt > e.max) e.max = dt;
    }
  }
  function timingReport() {
    return [...timings.entries()].sort((a, b) => b[1].ms - a[1].ms).map(([k, v]) => `${k}: ${v.n} 次 · 共 ${v.ms.toFixed(1)}ms · 均 ${(v.ms / v.n).toFixed(2)}ms · 峰 ${v.max.toFixed(1)}ms`);
  }
  function healthReport() {
    const w = [];
    if (health.feedLike > 0 && health.feedMatched === 0) {
      w.push(`本页发出了 ${health.feedLike} 个形似推荐流的接口请求，却没有一个命中拦截规则表：接口路径可能已变更，拦截层当前未生效。请更新脚本或提 Issue。`);
    } else if (health.feedMatched > 0 && health.feedParsed === 0 && !health.pendingFilters && !health.pendingResponses) {
      w.push("推荐接口请求已结束，但尚未取得可解析的视频列表：请检查网络及风控状态，也可能是接口返回结构变更。");
    }
    if (health.signedSkipped > 0) {
      w.push(
        `有 ${health.signedSkipped} 个请求因携带 WBI 签名（w_rid）而放弃改写：签名覆盖全部查询参数，改动会被 B 站判为 -403 校验失败。目前唯一会改写请求的功能是「进阶 → 增大首页推荐每批加载数量」，它在这些已签名的接口上不会生效（不影响屏蔽本身），可以关掉。`
      );
    }
    if (missingCards()) {
      w.push("未识别到任何视频卡：卡片选择器可能已失效，DOM 兜底层当前未生效。请更新脚本或提 Issue。");
    }
    return w;
  }
  function likesDataWarning(hasLikeRule) {
    if (!hasLikeRule || health.feedItems === 0 || health.feedLikes > 0) return null;
    return `已判定 ${health.feedItems} 条信息流数据，但**没有一条带点赞数**——缺失字段默认放行。「进阶 → 精确过滤」可使用页面已有数据与本地缓存；补充实时详情须另行开启「允许补充联网取数」，默认关闭以减少风控风险。`;
  }
  function healthNotes() {
    const n = [];
    if (health.feedMatched === 0 && health.feedLike === 0) {
      n.push("本脚本尚未捕获推荐流接口请求。首屏可以直接使用页面数据，滚动加载后可再次检查。");
    }
    return n;
  }
  function healthSummary() {
    return `页面 ${pageType()} · 接口请求 ${health.apiSeen}（形似推荐流 ${health.feedLike}）· 命中推荐接口 ${health.feedMatched} · 解析出列表 ${health.feedParsed}（${health.feedItems} 项）· 识别卡片 ${health.cardsSeen} · 其中带点赞数 ${health.feedLikes}` + (health.signedSkipped ? ` · 因 WBI 签名放弃改写 ${health.signedSkipped}` : "");
  }

  // src/subscriptions/parse.ts
  var SUB_DIMS = ["uids", "upNames", "keywords", "partitions", "tags", "upBio", "bvids"];
  var SUB_LINE_PREFIX = { uid: "uids", up: "upNames", kw: "keywords", part: "partitions", tag: "tags", bio: "upBio", bv: "bvids" };
  var SUB_PREFIX_RE = new RegExp("^(" + Object.keys(SUB_LINE_PREFIX).join("|") + ")\\s*:\\s*(.+)$", "i");
  var SUB_CAP = { uids: 5e4, upNames: 5e4, bvids: 5e4 };
  var SUB_CAP_DEFAULT = 5e3;
  function migrateSub(obj) {
    return obj || {};
  }
  function sanitizeSubRules(rawRules) {
    const out = {};
    for (const dim of SUB_DIMS) {
      const arr = rawRules && rawRules[dim];
      if (!Array.isArray(arr)) continue;
      const max = SUB_CAP[dim] || SUB_CAP_DEFAULT;
      const seen = /* @__PURE__ */ new Set();
      const clean = [];
      for (const x of arr) {
        if (typeof x !== "string") continue;
        const v = x.trim();
        if (!v || seen.has(v)) continue;
        seen.add(v);
        clean.push(v);
        if (clean.length >= max) break;
      }
      if (clean.length) out[dim] = clean;
    }
    return out;
  }
  function parseSubscription(text2) {
    const t = (text2 || "").trim();
    if (!t) throw new Error("空内容");
    if (t[0] === "{") {
      const obj = migrateSub(JSON.parse(t));
      const meta2 = obj && obj.meta && typeof obj.meta === "object" ? obj.meta : {};
      let rawRules = obj && obj.rules;
      if (!rawRules && obj && obj.config && obj.config.block) rawRules = obj.config.block;
      return { meta: meta2, rules: sanitizeSubRules(rawRules) };
    }
    const meta = {};
    const buckets = {};
    for (let line of t.split(/\r?\n/)) {
      line = line.trim();
      if (!line) continue;
      if (line[0] === "!") {
        const m = line.slice(1).match(/^\s*([a-zA-Z][\w-]*)\s*:\s*(.+)$/);
        if (m) meta[m[1]] = m[2].trim();
        continue;
      }
      line = line.replace(/\s+#.*$/, "").trim();
      if (!line) continue;
      const pm = !line.startsWith("/") && line.match(SUB_PREFIX_RE);
      const dim = pm ? SUB_LINE_PREFIX[pm[1].toLowerCase()] : "keywords";
      const val = pm ? pm[2].trim() : line;
      (buckets[dim] = buckets[dim] || []).push(val);
    }
    return { meta, rules: sanitizeSubRules(buckets) };
  }

  // src/config.ts
  var DEFAULT_CONFIG = {
    schemaVersion: SCHEMA_VERSION,
    enabled: true,
    reviewMode: false,
    // 审查模式：被拦视频不删/不隐，而是标记+就地放行，便于核对防误伤
    rightClickBlock: true,
    invertShiftRightClick: false,
    // 默认 Shift+右键走原生菜单；开启后反转为普通右键原生、Shift+右键插件菜单
    lockBadgePosition: false,
    cardHoverBtn: false,
    // 悬停卡片时显示快捷「拉黑」浮层按钮（独立浮层，不改 B 站卡片 DOM）
    showNotifications: true,
    // 页面轻提示总开关；危险操作确认框不受它影响
    showRiskNotifications: true,
    // 风控熔断仍始终生效；这里只控制是否弹 Toast
    fuzzyMatch: true,
    // 反绕过：普通关键词匹配前剔除分隔符（“原 神/原.神”也命中）；隐形字符始终剔除
    tradNorm: false,
    // 简繁归一（默认关：多数用户用不到，且要多建一张 2.8k 条的表）
    blacklistCollab: false,
    // 拉黑联合投稿时，是否把所有合作者一并拉黑
    block: {
      keywords: [],
      // 命中 标题/UP名/分区（纯本地，不联网；标签匹配请用 tags 维度）；普通词=包含，/.../ =正则
      partitions: [],
      // 视频分区(tname)黑名单；普通词=包含，/.../ =正则（网络拦截层最准）
      upNames: [],
      uids: [],
      bvids: [],
      minDuration: 0,
      maxDuration: 0,
      minViews: 0,
      maxViews: 0,
      minLikes: 0,
      maxLikes: 0,
      spamLikeRatio: 0,
      // %；>0 时，点赞率(点赞/播放)低于此值且播放≥下方阈值的视频判为营销号/搬运号（仅 feed 有点赞数据时生效）
      spamMinViews: 10,
      // 万；营销号识别的最低播放门槛（避免冤枉小/新视频）
      // —— 以下为需要读取接口数据的维度（仅在开启「精确过滤」后生效）——
      tags: [],
      // 视频标签黑名单（标题区看不到，需调接口；支持 /正则/）
      dualTags: [],
      // 双重标签，“原神+鸣潮” 形式，同时命中两组才拦（治引战）
      upBio: []
      // UP 简介关键词黑名单（支持 /正则/）
    },
    allow: { keywords: [], upNames: [], uids: [] },
    hideAd: false,
    hideLiveCard: false,
    // 屏蔽信息流里的直播推荐卡（首页/动态里链向 live.bilibili.com 的卡）
    hideHotSearch: false,
    apiFilters: false,
    // 元数据规则开关，优先使用页面已有数据和本地缓存
    allowMetadataRequests: false,
    // 默认不逐视频补发接口；联网授权不参与规则导入/备份
    hideCharging: false,
    // 充电专属视频（API）
    boostFeedLoad: false,
    // 增大首页推荐每次请求的视频数（拦截层删项后仍保持信息流饱满）
    // —— 评论区过滤（独立一套，读评论组件 __data；仅在有评论的页面生效）——
    comment: {
      enabled: false,
      // 评论区过滤总开关（关=完全不处理评论）
      keywords: [],
      // 评论正文关键词黑名单（独立于视频关键词；支持 /正则/、作用域前缀无意义）
      userNames: [],
      // 评论用户名精确黑名单
      userNameKeywords: [],
      // 评论用户名昵称关键词黑名单（支持 /正则/）
      minLevel: 0,
      // 评论者等级低于此值则隐藏（0=不启用）
      hideNoFace: false,
      // 默认头像且非会员（小号/水军特征）
      hideEmojiOnly: false,
      // 纯表情/纯 @ 的空洞评论
      hideCallOnly: false,
      // 只含 @其他用户、无实质内容
      hideAd: false,
      // 带货/导流广告评论
      hideCallBot: false,
      // 召唤 AI 的评论
      hideBot: false,
      // AI 机器人发布的评论
      hideRepliesToBlockedUsers: false,
      // 回复评论用户黑名单中用户的楼中楼评论
      allowUp: true,
      // 白名单：UP 主本人的评论免过滤
      allowPin: true,
      // 白名单：置顶评论免过滤
      allowMe: true,
      // 白名单：自己发布/被 @ 的评论免过滤
      collapse: true
      // 命中后折叠为一行灰条（点击展开），而非直接隐藏
    },
    debug: false,
    blockedCount: 0,
    uidNames: {},
    // uid -> UP 名 缓存（仅用于面板按名称展示；拉黑仍用 uid）
    ruleStats: {},
    // 规则 -> 累计命中次数（规则体检：过宽 / 从未命中）
    ruleStatsSince: 0,
    // 首次记账的时间戳（0=尚未开始统计）
    onboarded: false,
    disabled: {},
    // 规则停用表（见 AppConfig.disabled / isRuleDisabled）
    // 规则订阅：每条 { url, name, enabled }。拉取到的规则数据另存于 SUB_STORE_KEY 缓存（不进 config，不外传）
    subscriptions: []
  };
  function deepMerge(base, override) {
    for (const k of Object.keys(override || {})) {
      if (UNSAFE_KEYS.has(k)) continue;
      const v = override[k];
      if (base[k] === v) continue;
      if (Array.isArray(v) && Array.isArray(base[k])) {
        base[k].length = 0;
        for (const x of v) base[k].push(x);
      } else if (v && typeof v === "object" && !Array.isArray(v) && typeof base[k] === "object") {
        deepMerge(base[k], v);
      } else {
        base[k] = v;
      }
    }
    return base;
  }
  var MIGRATIONS = {};
  function migrateConfig(parsed) {
    if (!parsed || typeof parsed !== "object") return parsed;
    let v = typeof parsed.schemaVersion === "number" ? parsed.schemaVersion : 0;
    while (v < SCHEMA_VERSION) {
      const step = MIGRATIONS[v];
      if (!step) break;
      try {
        step(parsed);
      } catch (e) {
        break;
      }
      v++;
    }
    parsed.schemaVersion = SCHEMA_VERSION;
    return parsed;
  }
  var configRescue = {
    corrupted: false,
    backupKey: STORE_BACKUP_KEY,
    raw: null
    // 原始内容，供报错时打进控制台（备份键在 GM 存储里，用户自己翻不到）
  };
  var STATS_FIELDS = ["blockedCount", "uidNames", "ruleStats", "ruleStatsSince"];
  function readJson(key) {
    const raw = GM_getValue(key, null);
    if (!raw) return null;
    try {
      return typeof raw === "string" ? JSON.parse(raw) : raw;
    } catch (e) {
      return null;
    }
  }
  function pickStats(src) {
    const out = {};
    if (!src || typeof src !== "object") return out;
    for (const k of STATS_FIELDS) if (src[k] !== void 0) out[k] = src[k];
    return out;
  }
  function loadConfig() {
    const raw = GM_getValue(STORE_KEY, null);
    if (!raw) return deepMerge(structuredClone(DEFAULT_CONFIG), pickStats(readJson(STATS_KEY)));
    try {
      const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
      const cfg = deepMerge(structuredClone(DEFAULT_CONFIG), migrateConfig(parsed));
      return deepMerge(cfg, pickStats(readJson(STATS_KEY)));
    } catch (e) {
      try {
        if (!GM_getValue(STORE_BACKUP_KEY, null)) GM_setValue(STORE_BACKUP_KEY, raw);
      } catch (_) {
      }
      configRescue.corrupted = true;
      configRescue.raw = raw;
      return deepMerge(structuredClone(DEFAULT_CONFIG), pickStats(readJson(STATS_KEY)));
    }
  }
  var CONFIG = loadConfig();
  var backupBlobKey = (ts) => BACKUP_KEY + ":" + ts;
  function countRules(cfg) {
    if (!cfg || typeof cfg !== "object") return 0;
    let n = 0;
    for (const scope of [cfg.block, cfg.allow, cfg.comment]) {
      if (!scope || typeof scope !== "object") continue;
      for (const v of Object.values(scope)) if (Array.isArray(v)) n += v.length;
    }
    return n;
  }
  function loadBackups() {
    const v = readJson(BACKUP_KEY);
    return Array.isArray(v) ? v : [];
  }
  function loadBackupRaw(b) {
    const v = GM_getValue(backupBlobKey(b.ts), null);
    return typeof v === "string" && v ? v : null;
  }
  function pushBackup(raw, reason, rules) {
    try {
      const ts = Date.now();
      const list = loadBackups();
      list.unshift({ ts, version: VERSION, reason, rules });
      const keep = list.slice(0, BACKUP_MAX);
      GM_setValue(backupBlobKey(ts), raw);
      GM_setValue(BACKUP_KEY, JSON.stringify(keep));
      for (const old of list.slice(BACKUP_MAX)) {
        if (typeof GM_deleteValue === "function") GM_deleteValue(backupBlobKey(old.ts));
        else GM_setValue(backupBlobKey(old.ts), "");
      }
    } catch (e) {
    }
  }
  function restoreBackup(b) {
    try {
      const raw = loadBackupRaw(b);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return false;
      const cur = GM_getValue(STORE_KEY, null);
      if (typeof cur === "string") pushBackup(cur, "restore", countRules(readJson(STORE_KEY)));
      GM_setValue(STORE_KEY, raw);
      adoptRules(loadConfig());
      baseSnapshot = snapshotConfig();
      return true;
    } catch (e) {
      return false;
    }
  }
  function snapshotOnUpgrade() {
    const raw = GM_getValue(STORE_KEY, null);
    if (typeof raw !== "string" || !raw) return;
    const list = loadBackups();
    if (list.some((b) => b.reason === "upgrade" && b.version === VERSION)) return;
    pushBackup(raw, "upgrade", countRules(readJson(STORE_KEY)));
  }
  snapshotOnUpgrade();
  var notify = () => {
  };
  function setConfigNotifier(fn) {
    notify = fn;
  }
  var baseSnapshot = {};
  function stripStats(src) {
    const out = src && typeof src === "object" ? { ...src } : {};
    for (const k of STATS_FIELDS) delete out[k];
    return out;
  }
  function snapshotConfig() {
    return structuredClone(stripStats(CONFIG));
  }
  function adoptRules(next) {
    for (const path of Object.keys(CONFIG.disabled)) {
      if (!Object.prototype.hasOwnProperty.call(next.disabled || {}, path)) delete CONFIG.disabled[path];
    }
    deepMerge(CONFIG, stripStats(next));
  }
  function mergeList(base, mine, theirs) {
    const keyOf = (x) => typeof x === "string" ? x : x && typeof x === "object" && x.url ? "u:" + String(x.url) : JSON.stringify(x);
    const baseMap = new Map(base.map((x) => [keyOf(x), x]));
    const mineMap = new Map(mine.map((x) => [keyOf(x), x]));
    const removed = new Set([...baseMap.keys()].filter((k) => !mineMap.has(k)));
    const out = [];
    const seen = /* @__PURE__ */ new Set();
    for (const x of theirs) {
      const k = keyOf(x);
      if (removed.has(k) || seen.has(k)) continue;
      seen.add(k);
      const m = mineMap.get(k);
      const b = baseMap.get(k);
      if (m !== void 0 && b !== void 0 && typeof m !== "string" && JSON.stringify(m) !== JSON.stringify(b)) out.push(m);
      else out.push(x);
    }
    for (const x of mine) {
      const k = keyOf(x);
      if (baseMap.has(k) || seen.has(k)) continue;
      seen.add(k);
      out.push(x);
    }
    return out;
  }
  function threeWayMerge(base, mine, theirs) {
    const out = {};
    for (const k of /* @__PURE__ */ new Set([...Object.keys(mine || {}), ...Object.keys(theirs || {})])) {
      if (UNSAFE_KEYS.has(k)) continue;
      const b = base ? base[k] : void 0;
      const m = mine ? mine[k] : void 0;
      const t = theirs ? theirs[k] : void 0;
      if (Array.isArray(b) && (m === void 0 || t === void 0) && Array.isArray(m ?? t)) {
        const list = mergeList(b, m ?? [], t ?? []);
        if (list.length) out[k] = list;
      } else if (Array.isArray(m) && Array.isArray(t)) out[k] = mergeList(Array.isArray(b) ? b : [], m, t);
      else if (m && typeof m === "object" && !Array.isArray(m) && t && typeof t === "object" && !Array.isArray(t))
        out[k] = threeWayMerge(b, m, t);
      else if (m === void 0) {
        if (b === void 0) out[k] = t;
      } else if (t === void 0) {
        if (b === void 0 || JSON.stringify(m) !== JSON.stringify(b)) out[k] = m;
      } else {
        out[k] = m === b || JSON.stringify(m) === JSON.stringify(b) ? t : m;
      }
    }
    return out;
  }
  function saveConfig() {
    timed("config.save", saveConfigInner);
  }
  function saveConfigInner() {
    const stored = readJson(STORE_KEY);
    const mine = snapshotConfig();
    const merged = stored ? threeWayMerge(baseSnapshot, mine, stripStats(migrateConfig(stored))) : mine;
    if (stored) {
      const before = countRules(stored);
      const after = countRules(merged);
      const drop = before - after;
      if (before > 0 && (after === 0 || drop >= SHRINK_ALERT_MIN)) {
        pushBackup(JSON.stringify(stored), "shrink", before);
        notify(`规则条数从 ${before} 降到 ${after}。可在「本地备份」中恢复。`);
      }
    }
    adoptRules(merged);
    GM_setValue(STORE_KEY, JSON.stringify(merged));
    baseSnapshot = structuredClone(merged);
    saveStats();
  }
  var statsTimer = null;
  function saveStats() {
    if (statsTimer) {
      clearTimeout(statsTimer);
      statsTimer = null;
    }
    const out = {};
    for (const k of STATS_FIELDS) out[k] = CONFIG[k];
    GM_setValue(STATS_KEY, JSON.stringify(out));
  }
  function scheduleStatsSave() {
    if (statsTimer) clearTimeout(statsTimer);
    statsTimer = setTimeout(saveStats, SAVE_DEBOUNCE_MS);
  }
  baseSnapshot = snapshotConfig();
  function installConfigSync(onAdopt) {
    if (typeof GM_addValueChangeListener !== "function") return;
    let syncTimer = null;
    GM_addValueChangeListener(STORE_KEY, (_name, _old, _new, remote) => {
      if (!remote) return;
      if (syncTimer) clearTimeout(syncTimer);
      syncTimer = setTimeout(() => {
        syncTimer = null;
        adoptRules(loadConfig());
        baseSnapshot = snapshotConfig();
        onAdopt();
      }, SYNC_COALESCE_MS);
    });
  }
  function isRuleDisabled(path, line) {
    const off = CONFIG.disabled[path];
    return Array.isArray(off) && off.indexOf(line) >= 0;
  }
  function setRuleDisabled(path, line, off) {
    const list = Array.isArray(CONFIG.disabled[path]) ? CONFIG.disabled[path] : CONFIG.disabled[path] = [];
    const i = list.indexOf(line);
    if (off && i < 0) list.push(line);
    else if (!off && i >= 0) list.splice(i, 1);
    if (!list.length) delete CONFIG.disabled[path];
  }
  var UID_NAMES_MAX = 5e3;
  function setUidName(uid, name) {
    const k = String(uid || "");
    if (!k || !name) return;
    if (CONFIG.uidNames[k] !== void 0 || Object.keys(CONFIG.uidNames).length < UID_NAMES_MAX) {
      CONFIG.uidNames[k] = name;
    }
  }
  var NON_PORTABLE = ["blockedCount", "uidNames", "enabled", "debug", "reviewMode", "subscriptions", "ruleStats", "ruleStatsSince", "disabled", "onboarded", "allowMetadataRequests"];
  function exportSubscription(title) {
    const b = CONFIG.block;
    const rules = {};
    for (const dim of SUB_DIMS) {
      const arr = b[dim];
      if (Array.isArray(arr) && arr.length) rules[dim] = arr.filter((x) => typeof x === "string");
    }
    return JSON.stringify(
      {
        app: scriptName,
        format: 1,
        meta: {
          title: title || "我的名单",
          description: `由 ${scriptName} 导出。托管到公开 URL 后，在「规则与订阅」中填写地址即可订阅。`,
          version: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
          expires: "1d"
        },
        rules
      },
      null,
      2
    );
  }
  function exportConfig() {
    const c = structuredClone(CONFIG);
    NON_PORTABLE.forEach((k) => delete c[k]);
    return JSON.stringify({ app: scriptName, version: VERSION, config: c }, null, 2);
  }
  var IMPORT_ARRAY_CAP = 5e4;
  function sanitizeConfigInput(input, ref = DEFAULT_CONFIG) {
    const out = {};
    if (!input || typeof input !== "object" || Array.isArray(input)) return out;
    for (const k of Object.keys(ref)) {
      if (UNSAFE_KEYS.has(k)) continue;
      if (!Object.prototype.hasOwnProperty.call(input, k)) continue;
      const v = input[k];
      const r = ref[k];
      if (Array.isArray(r)) {
        if (Array.isArray(v)) out[k] = v.filter((x) => typeof x === "string");
      } else if (r && typeof r === "object") {
        const sub = sanitizeConfigInput(v, r);
        if (Object.keys(sub).length) out[k] = sub;
      } else if (typeof v === typeof r) {
        out[k] = v;
      }
    }
    return out;
  }
  function mergeImport(base, inc) {
    for (const k of Object.keys(inc || {})) {
      if (UNSAFE_KEYS.has(k)) continue;
      const v = inc[k];
      if (Array.isArray(v)) {
        if (!Array.isArray(base[k])) base[k] = [];
        const seen = new Set(base[k].map(String));
        for (const it of v) {
          if (base[k].length >= IMPORT_ARRAY_CAP) break;
          const s = String(it);
          if (!seen.has(s)) {
            seen.add(s);
            base[k].push(it);
          }
        }
      } else if (v && typeof v === "object" && base[k] && typeof base[k] === "object") {
        mergeImport(base[k], v);
      } else {
        base[k] = v;
      }
    }
  }

  // src/logging.ts
  var BADGE = "color:#fff;background:#fb7299;padding:0 4px;border-radius:3px";
  function log(...args) {
    if (!CONFIG.debug) return;
    const out = args.length === 1 && typeof args[0] === "function" ? [args[0]()] : args;
    console.log(`%c[${scriptName}]%c`, BADGE, "color:inherit", ...out);
  }
  function logErr(where, e) {
    try {
      console.warn(`%c[${scriptName}]%c ${where}`, BADGE, "color:#e74c3c", e);
    } catch (_) {
    }
  }
  function safe(where, fn) {
    return function(...args) {
      try {
        return fn.apply(this, args);
      } catch (e) {
        logErr(where, e);
        return void 0;
      }
    };
  }

  // src/util.ts
  function getCookie(name) {
    const m = document.cookie.match(new RegExp("(^|;\\s*)" + name + "=([^;]*)"));
    return m ? decodeURIComponent(m[2]) : "";
  }
  function parseDuration(s) {
    if (!s) return null;
    const parts = s.trim().split(":").map((x) => parseInt(x, 10));
    if (parts.length < 2 || parts.some((n) => Number.isNaN(n))) return null;
    return parts.reduce((acc, n) => acc * 60 + n, 0);
  }
  function parseCount(s) {
    if (!s) return null;
    const t = s.trim().replace(/[,\s]/g, "");
    const m = t.match(/^([\d.]+)\s*(万|亿)?/);
    if (!m) return null;
    let n = parseFloat(m[1]);
    if (Number.isNaN(n)) return null;
    if (m[2] === "万") n *= 1e4;
    else if (m[2] === "亿") n *= 1e8;
    return Math.round(n);
  }
  function capMapSet(map, key, val, max) {
    map.set(key, val);
    while (map.size > max) {
      const oldest = map.keys().next().value;
      map.delete(oldest);
    }
  }
  var HTML_ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  function escapeHtml(s) {
    return (s || "").replace(/[&<>"']/g, (c) => HTML_ESCAPES[c]);
  }

  // src/cardinfo.ts
  var getDetect = () => ({ detectAd: false });
  function configureCardDetect(fn) {
    getDetect = fn;
  }
  function pickText(card, selectors) {
    for (const sel of selectors) {
      const el = card.querySelector(sel);
      if (el) {
        const v = el.getAttribute("title") || el.textContent;
        if (v && v.trim()) return v.trim();
      }
    }
    return "";
  }
  function cacheCardInfo(card, info) {
    card._bfbInfo = info;
  }
  function cachedCardInfo(card) {
    return card._bfbInfo || null;
  }
  function extractCardInfo(card, deepUid = true) {
    if (card.localName === "bfb-review-card") {
      const saved = cachedCardInfo(card);
      if (saved) return saved;
    }
    const isDynamic = card.matches(DYNAMIC_CARD_SELECTOR);
    if (isDynamic) {
      try {
        const item = card.querySelector(DYNAMIC_ITEM_SELECTOR) || card;
        const data = item.__vue__?.$props?.data || item.__vueParentComponent?.props?.data;
        if (data?.id_str && data.modules && typeof data.type === "string" && data.type.startsWith("DYNAMIC_TYPE_")) {
          const info2 = normDynamicItem(data);
          if (info2) return info2;
        }
      } catch {
      }
    }
    const info = { title: "", up: "", uid: "", partition: "", bvid: "", duration: null, views: null, likes: null, isLive: false, isAd: false };
    info.title = pickText(card, CARD_TITLE_SELECTORS);
    info.up = pickText(card, CARD_UP_SELECTORS);
    const authorScope = isDynamic ? card.querySelector(DYNAMIC_AUTHOR_SELECTOR) : null;
    if (isDynamic) {
      info.isDynamic = true;
      if (authorScope) info.up = pickText(authorScope, [".bili-dyn-title__text", ...CARD_UP_SELECTORS]);
      const texts = Array.from(card.querySelectorAll(DYNAMIC_TEXT_SELECTOR), (el) => (el.getAttribute("title") || el.textContent || "").trim()).filter(Boolean);
      if (texts.length) info.title = [...new Set(texts)].join(" ");
    }
    const upA = (isDynamic ? authorScope : card)?.querySelector('a[href*="space.bilibili.com"]');
    if (upA) info.uid = ((upA.getAttribute("href") || "").match(/space\.bilibili\.com\/(\d+)/) || [])[1] || "";
    if (!info.uid) {
      const midEl = (isDynamic ? authorScope : card)?.querySelector(CARD_MID_ATTR_SELECTOR);
      if (midEl) {
        for (const a of CARD_MID_ATTRS) {
          const v = midEl.getAttribute(a);
          if (v) {
            info.uid = v;
            break;
          }
        }
      }
    }
    info.partition = pickText(card, CARD_PARTITION_SELECTORS);
    const aVideo = card.querySelector('a[href*="/video/"]');
    if (aVideo) {
      const m = (aVideo.getAttribute("href") || "").match(/(BV[0-9A-Za-z]+)/);
      if (m) info.bvid = m[1];
    }
    info.duration = parseDuration(pickText(card, CARD_DURATION_SELECTORS));
    for (const sel of CARD_VIEWS_SELECTORS) {
      const statEl = card.querySelector(sel);
      if (statEl) {
        info.views = parseCount(statEl.textContent);
        break;
      }
    }
    for (const sel of CARD_LIKES_SELECTORS) {
      const el = card.querySelector(sel);
      if (el) {
        info.likes = parseCount(el.textContent);
        break;
      }
    }
    const { detectAd } = getDetect();
    const text2 = card.textContent || "";
    info.isLive = !!(card.querySelector('a[href*="live.bilibili.com"]') || card.querySelector(LIVE_CARD_SELECTOR) || /直播中|正在直播/.test(text2));
    if (!info.uid && !isDynamic && deepUid && text2.trim()) {
      const html = card.innerHTML;
      info.uid = (html.match(/space\.bilibili\.com\/(\d+)/) || [])[1] || "";
      if (!info.uid) info.uid = (html.match(/"(?:mid|owner_?id|up_?mid)"\s*:\s*"?(\d{2,})"?/) || [])[1] || "";
    }
    if (detectAd && !info.isLive) {
      const adBadge = () => Array.from(card.querySelectorAll("span,div")).some((el) => {
        const tx = (el.textContent || "").trim();
        return tx === "广告" || tx === "赞助" || tx === "推广";
      });
      info.isAd = !!card.querySelector(AD_CARD_SELECTOR) || adBadge();
    }
    return info;
  }
  function normDynamicItem(it) {
    if (!it || typeof it !== "object") return null;
    const mods = it.modules || {};
    const author = mods.module_author || {};
    const dyn = mods.module_dynamic || {};
    const major = dyn.major || {};
    const av = major.archive || major.pgc || {};
    const stat = av.stat || {};
    const title = [...new Set([av.title, dyn.desc?.text, major.opus?.title, major.opus?.summary?.text].filter((v) => typeof v === "string" && !!v.trim()))].join(" ");
    const orig = it.orig ? normDynamicItem(it.orig) : null;
    return {
      title: String(title || "") + (orig && orig.title ? " " + orig.title : ""),
      up: author.name || "",
      uid: author.mid != null ? String(author.mid) : "",
      partition: "",
      // 动态接口不返回分区
      bvid: av.bvid || "",
      link: av.jump_url || "",
      duration: parseDuration(av.duration_text),
      // 动态里的播放数是「10.2万」这类展示串，不是数字
      views: parseCount(stat.play),
      likes: null,
      isLive: it.type === "DYNAMIC_TYPE_LIVE_RCMD" || !!major.live_rcmd,
      isAd: false,
      isDynamic: true
      // 动态作者不一定是视频 owner，不能写入按 BV 缓存的作者字段
    };
  }
  function normFeedItem(it) {
    if (!it || typeof it !== "object") return null;
    const goto = it.goto || it.card_goto || "";
    const owner = it.owner || typeof it.author === "object" && it.author || it.upper || {};
    const stat = it.stat || it.stats || {};
    const ad = it.ad_info || it.cm_info || it.cm || it.biz_data?.ad_content || null;
    const adC = ad && (ad.creative_content || ad.creative || ad.extra?.card) || {};
    const rawTitle = it.title || adC.title || adC.dynamic_text || adC.description || ad?.title || "";
    return {
      title: String(rawTitle || "").replace(/<[^>]*>/g, ""),
      // String()：接口偶发非字符串 title 时不抛错
      up: owner.name || owner.uname || (typeof it.author === "string" ? it.author : "") || it.name || ad && ad.source_content && ad.source_content.name || "",
      uid: owner.mid != null ? String(owner.mid) : it.mid != null ? String(it.mid) : "",
      // 只认真正的分区字段。曾经兜底取过 rcmd_reason.content，但那是「已关注 / 高播放」这类**推荐理由**，
      // 不是分区；混进来会让 `分区:` 规则和 `part:` 关键词莫名其妙地匹配上推荐角标。
      // JSON 这一路本来就拿得到权威的 tname/typename，没有理由降级去用一个语义不同的字段。
      partition: it.tname || it.typename || "",
      bvid: it.bvid || "",
      link: it.uri || it.url || it.arcurl || it.jump_url || adC.url || adC.jump_url || "",
      duration: typeof it.duration === "number" ? it.duration : it.duration ? parseDuration(it.duration) : null,
      views: stat.view != null ? stat.view : stat.play != null ? stat.play : it.play != null ? it.play : null,
      likes: stat.like != null ? stat.like : null,
      // 点赞数（feed JSON 才有；用于营销号低赞率识别）
      isLive: goto === "live",
      isAd: goto === "ad" || goto === "cm" || !!it.ad_info || !!it.is_ad || !!it.isAd || !!it.biz_data?.is_ad_loc || /^video_ad_/.test(it.type || "")
    };
  }

  // src/stats.ts
  var blockedLog = [];
  var sessionBlocked = 0;
  function setSessionBlocked(n) {
    sessionBlocked = n;
    if (!n) resetHomeCounts();
  }
  var homeCounts = /* @__PURE__ */ new Set();
  function resetHomeCounts() {
    homeCounts.clear();
  }
  function recordHomeBlock(reason, info, src) {
    const key = info.bvid || info.uid + ":" + info.title;
    if (homeCounts.has(key)) return;
    homeCounts.add(key);
    if (homeCounts.size > 2e3) homeCounts.delete(homeCounts.values().next().value);
    recordBlock(reason, info, src);
  }
  var reasonDim = (reason) => {
    const i = reason.indexOf(":");
    return i > 0 ? reason.slice(0, i) : reason;
  };
  function tallyLog() {
    const t = {};
    for (const b of blockedLog) {
      const d = reasonDim(b.reason);
      t[d] = (t[d] || 0) + 1;
    }
    return t;
  }
  function bumpRuleStat(reason) {
    if (reason.indexOf(":") <= 0) return;
    if (!CONFIG.ruleStatsSince) CONFIG.ruleStatsSince = Date.now();
    CONFIG.ruleStats[reason] = (CONFIG.ruleStats[reason] || 0) + 1;
  }
  function logBlocked(reason, info, src) {
    blockedLog.unshift({
      title: info && info.title || "",
      up: info && info.up || "",
      uid: info && info.uid || "",
      bvid: info && info.bvid || "",
      link: info && info.link || "",
      src: src || "DOM",
      reason,
      t: Date.now()
    });
    if (blockedLog.length > BLOCKED_LOG_MAX) blockedLog.pop();
  }
  var onRecorded = () => {
  };
  function setStatsListener(fn) {
    onRecorded = fn;
  }
  var notifyQueued = false;
  function notifyBatched() {
    if (notifyQueued) return;
    notifyQueued = true;
    Promise.resolve().then(() => {
      notifyQueued = false;
      try {
        onRecorded();
      } catch (e) {
      }
      scheduleStatsSave();
    });
  }
  function recordBlock(reason, info, src) {
    logBlocked(reason, info, src);
    bumpRuleStat(reason);
    sessionBlocked++;
    CONFIG.blockedCount++;
    notifyBatched();
    log(() => `拦截🚫 ${reason} ${info && info.up ? info.up + " · " : ""}${info && info.title || "(无标题)"}`);
  }

  // src/gm.ts
  function gmRequest(opts) {
    if (typeof GM_xmlhttpRequest !== "function") return false;
    GM_xmlhttpRequest(opts);
    return true;
  }

  // src/ui/hooks.ts
  var _refreshPanelIfOpen = () => {
  };
  var _openPanel = () => {
  };
  function setPanelHooks(h) {
    if (h.refreshPanelIfOpen) _refreshPanelIfOpen = h.refreshPanelIfOpen;
    if (h.openPanel) _openPanel = h.openPanel;
  }
  function refreshPanelIfOpen() {
    _refreshPanelIfOpen();
  }
  function openPanel(page) {
    _openPanel(page);
  }

  // src/ui/badge-drag.ts
  var EDGE_GAP = 8;
  var DRAG_THRESHOLD = 5;
  function clamp(n, min, max) {
    return Math.min(max, Math.max(min, n));
  }
  function clampBadgePosition(left, top, width, height, viewportWidth, viewportHeight, gap = EDGE_GAP) {
    const maxLeft = Math.max(0, viewportWidth - width);
    const maxTop = Math.max(0, viewportHeight - height);
    const minLeft = Math.min(gap, maxLeft);
    const minTop = Math.min(gap, maxTop);
    return {
      left: clamp(left, minLeft, Math.max(minLeft, maxLeft - gap)),
      top: clamp(top, minTop, Math.max(minTop, maxTop - gap))
    };
  }
  function loadPosition() {
    try {
      const raw = GM_getValue(BADGE_POSITION_KEY, null);
      const p = typeof raw === "string" ? JSON.parse(raw) : raw;
      if (!p || !Number.isFinite(p.left) || !Number.isFinite(p.top)) return null;
      return { left: Number(p.left), top: Number(p.top) };
    } catch {
      return null;
    }
  }
  function savePosition(p) {
    try {
      GM_setValue(BADGE_POSITION_KEY, JSON.stringify(p));
    } catch {
    }
  }
  function place(el, left, top) {
    const rect = el.getBoundingClientRect();
    const p = clampBadgePosition(left, top, rect.width, rect.height, window.innerWidth, window.innerHeight);
    el.style.left = `${p.left}px`;
    el.style.top = `${p.top}px`;
    el.style.right = "auto";
    el.style.bottom = "auto";
    return p;
  }
  var lockHandlers = /* @__PURE__ */ new WeakMap();
  function setBadgeLocked(el, locked) {
    lockHandlers.get(el)?.(locked);
  }
  function installBadgeDrag(el, onClick) {
    if (el.dataset.bfbDrag === "1") return;
    el.dataset.bfbDrag = "1";
    el.setAttribute("role", "button");
    el.tabIndex = 0;
    let position = loadPosition();
    const restorePosition = () => {
      if (position) place(el, position.left, position.top);
      else for (const side of ["left", "top", "right", "bottom"]) el.style.removeProperty(side);
    };
    restorePosition();
    let pointerId = null;
    let startX = 0;
    let startY = 0;
    let offsetX = 0;
    let offsetY = 0;
    let moved = false;
    let suppressClick = false;
    const clearDrag = () => {
      pointerId = null;
      el.classList.remove("dragging");
      el.removeAttribute("aria-grabbed");
    };
    const cancelDrag = () => {
      const activePointer = pointerId;
      clearDrag();
      if (activePointer !== null && el.hasPointerCapture(activePointer)) el.releasePointerCapture(activePointer);
    };
    lockHandlers.set(el, (locked) => {
      if (el.classList.contains("locked") === locked) return;
      el.classList.toggle("locked", locked);
      cancelDrag();
      if (!locked) restorePosition();
    });
    el.addEventListener("pointerdown", (e) => {
      if (el.classList.contains("locked") || pointerId !== null || !e.isPrimary || e.button !== 0) return;
      const rect = el.getBoundingClientRect();
      pointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      offsetX = e.clientX - rect.left;
      offsetY = e.clientY - rect.top;
      moved = false;
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
      }
    });
    el.addEventListener("pointermove", (e) => {
      if (e.pointerId !== pointerId) return;
      if (!moved && Math.hypot(e.clientX - startX, e.clientY - startY) < DRAG_THRESHOLD) return;
      moved = true;
      el.classList.add("dragging");
      el.setAttribute("aria-grabbed", "true");
      place(el, e.clientX - offsetX, e.clientY - offsetY);
      e.preventDefault();
    });
    const finish = (e) => {
      if (e.pointerId !== pointerId) return;
      clearDrag();
      if (!moved) return;
      const rect = el.getBoundingClientRect();
      position = place(el, rect.left, rect.top);
      savePosition(position);
      suppressClick = true;
      setTimeout(() => suppressClick = false, 0);
    };
    el.addEventListener("pointerup", finish);
    el.addEventListener("pointercancel", finish);
    el.addEventListener("click", (e) => {
      if (suppressClick) {
        suppressClick = false;
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      onClick();
    });
    el.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      onClick();
    });
    let viewportWidth = window.innerWidth;
    let viewportHeight = window.innerHeight;
    window.addEventListener("resize", () => {
      if (viewportWidth === window.innerWidth && viewportHeight === window.innerHeight) return;
      viewportWidth = window.innerWidth;
      viewportHeight = window.innerHeight;
      if (!position && pointerId === null) return;
      cancelDrag();
      const hadPosition = position !== null;
      position = null;
      restorePosition();
      if (hadPosition) {
        try {
          GM_deleteValue(BADGE_POSITION_KEY);
        } catch {
        }
      }
    });
  }

  // src/ui/toast.ts
  function updateBadge() {
    if (window !== window.top) return;
    let b = document.getElementById("bfb-badge");
    if (!b) {
      b = document.createElement("div");
      b.id = "bfb-badge";
      document.body.appendChild(b);
    }
    b.classList.toggle("off", !CONFIG.enabled);
    const degraded = CONFIG.enabled && healthDegraded();
    b.classList.toggle("warn", degraded);
    b.title = (degraded ? "⚠ 拦截可能已失效，点击查看运行自检" : "点击打开设置") + (CONFIG.lockBadgePosition ? "；已锁定在右下角" : "；拖拽可移动");
    b.textContent = CONFIG.enabled ? `${degraded ? "⚠" : "🛡"} 已拦截 ${sessionBlocked}（共${CONFIG.blockedCount}）` : "🛡 已暂停";
    installBadgeDrag(b, () => openPanel(CONFIG.enabled && healthDegraded() ? "health" : void 0));
    setBadgeLocked(b, CONFIG.lockBadgePosition);
  }
  function toastContainer() {
    let c = document.getElementById("bfb-toasts");
    if (!c) {
      c = document.createElement("div");
      c.id = "bfb-toasts";
      c.setAttribute("role", "status");
      document.body.appendChild(c);
    }
    return c;
  }
  var PLAIN_MS = 4e3;
  var ACTION_MS = 6e3;
  var dismissArmed = false;
  function armDismissOnOutsideClick() {
    if (dismissArmed) return;
    dismissArmed = true;
    const onDown = (e) => {
      const c = document.getElementById("bfb-toasts");
      if (!c) return;
      if (e.target instanceof Node && c.contains(e.target)) return;
      c.innerHTML = "";
    };
    document.addEventListener("mousedown", onDown, true);
  }
  function toast(msg, kind = "info", action, ms) {
    if (!CONFIG.showNotifications) return;
    const t = document.createElement("div");
    t.className = "bfb-toast" + (kind !== "info" ? " " + kind : "");
    t.title = "点击关闭";
    const span = document.createElement("span");
    span.className = "bfb-toast-msg";
    span.textContent = msg;
    t.appendChild(span);
    const timeout = ms ?? (action ? ACTION_MS : PLAIN_MS);
    const timer = setTimeout(() => t.remove(), timeout);
    const close = () => {
      clearTimeout(timer);
      t.remove();
    };
    t.onclick = close;
    if (action) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "bfb-toast-act";
      b.textContent = action.label;
      b.onclick = (e) => {
        e.stopPropagation();
        close();
        action.onClick();
      };
      t.appendChild(b);
    }
    toastContainer().appendChild(t);
    armDismissOnOutsideClick();
  }

  // src/metadata-cache.ts
  var MAX = 1800;
  var TTL = 7 * 864e5;
  var entries = /* @__PURE__ */ new Map();
  var loaded = false;
  var saveTimer;
  var text = (x) => typeof x === "string" ? x.slice(0, 2e3) : "";
  var number = (x) => typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : void 0;
  function thin(key, data) {
    if (!data || typeof data !== "object") return null;
    if (key.startsWith("t:")) return Array.isArray(data) ? data.filter((x) => typeof x === "string").slice(0, 100).map(text) : null;
    if (key.startsWith("c:")) {
      const c = data.card || data;
      return { card: { mid: String(c.mid || ""), name: text(c.name), sign: text(c.sign) } };
    }
    if (!key.startsWith("v:")) return null;
    return {
      owner: { mid: String(data.owner?.mid || ""), name: text(data.owner?.name) },
      tname: text(data.tname),
      duration: number(data.duration),
      stat: { view: number(data.stat?.view), like: number(data.stat?.like) },
      is_upower_exclusive: typeof data.is_upower_exclusive === "boolean" || data.is_upower_exclusive === 0 || data.is_upower_exclusive === 1 ? !!data.is_upower_exclusive : void 0
    };
  }
  function readStored() {
    const out = /* @__PURE__ */ new Map();
    try {
      const raw = GM_getValue(METADATA_KEY, "");
      if (typeof raw !== "string" || raw.length > 25e5) return out;
      const list = JSON.parse(raw);
      if (!Array.isArray(list)) return out;
      for (const row of list.slice(0, MAX)) {
        if (!Array.isArray(row) || typeof row[0] !== "string" || row[0].length > 100) continue;
        const [key, entry] = row;
        if (!entry || !Number.isFinite(entry.at) || entry.at > Date.now() || Date.now() - entry.at > TTL) continue;
        const data = thin(key, entry.data);
        if (data) out.set(key, { at: entry.at, data });
      }
    } catch {
    }
    return out;
  }
  function load() {
    if (loaded) return;
    loaded = true;
    for (const [key, value] of readStored()) entries.set(key, value);
  }
  function cachedMetadata(bvid, uid = "") {
    load();
    const get = (key) => {
      const e = entries.get(key);
      if (!e || Date.now() - e.at > (key.startsWith("c:") ? 864e5 : TTL)) return null;
      return e.data;
    };
    const view = bvid ? get("v:" + bvid) : null;
    return { view, tags: bvid ? get("t:" + bvid) : null, card: uid || view?.owner?.mid ? get("c:" + (uid || view.owner.mid)) : null };
  }
  function put(key, value) {
    load();
    let data = thin(key, value);
    if (!data) return;
    const old = entries.get(key);
    if (key.startsWith("v:") && old && Date.now() - old.at < TTL) {
      data = {
        ...old.data,
        ...Object.fromEntries(Object.entries(data).filter(([, x]) => x !== void 0 && x !== "")),
        owner: { mid: data.owner.mid || old.data.owner.mid, name: data.owner.name || old.data.owner.name },
        stat: { ...old.data.stat, ...Object.fromEntries(Object.entries(data.stat).filter(([, x]) => x !== void 0)) }
      };
      if (!data.tname) data.tname = old.data.tname;
    }
    if (old && JSON.stringify(old.data) === JSON.stringify(data) && Date.now() - old.at < 36e5) return;
    entries.delete(key);
    entries.set(key, { at: Date.now(), data });
    while (entries.size > MAX) entries.delete(entries.keys().next().value);
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
      saveTimer = void 0;
      const merged = readStored();
      for (const [k, e] of entries) if (!merged.has(k) || merged.get(k).at <= e.at) merged.set(k, e);
      const rows = [...merged].filter(([, e]) => Date.now() - e.at <= TTL).sort((a, b) => b[1].at - a[1].at).slice(0, MAX);
      try {
        GM_setValue(METADATA_KEY, JSON.stringify(rows));
      } catch {
      }
    }, 2e3);
  }
  function rememberFeedMetadata(info) {
    if (!info.bvid || info.isDynamic) return;
    put("v:" + info.bvid, {
      owner: { mid: info.uid, name: info.up },
      tname: info.partition,
      duration: info.duration,
      stat: { view: info.views, like: info.likes }
    });
  }
  function rememberMetadata(kind, id, data) {
    if (id && id.length <= 80) put(kind + ":" + id, data);
  }
  var isMetadataUrl = (url) => /\/x\/web-interface\/(?:wbi\/)?(?:view(?:\/detail(?:\/tag)?)?|card)(?:\?|$)/.test(url);
  function observeMetadata(url, json) {
    if (json?.code !== 0 || !json.data) return;
    try {
      const u = new URL(url, "https://api.bilibili.com");
      if (u.hostname !== "api.bilibili.com" || !isMetadataUrl(u.href)) return;
      const d = json.data;
      if (/\/card$/.test(u.pathname)) rememberMetadata("c", String(d.card?.mid || u.searchParams.get("mid") || ""), d);
      else if (/\/tag$/.test(u.pathname)) rememberMetadata("t", u.searchParams.get("bvid") || "", Array.isArray(d) ? d.map((x) => x.tag_name) : null);
      else {
        const v = d.View || d;
        const bvid = v.bvid || u.searchParams.get("bvid") || "";
        rememberMetadata("v", bvid, v);
        if (Array.isArray(d.Tags)) rememberMetadata("t", bvid, d.Tags.map((x) => x.tag_name));
        if (d.Card) rememberMetadata("c", String(d.Card.card?.mid || v.owner?.mid || ""), d.Card);
      }
    } catch {
    }
  }
  function observeInitialMetadata(state) {
    const v = state?.videoData;
    if (!v?.bvid) return;
    rememberMetadata("v", v.bvid, v);
    if (Array.isArray(state.tags)) rememberMetadata("t", v.bvid, state.tags.map((x) => x.tag_name));
    if (state.upData) rememberMetadata("c", String(state.upData.mid || v.owner?.mid || ""), state.upData);
  }

  // src/request-budget.ts
  function takeMetadataRequest() {
    const now = Date.now();
    let times;
    try {
      const raw = GM_getValue(REQUEST_BUDGET_KEY, "[]");
      if (typeof raw !== "string" || raw.length >= 5e3) return false;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || !parsed.every(Number.isFinite)) return false;
      times = parsed.filter((x) => now - x < 864e5).slice(-60);
    } catch {
      return false;
    }
    if (times.length >= 60 || times.filter((x) => now - x < 6e4).length >= 6) return false;
    try {
      GM_setValue(REQUEST_BUDGET_KEY, JSON.stringify([...times, now]));
    } catch {
      return false;
    }
    return true;
  }

  // src/api.ts
  var VIEW_CACHE_MAX = 800;
  var TAG_CACHE_MAX = 1200;
  var CARD_CACHE_MAX = 800;
  var riskGuard = {
    until: 0,
    strikes: 0,
    blocked() {
      return Date.now() < this.until;
    },
    remaining() {
      return Math.max(0, this.until - Date.now());
    },
    // 任何联网响应都喂进来：风控码→升级退避；正常码→冷却期过后清零。
    note(code) {
      if (code == null || !RISK_CODES.has(code)) {
        if (code === 0 && this.strikes && !this.blocked()) this.strikes = 0;
        return;
      }
      const wasBlocked = this.blocked();
      this.strikes = Math.min(this.strikes + 1, 6);
      const backoff = Math.min(6e4, 2e3 * 2 ** (this.strikes - 1));
      this.until = Date.now() + backoff;
      if (!wasBlocked) {
        logErr("风控熔断", `code ${code}，暂停联网 ${Math.round(backoff / 1e3)}s`);
        if (CONFIG.showRiskNotifications) {
          toast(`⚠️ 触发 B 站风控(code ${code})，已暂停联网 ${Math.round(backoff / 1e3)} 秒以保护账号`, "error");
        }
      }
    }
  };
  var canFetch = () => CONFIG.enabled && CONFIG.apiFilters && CONFIG.allowMetadataRequests;
  var API = {
    view: /* @__PURE__ */ new Map(),
    tag: /* @__PURE__ */ new Map(),
    card: /* @__PURE__ */ new Map(),
    queue: [],
    active: 0,
    waiting: false,
    CONCURRENCY: 1,
    DELAY: 1e3
  };
  function apiPump() {
    if (riskGuard.blocked()) {
      if (!API.waiting) {
        API.waiting = true;
        setTimeout(() => {
          API.waiting = false;
          apiPump();
        }, riskGuard.remaining() + 50);
      }
      return;
    }
    while (API.active < API.CONCURRENCY && API.queue.length) {
      const task = API.queue.shift();
      API.active++;
      const started = task(() => {
        setTimeout(() => {
          API.active--;
          apiPump();
        }, API.DELAY);
      });
      if (!started) API.active--;
    }
  }
  function apiEnqueue(task) {
    API.queue.push(task);
    apiPump();
  }
  function gmGet(url, cb) {
    let settled = false;
    const finish = (data) => {
      if (settled) return;
      settled = true;
      cb(data);
    };
    const fail = () => finish(null);
    try {
      const sent = gmRequest({
        method: "GET",
        url,
        withCredentials: true,
        timeout: 12e3,
        onload: (r) => {
          if (settled) return;
          try {
            const j = JSON.parse(r.responseText);
            riskGuard.note(j?.code);
            finish(j);
          } catch {
            fail();
          }
        },
        onerror: fail,
        ontimeout: fail,
        onabort: fail
      });
      if (!sent) fail();
    } catch {
      fail();
    }
  }
  var RETRY_AFTER_MS = 3e4;
  var COOLDOWN_MAX = 2e3;
  var cooldown = /* @__PURE__ */ new Map();
  function inCooldown(k) {
    const until = cooldown.get(k);
    if (until === void 0) return false;
    if (Date.now() < until) return true;
    cooldown.delete(k);
    return false;
  }
  var inflight = /* @__PURE__ */ new Map();
  function cachedGet(cache, cap, ns, key, url, pick, cb, deadline, manual = false) {
    if (!key) return cb(null);
    if (cache.has(key)) return cb(cache.get(key));
    const local = cachedMetadata(ns === "c:" ? "" : key, ns === "c:" ? key : "");
    const known = ns === "v:" ? local.view : ns === "t:" ? local.tags : local.card;
    if (!manual && known && (ns !== "v:" || !CONFIG.apiFilters || !CONFIG.allowMetadataRequests)) return cb(known);
    if (!manual && !canFetch()) return cb(null);
    if (deadline !== void 0 && (Date.now() >= deadline || riskGuard.blocked())) return cb(null);
    if (inCooldown(ns + key)) return cb(null);
    const flightKey = ns + key;
    const waiting = inflight.get(flightKey);
    if (waiting) {
      waiting.callbacks.push(cb);
      waiting.manual ||= manual;
      waiting.deadline = waiting.deadline == null || deadline == null ? void 0 : Math.max(waiting.deadline, deadline);
      return;
    }
    const flight = { callbacks: [cb], manual, deadline };
    inflight.set(flightKey, flight);
    const settle = (d) => {
      inflight.delete(flightKey);
      for (const f of flight.callbacks) {
        try {
          f(d);
        } catch (e) {
          logErr("取数回调", e);
        }
      }
    };
    apiEnqueue((done) => {
      if (flight.deadline !== void 0 && Date.now() >= flight.deadline || !flight.manual && (!canFetch() || !takeMetadataRequest())) {
        settle(null);
        return false;
      }
      gmGet(url, (j) => {
        let d = null;
        try {
          if (j?.code === 0) d = pick(j) ?? null;
          if (d) rememberMetadata(ns[0], key, d);
        } catch (e) {
          logErr("取数解析", e);
        } finally {
          if (d || j?.code === -404) capMapSet(cache, key, d, cap);
          else capMapSet(cooldown, flightKey, Date.now() + RETRY_AFTER_MS, COOLDOWN_MAX);
          settle(d);
          done();
        }
      });
      return true;
    });
  }
  function fetchView(bvid, cb, deadline, manual = false) {
    cachedGet(API.view, VIEW_CACHE_MAX, "v:", bvid, "https://api.bilibili.com/x/web-interface/view?bvid=" + encodeURIComponent(bvid), (j) => j.data, (d) => {
      if (d && d.owner && d.owner.mid && d.owner.name && CONFIG.uidNames[String(d.owner.mid)] === void 0) {
        setUidName(d.owner.mid, d.owner.name);
        scheduleStatsSave();
      }
      cb(d);
    }, deadline, manual);
  }
  function fetchTags(bvid, cb, deadline) {
    cachedGet(
      API.tag,
      TAG_CACHE_MAX,
      "t:",
      bvid,
      "https://api.bilibili.com/x/web-interface/view/detail/tag?bvid=" + encodeURIComponent(bvid),
      (j) => Array.isArray(j.data) ? j.data.map((x) => x.tag_name).filter(Boolean) : null,
      cb,
      deadline
    );
  }
  function fetchCard(mid, cb, deadline) {
    cachedGet(API.card, CARD_CACHE_MAX, "c:", mid, "https://api.bilibili.com/x/web-interface/card?mid=" + encodeURIComponent(mid), (j) => j.data, cb, deadline);
  }
  function cachedUid(bvid) {
    const d = bvid && (API.view.get(bvid) || cachedMetadata(bvid).view);
    return d && d.owner && d.owner.mid ? String(d.owner.mid) : "";
  }

  // src/match/t2s.ts
  var T2S_PAIRS = "丟丢並并乾干亂乱亙亘亞亚佇伫佈布佔占併并來来侖仑侶侣侷局俁俣係系俔伣俠侠俥伡俬私倀伥倆俩倈俫倉仓個个們们倖幸倫伦偉伟側侧偵侦偽伪傑杰傖伧傘伞備备傢家傭佣傯偬傳传傴伛債债傷伤傾倾僂偻僅仅僉佥僑侨僕仆僞伪僥侥僨偾僱雇價价儀仪儁俊儂侬億亿儈侩儉俭儎傤儐傧儔俦儕侪儘尽償偿優优儲储儷俪儺傩儻傥儼俨兇凶兌兑兒儿兗兖內内兩两冊册冑胄冪幂凈净凍冻凜凛凱凯別别刪删剄刭則则剋克剎刹剗刬剛刚剝剥剮剐剴剀創创剷铲劃划劄札劇剧劉刘劊刽劌刿劍剑劑剂勁劲動动務务勛勋勝胜勞劳勢势勩勚勱劢勳勋勵励勸劝勻匀匭匦匯汇匱匮區区協协卹恤卻却卽即厙厍厠厕厤历厭厌厲厉厴厣參参叄叁叢丛吒咤吳吴吶呐呂吕咼呙員员唄呗唸念問问啓启啞哑啟启啢唡喚唤喪丧喫吃喬乔單单喲哟嗆呛嗇啬嗊唝嗎吗嗚呜嗩唢嗶哔嘆叹嘍喽嘓啯嘔呕嘖啧嘗尝嘜唛嘩哗嘮唠嘯啸嘰叽嘵哓嘸呒嘽啴噁恶噓嘘噝咝噠哒噥哝噦哕噯嗳噲哙噴喷噸吨噹当嚀咛嚇吓嚌哜嚐尝嚕噜嚙啮嚥咽嚦呖嚨咙嚮向嚲亸嚳喾嚴严嚶嘤囀啭囁嗫囂嚣囅冁囈呓囉啰囌苏囑嘱囪囱圇囵國国圍围園园圓圆圖图團团垻坝埡垭埰采執执堅坚堊垩堖垴堝埚堯尧報报場场塊块塋茔塏垲塒埘塗涂塚冢塢坞塤埙塵尘塹堑墊垫墜坠墮堕墰坛墳坟墶垯墻墙墾垦壇坛壋垱壎埙壓压壘垒壙圹壚垆壜坛壞坏壟垄壠垅壢坜壩坝壪塆壯壮壺壶壼壸壽寿夠够夢梦夥伙夾夹奐奂奧奥奩奁奪夺奬奖奮奋奼姹妝妆姍姗姦奸娛娱婁娄婦妇婭娅媧娲媯妫媼媪媽妈嫋袅嫗妪嫵妩嫺娴嫻娴嫿婳嬀妫嬃媭嬈娆嬋婵嬌娇嬙嫱嬡嫒嬤嬷嬪嫔嬰婴嬸婶孃娘孌娈孫孙學学孿孪宮宫寀采寢寝實实寧宁審审寫写寬宽寵宠寶宝將将專专尋寻對对導导尷尴屆届屍尸屓屃屜屉屢屡層层屨屦屬属岡冈峯峰峴岘島岛峽峡崍崃崑昆崗岗崙仑崢峥崬岽嵐岚嵗岁嶁嵝嶄崭嶇岖嶔嵚嶗崂嶠峤嶢峣嶧峄嶨峃嶮崄嶸嵘嶺岭嶼屿嶽岳巋岿巒峦巔巅巖岩巰巯巹卺帥帅師师帳帐帶带幀帧幃帏幗帼幘帻幟帜幣币幫帮幬帱幷并幹干幾几庫库廁厕廂厢廄厩廈厦廎庼廕荫廚厨廝厮廟庙廠厂廡庑廢废廣广廩廪廬庐廳厅弒弑弔吊弳弪張张強强彆别彈弹彌弥彎弯彔录彙汇彠彟彥彦彫雕彲彨彿佛後后徑径從从徠徕復复徵征徹彻恆恒恥耻悅悦悞悮悵怅悶闷悽凄惡恶惱恼惲恽惻恻愛爱愜惬愨悫愴怆愷恺愾忾慄栗態态慍愠慘惨慚惭慟恸慣惯慤悫慪怄慫怂慮虑慳悭慶庆慼戚慾欲憂忧憊惫憐怜憑凭憒愦憖慭憚惮憤愤憫悯憮怃憲宪憶忆懇恳應应懌怿懍懔懞蒙懟怼懣懑懨恹懲惩懶懒懷怀懸悬懺忏懼惧懾慑戀恋戇戆戔戋戧戗戩戬戰战戱戯戲戏戶户扞捍拋抛拚拼挩捝挱挲挾挟捨舍捫扪捱挨捲卷掃扫掄抡掗挜掙挣掛挂採采揀拣揚扬換换揮挥揯搄損损搖摇搗捣搧扇搵揾搶抢摑掴摜掼摟搂摯挚摳抠摶抟摺折摻掺撈捞撏挦撐撑撓挠撟挢撣掸撥拨撫抚撲扑撳揿撻挞撾挝撿捡擁拥擄掳擇择擊击擋挡擔担據据擠挤擡抬擣捣擬拟擯摈擰拧擱搁擲掷擴扩擷撷擺摆擻擞擼撸擾扰攄摅攆撵攏拢攔拦攖撄攙搀攛撺攜携攝摄攢攒攣挛攤摊攪搅攬揽敎教敓敚敗败敘叙敵敌數数斂敛斃毙斆敩斕斓斬斩斷断於于旂旗旣既昇升時时晉晋晝昼暈晕暉晖暘旸暢畅暫暂曄晔曆历曇昙曉晓曏向曖暧曠旷曨昽曬晒書书會会朧胧朮术東东枴拐柵栅柺拐査查桿杆梔栀梘枧條条梟枭梲棁棄弃棊棋棖枨棗枣棟栋棧栈棲栖棶梾椏桠楊杨楓枫楨桢業业極极榘矩榦干榪杩榮荣榲榅榿桤構构槍枪槓杠槤梿槧椠槨椁槮椮槳桨槶椢槼椝樁桩樂乐樅枞樑梁樓楼標标樞枢樣样樧榝樳桪樸朴樹树樺桦樿椫橈桡橋桥機机橢椭橫横檁檩檉柽檔档檜桧檟槚檢检檣樯檮梼檯台檳槟檸柠檻槛櫃柜櫓橹櫚榈櫛栉櫝椟櫞橼櫟栎櫥橱櫧槠櫨栌櫪枥櫫橥櫬榇櫱蘖櫳栊櫸榉櫻樱欄栏欅榉權权欏椤欒栾欖榄欞棂欽钦歎叹歐欧歟欤歡欢歲岁歷历歸归歿殁殘残殞殒殤殇殫殚殭僵殮殓殯殡殲歼殺杀殻壳殼壳毀毁毆殴毿毵氂牦氈毡氌氇氣气氫氢氬氩氳氲氾泛汎泛汙污決决沒没沖冲況况泝溯洩泄洶汹浹浃涇泾涗涚涼凉淒凄淚泪淥渌淨净淩凌淪沦淵渊淶涞淺浅渙涣減减渢沨渦涡測测渾浑湊凑湞浈湧涌湯汤溈沩準准溝沟溫温溮浉溳涢溼湿滄沧滅灭滌涤滎荥滙汇滬沪滯滞滲渗滷卤滸浒滻浐滾滚滿满漁渔漊溇漚沤漢汉漣涟漬渍漲涨漵溆漸渐漿浆潁颍潑泼潔洁潙沩潛潜潤润潯浔潰溃潷滗潿涠澀涩澆浇澇涝澐沄澗涧澠渑澤泽澦滪澩泶澮浍澱淀濁浊濃浓濕湿濘泞濚溁濛蒙濜浕濟济濤涛濫滥濰潍濱滨濺溅濼泺濾滤瀂澛瀅滢瀆渎瀉泻瀋沈瀏浏瀕濒瀘泸瀝沥瀟潇瀠潆瀦潴瀧泷瀨濑瀰弥瀲潋瀾澜灃沣灄滠灑洒灕漓灘滩灝灏灣湾灤滦灧滟灩滟災灾為为烏乌烴烃無无煉炼煒炜煙烟煢茕煥焕煩烦煬炀熅煴熒荧熗炝熱热熲颎熾炽燁烨燈灯燉炖燒烧燙烫燜焖營营燦灿燬毁燭烛燴烩燻熏燼烬燾焘爍烁爐炉爛烂爭争爲为爺爷爾尔牀床牆墙牘牍牴抵牽牵犖荦犛牦犢犊犧牺狀状狹狭狽狈猙狰猶犹猻狲獁犸獃呆獄狱獅狮獎奖獨独獪狯獫猃獮狝獰狞獲获獵猎獷犷獸兽獺獭獻献獼猕玀猡現现琱雕琺珐琿珲瑋玮瑒玚瑣琐瑤瑶瑩莹瑪玛瑲玱璉琏璡琎璣玑璦瑷璫珰環环璵玙璸瑸璽玺璿璇瓊琼瓏珑瓔璎瓚瓒甌瓯甕瓮產产産产畝亩畢毕畫画異异畵画當当疇畴疊叠痙痉痠酸痾疴瘂痖瘋疯瘍疡瘓痪瘞瘗瘡疮瘧疟瘮瘆瘲疭瘺瘘瘻瘘療疗癆痨癇痫癉瘅癒愈癘疠癟瘪癡痴癢痒癤疖癥症癧疬癩癞癬癣癭瘿癮瘾癰痈癱瘫癲癫發发皁皂皚皑皰疱皸皲皺皱盃杯盜盗盞盏盡尽監监盤盘盧卢盪荡眞真眥眦眾众睏困睜睁睞睐瞘眍瞞瞒瞶瞆瞼睑矇蒙矓眬矚瞩矯矫硃朱硜硁硤硖硨砗硯砚碕埼碩硕碭砀碸砜確确碼码磑硙磚砖磠硵磣碜磧碛磯矶磽硗礄硚礎础礙碍礦矿礪砺礫砾礬矾礱砻祕秘祿禄禍祸禎祯禕祎禡祃禦御禪禅禮礼禰祢禱祷禿秃秈籼稅税稈秆稜棱稟禀種种稱称穀谷穌稣積积穎颖穠秾穡穑穢秽穩稳穫获穭穞窩窝窪洼窮穷窯窑窵窎窶窭窺窥竄窜竅窍竇窦竈灶竊窃竪竖競竞筆笔筍笋筧笕箇个箋笺箏筝箚札節节範范築筑篋箧篔筼篠筿篤笃篩筛篳筚簀箦簍篓簑蓑簞箪簡简簣篑簫箫簹筜簽签簾帘籃篮籌筹籙箓籛篯籜箨籟籁籠笼籤签籩笾籪簖籬篱籮箩籲吁粵粤糉粽糝糁糞粪糧粮糰团糲粝糴籴糶粜糹纟糾纠紀纪紂纣約约紅红紆纡紇纥紈纨紉纫紋纹納纳紐纽紓纾純纯紕纰紖纼紗纱紘纮紙纸級级紛纷紜纭紝纴紡纺紮扎細细紱绂紲绁紳绅紵纻紹绍紺绀紼绋紿绐絀绌終终絃弦組组絆绊絎绗結结絕绝絛绦絝绔絞绞絡络絢绚給给絨绒絰绖統统絲丝絳绛絶绝絹绢綁绑綃绡綆绠綈绨綉绣綌绤綏绥綑捆經经綜综綞缍綠绿綢绸綣绻綫线綬绶維维綯绹綰绾綱纲網网綳绷綴缀綵彩綸纶綹绺綺绮綻绽綽绰綾绫綿绵緄绲緇缁緊紧緋绯緑绿緒绪緓绬緔绱緗缃緘缄緙缂線线緝缉緞缎締缔緡缗緣缘緦缌編编緩缓緬缅緯纬緱缑緲缈練练緶缏緹缇緻致緼缊縈萦縉缙縊缢縋缒縐绉縑缣縕缊縗缞縛缚縝缜縞缟縟缛縣县縧绦縫缝縭缡縮缩縱纵縲缧縴纤縵缦縶絷縷缕縹缥總总績绩繃绷繅缫繆缪繒缯織织繕缮繚缭繞绕繡绣繢缋繩绳繪绘繫系繭茧繮缰繯缳繰缲繳缴繹绎繼继繽缤繾缱纇颣纈缬纊纩續续纍累纏缠纓缨纔才纖纤纘缵纜缆缽钵罈坛罌罂罎坛罰罚罵骂罷罢羅罗羆罴羈羁羋芈羣群羥羟羨羡義义羶膻習习翫玩翬翚翹翘翽翙耬耧耮耢聖圣聞闻聯联聰聪聲声聳耸聵聩聶聂職职聹聍聽听聾聋肅肃脅胁脈脉脛胫脣唇脩修脫脱脹胀腎肾腖胨腡脶腦脑腫肿腳脚腸肠膃腽膕腘膚肤膠胶膩腻膽胆膾脍膿脓臉脸臍脐臏膑臘腊臚胪臟脏臠脔臢臜臥卧臨临臺台與与興兴舉举舊旧舖铺舘馆艙舱艤舣艦舰艫舻艱艰艷艳芻刍苧苎茲兹荊荆莊庄莖茎莢荚莧苋華华菴庵菸烟萇苌萊莱萬万萴荝萵莴葉叶葒荭葤荮葦苇葯药葷荤蒐搜蒓莼蒔莳蒕蒀蒞莅蒼苍蓀荪蓆席蓋盖蓮莲蓯苁蓴莼蓽荜蔔卜蔘参蔞蒌蔣蒋蔥葱蔦茑蔭荫蕁荨蕆蒇蕎荞蕒荬蕓芸蕕莸蕘荛蕢蒉蕩荡蕪芜蕭萧蕷蓣薀蕰薈荟薊蓟薌芗薑姜薔蔷薘荙薟莶薦荐薩萨薴苧薹苔薺荠藍蓝藎荩藝艺藥药藪薮藴蕴藶苈藹蔼藺蔺蘀萚蘄蕲蘆芦蘇苏蘊蕴蘋苹蘚藓蘞蔹蘢茏蘭兰蘺蓠蘿萝虆蔂處处虛虚虜虏號号虧亏虯虬蛺蛱蛻蜕蜆蚬蝕蚀蝟猬蝦虾蝨虱蝸蜗螄蛳螞蚂螢萤螻蝼螿螀蟄蛰蟈蝈蟎螨蟣虮蟬蝉蟯蛲蟲虫蟶蛏蟻蚁蠁蚃蠅蝇蠆虿蠍蝎蠐蛴蠑蝾蠔蚝蠟蜡蠣蛎蠨蟏蠱蛊蠶蚕蠻蛮衆众衊蔑術术衕同衚胡衛卫衝冲袞衮袷夹裊袅裏里補补裝装裡里製制複复褌裈褘袆褲裤褳裢褸褛褻亵襇裥襉裥襏袯襖袄襝裣襠裆襤褴襪袜襬摆襯衬襲袭襴襕覈核見见覎觃規规覓觅視视覘觇覡觋覥觍覦觎親亲覬觊覯觏覲觐覷觑覺觉覽览覿觌觀观觴觞觶觯觸触訁讠訂订訃讣計计訊讯訌讧討讨訐讦訒讱訓训訕讪訖讫託托記记訛讹訝讶訟讼訣诀訥讷訩讻訪访設设許许訴诉訶诃診诊註注証证詁诂詆诋詎讵詐诈詒诒詔诏評评詖诐詗诇詘诎詛诅詞词詠咏詡诩詢询詣诣試试詩诗詫诧詬诟詭诡詮诠詰诘話话該该詳详詵诜詼诙詿诖誄诔誅诛誆诓誇夸誌志認认誑诳誒诶誕诞誘诱誚诮語语誠诚誡诫誣诬誤误誥诰誦诵誨诲說说説说誰谁課课誶谇誹诽誼谊誾訚調调諂谄諄谆談谈諉诿請请諍诤諏诹諑诼諒谅論论諗谂諛谀諜谍諝谞諞谝諡谥諢诨諤谔諦谛諧谐諫谏諭谕諮咨諱讳諳谙諶谌諷讽諸诸諺谚諼谖諾诺謀谋謁谒謂谓謄誊謅诌謊谎謎谜謐谧謔谑謖谡謗谤謙谦謚谥講讲謝谢謠谣謡谣謨谟謫谪謬谬謭谫謳讴謹谨謾谩譁哗證证譎谲譏讥譖谮識识譙谯譚谭譜谱譟噪譫谵譭毁譯译議议譴谴護护譸诪譽誉譾谫讀读讅谉變变讋詟讎雠讒谗讓让讕谰讖谶讚赞讜谠讞谳谿溪豈岂豎竖豐丰豔艳豬猪豶豮貍狸貓猫貝贝貞贞貟贠負负財财貢贡貧贫貨货販贩貪贪貫贯責责貯贮貰贳貲赀貳贰貴贵貶贬買买貸贷貺贶費费貼贴貽贻貿贸賀贺賁贲賂赂賃赁賄贿賅赅資资賈贾賊贼賑赈賒赊賓宾賕赇賙赒賚赉賜赐賞赏賠赔賡赓賢贤賣卖賤贱賦赋賧赕質质賫赍賬账賭赌賴赖賵赗賺赚賻赙購购賽赛賾赜贄贽贅赘贇赟贈赠贊赞贋赝贍赡贏赢贐赆贓赃贔赑贖赎贗赝贛赣贜赃赬赪趕赶趙赵趨趋趲趱跡迹踐践踰逾踴踊蹌跄蹕跸蹟迹蹠跖蹣蹒蹤踪蹺跷躂跶躉趸躊踌躋跻躍跃躑踯躒跞躓踬躕蹰躚跹躡蹑躥蹿躦躜躪躏軀躯車车軋轧軌轨軍军軑轪軒轩軔轫軛轭軟软軤轷軫轸軲轱軸轴軹轵軺轺軻轲軼轶軾轼較较輅辂輇辁輈辀載载輊轾輒辄輓挽輔辅輕轻輛辆輜辎輝辉輞辋輟辍輥辊輦辇輩辈輪轮輬辌輯辑輳辏輸输輻辐輼辒輾辗輿舆轀辒轂毂轄辖轅辕轆辘轉转轍辙轎轿轔辚轟轰轡辔轢轹轤轳辦办辭辞辮辫辯辩農农迴回逕径這这連连週周進进遊游運运過过達达違违遙遥遜逊遞递遠远遡溯適适遲迟遶绕遷迁選选遺遗遼辽邁迈還还邇迩邊边邏逻邐逦郟郏郵邮鄆郓鄉乡鄒邹鄔邬鄖郧鄧邓鄭郑鄰邻鄲郸鄴邺鄶郐鄺邝酇酂酈郦醃腌醖酝醜丑醞酝醟蒏醣糖醫医醬酱醱酦釀酿釁衅釃酾釅酽釋释釐厘釒钅釓钆釔钇釕钌釗钊釘钉釙钋針针釣钓釤钐釦扣釧钏釩钒釵钗釷钍釹钕釺钎鈀钯鈁钫鈃钘鈄钭鈅钥鈈钚鈉钠鈍钝鈎钩鈐钤鈑钣鈒钑鈔钞鈕钮鈞钧鈡钟鈣钙鈥钬鈦钛鈧钪鈮铌鈰铈鈳钶鈴铃鈷钴鈸钹鈹铍鈺钰鈽钸鈾铀鈿钿鉀钾鉅巨鉆钻鉈铊鉉铉鉋铇鉍铋鉑铂鉕钷鉗钳鉚铆鉛铅鉞钺鉢钵鉤钩鉦钲鉬钼鉭钽鉳锫鉶铏鉸铰鉺铒鉻铬鉿铪銀银銃铳銅铜銍铚銑铣銓铨銖铢銘铭銚铫銛铦銜衔銠铑銣铷銥铱銦铟銨铵銩铥銪铕銫铯銬铐銱铞銳锐銷销銹锈銻锑銼锉鋁铝鋃锒鋅锌鋇钡鋌铤鋏铗鋒锋鋙铻鋝锊鋟锓鋣铘鋤锄鋥锃鋦锔鋨锇鋩铓鋪铺鋭锐鋮铖鋯锆鋰锂鋱铽鋶锍鋸锯鋼钢錁锞錄录錆锖錇锫錈锩錏铔錐锥錒锕錕锟錘锤錙锱錚铮錛锛錟锬錠锭錡锜錢钱錦锦錨锚錩锠錫锡錮锢錯错録录錳锰錶表錸铼錼镎鍀锝鍁锨鍃锪鍅钫鍆钔鍇锴鍈锳鍊炼鍋锅鍍镀鍔锷鍘铡鍚钖鍛锻鍠锽鍤锸鍥锲鍩锘鍬锹鍰锾鍵键鍶锶鍺锗鍼针鍾钟鎂镁鎄锿鎇镅鎊镑鎌镰鎔镕鎖锁鎘镉鎚锤鎛镈鎡镃鎢钨鎣蓥鎦镏鎧铠鎩铩鎪锼鎬镐鎭镇鎮镇鎰镒鎲镋鎳镍鎵镓鎶鿔鎸镌鎿镎鏃镞鏇旋鏈链鏌镆鏍镙鏐镠鏑镝鏗铿鏘锵鏜镗鏝镘鏞镛鏟铲鏡镜鏢镖鏤镂鏨錾鏰镚鏵铧鏷镤鏹镪鏽锈鐃铙鐋铴鐐镣鐒铹鐓镦鐔镡鐘钟鐙镫鐝镢鐠镨鐦锎鐧锏鐨镄鐫镌鐮镰鐲镯鐳镭鐵铁鐶镮鐸铎鐺铛鐿镱鑄铸鑊镬鑌镔鑑鉴鑒鉴鑔镲鑕锧鑞镴鑠铄鑣镳鑥镥鑭镧鑰钥鑱镵鑲镶鑷镊鑹镩鑼锣鑽钻鑾銮鑿凿钁镢钂镋長长門门閂闩閃闪閆闫閈闬閉闭開开閌闶閎闳閏闰閑闲閒闲間间閔闵閘闸閡阂閣阁閤合閥阀閨闺閩闽閫阃閬阆閭闾閱阅閲阅閶阊閹阉閻阎閼阏閽阍閾阈閿阌闃阒闆板闇暗闈闱闊阔闋阕闌阑闍阇闐阗闒阘闓闿闔阖闕阙闖闯關关闞阚闠阓闡阐闢辟闤阛闥闼陘陉陝陕陞升陣阵陰阴陳陈陸陆陽阳隉陧隊队階阶隕陨際际隨随險险隯陦隱隐隴陇隸隶隻只雋隽雖虽雙双雛雏雜杂雞鸡離离難难雲云電电霑沾霢霡霧雾霽霁靂雳靄霭靆叇靈灵靉叆靚靓靜静靝靔靦腼靨靥鞏巩鞝绱鞦秋鞽鞒韁缰韃鞑韆千韉鞯韋韦韌韧韍韨韓韩韙韪韜韬韝鞲韞韫韻韵響响頁页頂顶頃顷項项順顺頇顸須须頊顼頌颂頎颀頏颃預预頑顽頒颁頓顿頗颇領领頜颌頡颉頤颐頦颏頭头頮颒頰颊頲颋頴颕頷颔頸颈頹颓頻频頽颓顆颗題题額额顎颚顏颜顒颙顓颛顔颜願愿顙颡顛颠類类顢颟顥颢顧顾顫颤顬颥顯显顰颦顱颅顳颞顴颧風风颭飐颮飑颯飒颱台颳刮颶飓颸飔颺飏颻飖颼飕飀飗飄飘飆飙飈飚飛飞飠饣飢饥飣饤飥饦飩饨飪饪飫饫飭饬飯饭飱飧飲饮飴饴飼饲飽饱飾饰飿饳餃饺餄饸餅饼餈糍餉饷養养餌饵餎饹餏饻餑饽餒馁餓饿餕馂餖饾餘余餚肴餛馄餜馃餞饯餡馅館馆餬糊餱糇餳饧餵喂餶馉餷馇餺馎餼饩餾馏餿馊饁馌饃馍饅馒饈馐饉馑饊馓饋馈饌馔饑饥饒饶饗飨饜餍饞馋饢馕馬马馭驭馮冯馱驮馳驰馴驯馹驲駁驳駐驻駑驽駒驹駔驵駕驾駘骀駙驸駛驶駝驼駟驷駡骂駢骈駭骇駰骃駱骆駸骎駿骏騁骋騂骍騅骓騌骔騍骒騎骑騏骐騖骛騙骗騤骙騫骞騭骘騮骝騰腾騶驺騷骚騸骟騾骡驀蓦驁骜驂骖驃骠驄骢驅驱驊骅驌骕驍骁驏骣驕骄驗验驚惊驛驿驟骤驢驴驤骧驥骥驦骦驪骊驫骉骯肮髏髅髒脏體体髕髌髖髋髮发鬆松鬍胡鬚须鬢鬓鬥斗鬧闹鬨哄鬩阋鬮阄鬱郁鬹鬶魎魉魘魇魚鱼魛鱽魢鱾魨鲀魯鲁魴鲂魷鱿魺鲄鮁鲅鮃鲆鮊鲌鮋鲉鮍鲏鮎鲇鮐鲐鮑鲍鮒鲋鮓鲊鮚鲒鮜鲘鮝鲞鮞鲕鮦鲖鮪鲔鮫鲛鮭鲑鮮鲜鮳鲓鮶鲪鮺鲝鯀鲧鯁鲠鯇鲩鯉鲤鯊鲨鯒鲬鯔鲻鯕鲯鯖鲭鯗鲞鯛鲷鯝鲴鯡鲱鯢鲵鯤鲲鯧鲳鯨鲸鯪鲮鯫鲰鯰鲶鯴鲺鯷鳀鯽鲫鯿鳊鰁鳈鰂鲗鰃鳂鰈鲽鰉鳇鰍鳅鰏鲾鰐鳄鰒鳆鰓鳃鰛鳁鰜鳒鰟鳑鰠鳋鰣鲥鰥鳏鰨鳎鰩鳐鰭鳍鰮鳁鰱鲢鰲鳌鰳鳓鰵鳘鰷鲦鰹鲣鰺鲹鰻鳗鰼鳛鰾鳔鱂鳉鱅鳙鱈鳕鱉鳖鱒鳟鱔鳝鱖鳜鱗鳞鱘鲟鱝鲼鱟鲎鱠鲙鱣鳣鱤鳡鱧鳢鱨鲿鱭鲚鱯鳠鱷鳄鱸鲈鱺鲡鳥鸟鳧凫鳩鸠鳬凫鳲鸤鳳凤鳴鸣鳶鸢鴆鸩鴇鸨鴉鸦鴒鸰鴕鸵鴛鸳鴝鸲鴞鸮鴟鸱鴣鸪鴦鸯鴨鸭鴯鸸鴰鸹鴴鸻鴻鸿鴿鸽鵂鸺鵃鸼鵐鹀鵑鹃鵒鹆鵓鹁鵜鹈鵝鹅鵠鹄鵡鹉鵪鹌鵬鹏鵮鹐鵯鹎鵰雕鵲鹊鵷鹓鵾鹍鶇鸫鶉鹑鶊鹒鶓鹋鶖鹙鶘鹕鶚鹗鶡鹖鶥鹛鶩鹜鶬鸧鶯莺鶲鹟鶴鹤鶹鹠鶺鹡鶻鹘鶼鹣鶿鹚鷀鹚鷁鹢鷂鹞鷄鸡鷊鹝鷓鹧鷖鹥鷗鸥鷙鸷鷚鹨鷥鸶鷦鹪鷫鹔鷯鹩鷲鹫鷳鹇鷴鹇鷸鹬鷹鹰鷺鹭鷽鸴鸇鹯鸌鹱鸏鹲鸕鸬鸘鹴鸚鹦鸛鹳鸝鹂鸞鸾鹵卤鹹咸鹺鹾鹼碱鹽盐麗丽麥麦麩麸麪面麫面麯曲麴曲麵面麼么麽么黃黄黌黉點点黨党黲黪黴霉黶黡黷黩黽黾黿鼋鼂鼌鼉鼍鼕冬鼴鼹齊齐齋斋齎赍齏齑齒齿齔龀齕龁齗龂齙龅齜龇齟龃齠龆齡龄齣出齦龈齧啮齪龊齬龉齲龋齶腭齷龌龍龙龎厐龐庞龔龚龕龛龜龟鿓鿒";

  // src/match/normalize.ts
  var lc = (s) => (s || "").toString().trim().toLowerCase();
  function toHalfWidth(s) {
    return (s || "").toString().replace(/[\uFF01-\uFF5E]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 65248)).replace(/\u3000/g, " ");
  }
  var escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  var INVISIBLE_RE = /[\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g;
  var stripInvisible = (s) => (s || "").toString().replace(INVISIBLE_RE, "");
  var SEP_RE = /[\s_.·・･﹒。,，、;；:：!！?？~～^*"'`|｜/\\()（）【】<>《》[\]—-]+/g;
  var getFuzzy = () => false;
  function configureFuzzy(fn) {
    getFuzzy = fn;
  }
  var getTrad = () => false;
  function configureTradNorm(fn) {
    getTrad = fn;
  }
  var t2sMap = null;
  var t2sRe = null;
  function buildT2S() {
    t2sMap = /* @__PURE__ */ new Map();
    let cls = "";
    for (let i = 0; i + 1 < T2S_PAIRS.length; i += 2) {
      t2sMap.set(T2S_PAIRS[i], T2S_PAIRS[i + 1]);
      cls += T2S_PAIRS[i];
    }
    t2sRe = new RegExp("[" + cls + "]", "g");
  }
  function toSimplified(s) {
    if (!t2sRe) buildT2S();
    return t2sRe.test(s) ? (t2sRe.lastIndex = 0, s.replace(t2sRe, (c) => t2sMap.get(c) || c)) : s;
  }
  var memoSrc;
  var memoFuzzy;
  var memoTrad;
  var memoOut = "";
  function normMatch(s) {
    const fuzzy = getFuzzy();
    const trad = getTrad();
    if (s === memoSrc && fuzzy === memoFuzzy && trad === memoTrad) return memoOut;
    let t = stripInvisible(toHalfWidth(s)).toLowerCase();
    if (trad) t = toSimplified(t);
    if (fuzzy) t = t.replace(SEP_RE, "");
    memoSrc = s;
    memoFuzzy = fuzzy;
    memoTrad = trad;
    memoOut = t;
    return t;
  }
  var MAX_REGEX_LEN = 1e3;
  function looksCatastrophic(src) {
    return /\((?:[^()]*[*+]|[^()]*\{\d+,\}?)[^()]*\)\s*(?:[*+]|\{\d+,\}?)/.test(src);
  }
  function regexRejectReason(body) {
    if (body.length > MAX_REGEX_LEN) return `模式体超过 ${MAX_REGEX_LEN} 字符`;
    if (looksCatastrophic(body)) return "疑似灾难性回溯（量词套在含无界量词的分组上，如 (a+)+），可能卡死页面";
    return null;
  }
  function ruleLines(lines) {
    if (!Array.isArray(lines)) return [];
    return lines.filter((x) => typeof x === "string");
  }
  function compileLines(lines) {
    const plainParts = [];
    const plainSrc = [];
    const plainNorm = [];
    const regexes = [];
    const regexSrc = [];
    for (const raw of ruleLines(lines)) {
      const line = raw.trim();
      if (!line) continue;
      const m = line.match(/^\/(.*)\/([a-z]*)$/);
      if (m) {
        if (regexRejectReason(m[1])) continue;
        try {
          const flags = (m[2] || "i").replace(/[gy]/g, "");
          regexes.push(new RegExp(m[1], flags.includes("i") ? flags : flags + "i"));
          regexSrc.push(line);
        } catch (e) {
        }
      } else {
        const w = normMatch(line);
        if (w) {
          plainParts.push(escapeRe(w));
          plainSrc.push(line);
          plainNorm.push(w);
        }
      }
    }
    let plain = null;
    if (plainParts.length) {
      try {
        plain = new RegExp(plainParts.join("|"), "i");
      } catch (e) {
      }
    }
    return { plain, regexes, empty: !plain && !regexes.length, plainSrc, plainNorm, regexSrc };
  }
  function textHit(text2, matcher) {
    if (!text2 || !matcher) return false;
    if (matcher.plain && matcher.plain.test(normMatch(text2))) return true;
    if (matcher.regexes.length) {
      let t = stripInvisible(text2);
      if (getTrad()) t = toSimplified(t);
      for (const r of matcher.regexes) if (r.test(t)) return true;
    }
    return false;
  }
  function whichHit(text2, matcher) {
    if (!text2 || !matcher) return null;
    if (matcher.plain) {
      const t = normMatch(text2);
      for (let i = 0; i < matcher.plainNorm.length; i++) {
        if (t.includes(matcher.plainNorm[i])) return matcher.plainSrc[i];
      }
    }
    if (matcher.regexes.length) {
      const t = stripInvisible(text2);
      for (let i = 0; i < matcher.regexes.length; i++) {
        if (matcher.regexes[i].test(t)) return matcher.regexSrc[i];
      }
    }
    return null;
  }
  function compileScopedKeywords(lines) {
    const buckets = { all: [], title: [], up: [], part: [] };
    for (const raw of ruleLines(lines)) {
      const line = raw.trim();
      if (!line) continue;
      const m = !line.startsWith("/") && line.match(/^(title|up|part)\s*:\s*(.+)$/i);
      if (m) buckets[m[1].toLowerCase()].push(m[2].trim());
      else buckets.all.push(line);
    }
    return {
      all: compileLines(buckets.all),
      title: compileLines(buckets.title),
      up: compileLines(buckets.up),
      part: compileLines(buckets.part)
    };
  }
  function kwHit(scoped, field, text2) {
    if (!scoped || !text2) return false;
    return textHit(text2, scoped.all) || textHit(text2, scoped[field]);
  }
  function kwWhich(scoped, field, text2) {
    if (!scoped || !text2) return null;
    return whichHit(text2, scoped.all) || whichHit(text2, scoped[field]);
  }
  function splitRuleInput(raw) {
    const out = [];
    for (const ln of String(raw || "").split("\n")) {
      const s = ln.trim();
      if (!s) continue;
      if (s[0] === "/") {
        out.push(s);
        continue;
      }
      for (const x of s.split(/[,，;；]/)) {
        const v = x.trim();
        if (v) out.push(v);
      }
    }
    return out;
  }

  // src/subscriptions/store.ts
  var cached = null;
  function invalidateSubStore() {
    cached = null;
  }
  function loadSubStore() {
    if (cached) return cached;
    try {
      cached = JSON.parse(GM_getValue(SUB_STORE_KEY, "") || "{}") || {};
    } catch (e) {
      cached = {};
    }
    return cached;
  }
  function saveSubStore(store) {
    cached = store;
    try {
      GM_setValue(SUB_STORE_KEY, JSON.stringify(store));
    } catch (e) {
    }
  }
  function collectSubRules() {
    const store = loadSubStore();
    const merged = {};
    for (const sub of CONFIG.subscriptions || []) {
      if (!sub || !sub.enabled || !sub.url) continue;
      const e = store[sub.url];
      if (!e || !e.ok || !e.rules) continue;
      for (const dim of SUB_DIMS) {
        const arr = e.rules[dim];
        if (Array.isArray(arr) && arr.length) (merged[dim] = merged[dim] || []).push(...arr);
      }
    }
    return merged;
  }
  if (typeof GM_addValueChangeListener === "function") {
    GM_addValueChangeListener(SUB_STORE_KEY, (_n, _o, _v, remote) => {
      if (remote) invalidateSubStore();
    });
  }

  // src/match/engine.ts
  configureFuzzy(() => CONFIG.fuzzyMatch);
  configureTradNorm(() => CONFIG.tradNorm);
  var SUB_DIM_SET = new Set(SUB_DIMS);
  var isSubDim = (f) => SUB_DIM_SET.has(f);
  function userAndSubLines(dim, sub) {
    const own = activeLines("block." + dim, CONFIG.block[dim]);
    return isSubDim(dim) ? own.concat(ruleLines(sub[dim])) : own;
  }
  function activeLines(path, lines) {
    const arr = ruleLines(lines);
    return CONFIG.disabled[path] ? arr.filter((l) => !isRuleDisabled(path, l)) : arr;
  }
  function compileDualTags(lines) {
    const out = [];
    for (const src of ruleLines(lines)) {
      const parts = src.split("+").map((s) => lc(s.trim())).filter(Boolean);
      if (parts.length >= 2) out.push({ src, parts });
    }
    return out;
  }
  function buildMatchers() {
    const lcSet = (arr) => new Set(ruleLines(arr).map((x) => lc(x)).filter(Boolean));
    const strSet = (arr) => new Set(ruleLines(arr));
    const sub = collectSubRules();
    const u = (dim) => userAndSubLines(dim, sub);
    const blockUidSet = strSet(u("uids"));
    const allowUidSet = strSet(activeLines("allow.uids", CONFIG.allow.uids));
    const blockTag = compileLines(u("tags"));
    const dualTags = compileDualTags(u("dualTags"));
    const upBio = compileLines(u("upBio"));
    return {
      blockKw: compileScopedKeywords(u("keywords")),
      blockPartition: compileLines(u("partitions")),
      allowKw: compileScopedKeywords(activeLines("allow.keywords", CONFIG.allow.keywords)),
      blockTag,
      dualTags,
      upBio,
      blockUidSet,
      blockBvidSet: new Set(u("bvids")),
      blockUpNameMap: new Map(ruleLines(u("upNames")).map((x) => [lc(x), x.trim()]).filter(([k]) => k)),
      allowUidSet,
      allowUpNameSet: lcSet(activeLines("allow.upNames", CONFIG.allow.upNames)),
      // 评论区维度（独立编译）
      cmtKw: compileLines(activeLines("comment.keywords", CONFIG.comment.keywords)),
      cmtUserKw: compileLines(activeLines("comment.userNameKeywords", CONFIG.comment.userNameKeywords)),
      cmtUserSet: lcSet(activeLines("comment.userNames", CONFIG.comment.userNames)),
      // 是否存在 UID 规则：决定扫描时要不要为缺 UID 的卡做昂贵的 innerHTML 兜底解析
      needUid: blockUidSet.size > 0 || allowUidSet.size > 0,
      // API 维度是否需要拉取（含订阅并入的规则）：标签 = 仅当有专门的「视频标签」规则；简介 = 有简介词。
      // 注意：普通关键词只匹配 标题/UP名/分区（本地、免联网），不再隐式触发每张卡的标签请求。
      tagActive: !blockTag.empty,
      upBioActive: !upBio.empty
    };
  }
  var M = buildMatchers();
  var ruleVersion = 0;
  function rebuildRules() {
    M = buildMatchers();
    ruleVersion++;
  }
  function isWhitelisted(info) {
    if (kwHit(M.allowKw, "title", info.title)) return true;
    if (info.up && kwHit(M.allowKw, "up", info.up)) return true;
    if (info.partition && kwHit(M.allowKw, "part", info.partition)) return true;
    if (info.up && M.allowUpNameSet.has(lc(info.up))) return true;
    if (info.uid && M.allowUidSet.has(info.uid)) return true;
    return false;
  }
  var SYNC_DIMS = [
    { match: (i) => CONFIG.hideAd && i.isAd ? "广告卡" : null },
    { match: (i) => CONFIG.hideLiveCard && i.isLive ? "直播卡" : null },
    // 数值阈值：每项独立，任一命中即拦（不是「同时满足」）。两端都填 = 区间外屏蔽。
    {
      match: (i) => {
        const b = CONFIG.block;
        if (i.views == null) return null;
        if (b.minViews > 0 && i.views < b.minViews * 1e4) return `播放<${b.minViews}万`;
        if (b.maxViews > 0 && i.views > b.maxViews * 1e4) return `播放>${b.maxViews}万`;
        return null;
      }
    },
    {
      match: (i) => {
        const b = CONFIG.block;
        if (i.likes == null) return null;
        if (b.minLikes > 0 && i.likes < b.minLikes) return `点赞<${b.minLikes}`;
        if (b.maxLikes > 0 && i.likes > b.maxLikes) return `点赞>${b.maxLikes}`;
        return null;
      }
    },
    // 营销号/搬运号：高播放却极低赞（点赞率异常）。仅在拿得到点赞数(feed 层)时判定。
    {
      match: (i) => {
        const b = CONFIG.block;
        if (b.spamLikeRatio <= 0 || i.likes == null || !i.views) return null;
        if (i.views < b.spamMinViews * 1e4) return null;
        return i.likes / i.views * 100 < b.spamLikeRatio ? `营销号(赞率<${b.spamLikeRatio}%)` : null;
      }
    },
    // 关键词：标题 / UP名 / 分区任一命中即拦（标签维度在 matchApi 里补判）
    // 关键词命中要说清是**哪一条**词命中的——关键词是规则最多、最容易误伤的维度，
    // 只报「关键词」等于让用户去上百条规则里自己猜。判定仍走 kwHit 的合并正则（热路径不变），
    // 仅在确定命中后再 kwWhich 回查一次（每次拦截一次，不是每张卡一次）。
    {
      match: (i) => {
        const field = kwHit(M.blockKw, "title", i.title) ? "title" : i.up && kwHit(M.blockKw, "up", i.up) ? "up" : kwHit(M.blockKw, "part", i.partition) ? "part" : null;
        if (!field) return null;
        const text2 = field === "title" ? i.title : field === "up" ? i.up : i.partition;
        const rule = kwWhich(M.blockKw, field, text2);
        return rule ? "关键词:" + rule : "关键词";
      }
    },
    { match: (i) => i.partition && textHit(i.partition, M.blockPartition) ? "分区:" + (whichHit(i.partition, M.blockPartition) || i.partition) : null },
    { match: (i) => i.up && M.blockUpNameMap.has(lc(i.up)) ? "UP主:" + M.blockUpNameMap.get(lc(i.up)) : null },
    { match: (i) => i.uid && M.blockUidSet.has(i.uid) ? "UID:" + i.uid : null },
    { match: (i) => i.bvid && M.blockBvidSet.has(i.bvid) ? "BV:" + i.bvid : null },
    {
      match: (i) => {
        const b = CONFIG.block;
        if (i.duration == null) return null;
        if (b.minDuration > 0 && i.duration < b.minDuration) return `时长<${b.minDuration}s`;
        if (b.maxDuration > 0 && i.duration > b.maxDuration) return `时长>${b.maxDuration}s`;
        return null;
      }
    }
  ];
  var API_DIMS = [
    // 点赞数（以及缺失的播放量）：原生 B 站的卡片 DOM 上根本不显示点赞数，DOM 层永远拿到 null，
    // 于是「点赞数低于 N 屏蔽」在已渲染的卡片上毫无反应——用户只会觉得这个设置坏了。
    // 开了「精确过滤」时用视频详情接口把它补上，让这条规则在所有页面都真的生效。
    {
      source: "view",
      needs: "view",
      active: () => {
        const b = CONFIG.block;
        return b.minLikes > 0 || b.maxLikes > 0 || b.spamLikeRatio > 0;
      },
      match: (info, ctx) => {
        const st = ctx.view && ctx.view.stat;
        if (!st) return null;
        const b = CONFIG.block;
        const likes = typeof st.like === "number" ? st.like : null;
        const views = typeof st.view === "number" ? st.view : info.views;
        if (likes == null) return null;
        if (b.minLikes > 0 && likes < b.minLikes) return `点赞<${b.minLikes}`;
        if (b.maxLikes > 0 && likes > b.maxLikes) return `点赞>${b.maxLikes}`;
        if (b.spamLikeRatio > 0 && views && views >= b.spamMinViews * 1e4) {
          if (likes / views * 100 < b.spamLikeRatio) return `营销号(赞率<${b.spamLikeRatio}%)`;
        }
        return null;
      }
    },
    {
      source: "tag",
      needs: "tag",
      active: () => M.tagActive,
      // 含订阅并入的「视频标签」维度
      match: (info, ctx) => {
        for (const t of ctx.tags) {
          if (!textHit(t, M.blockTag)) continue;
          return "标签:" + (whichHit(t, M.blockTag) || t);
        }
        return null;
      }
    },
    {
      source: "tag",
      needs: "tag",
      active: () => M.dualTags.length > 0,
      match: (info, ctx) => {
        for (const rule of M.dualTags) {
          if (rule.parts.every((p) => ctx.tags.some((t) => lc(t).includes(p)))) return "双标签:" + rule.src;
        }
        return null;
      }
    },
    {
      source: "view",
      needs: "view",
      active: () => CONFIG.hideCharging,
      match: (info, ctx) => CONFIG.hideCharging && ctx.view.is_upower_exclusive ? "充电专属" : null
    },
    {
      source: "card",
      needs: "card",
      active: () => M.upBioActive,
      // 含订阅并入的简介词
      match: (info, ctx) => {
        if (M.upBio.empty || !textHit(ctx.sign, M.upBio)) return null;
        const rule = whichHit(ctx.sign, M.upBio);
        return rule ? "UP简介:" + rule : "UP简介";
      }
    }
  ];
  var REASON_RULE_FIELD = {
    关键词: "keywords",
    分区: "partitions",
    UP主: "upNames",
    UID: "uids",
    BV: "bvids",
    标签: "tags",
    双标签: "dualTags",
    UP简介: "upBio"
  };
  var locIndex = null;
  var locIndexVer = -1;
  function buildLocIndex() {
    const idx = /* @__PURE__ */ new Map();
    for (const dim of Object.keys(REASON_RULE_FIELD)) {
      const field = REASON_RULE_FIELD[dim];
      for (const line of ruleLines(CONFIG.block[field])) {
        const t = line.trim();
        if (!t) continue;
        if (!idx.has(dim + ":" + t)) idx.set(dim + ":" + t, { field, line });
        const m = !t.startsWith("/") && t.match(/^(?:title|up|part)\s*:\s*(.+)$/i);
        if (m) {
          const k = dim + ":" + m[1].trim();
          if (!idx.has(k)) idx.set(k, { field, line });
        }
      }
    }
    return idx;
  }
  function locateRule(reason) {
    const i = reason.indexOf(":");
    if (i <= 0) return null;
    if (!REASON_RULE_FIELD[reason.slice(0, i)]) return null;
    if (!locIndex || locIndexVer !== ruleVersion) {
      locIndex = buildLocIndex();
      locIndexVer = ruleVersion;
    }
    return locIndex.get(reason) || null;
  }
  var FIELD_REASON_DIM = {};
  for (const dim of Object.keys(REASON_RULE_FIELD)) FIELD_REASON_DIM[REASON_RULE_FIELD[dim]] = dim;
  var API_FIELDS = /* @__PURE__ */ new Set(["tags", "dualTags", "upBio"]);
  function ruleKeyOf(field, line) {
    const dim = FIELD_REASON_DIM[field];
    if (!dim) return null;
    if (field === "uids" || field === "bvids" || field === "dualTags") return line ? dim + ":" + line : null;
    let v = line.trim();
    if (!v) return null;
    if (field === "keywords") {
      const m = !v.startsWith("/") && v.match(/^(?:title|up|part)\s*:\s*(.+)$/i);
      if (m) v = m[1].trim();
      if (!v) return null;
    }
    return dim + ":" + v;
  }
  function enumerateRules() {
    const out = [];
    const sub = collectSubRules();
    const seen = /* @__PURE__ */ new Set();
    for (const field of Object.keys(REASON_RULE_FIELD).map((d) => REASON_RULE_FIELD[d])) {
      const dimOn = !API_FIELDS.has(field) || !!CONFIG.apiFilters;
      const path = "block." + field;
      const own = new Set(ruleLines(CONFIG.block[field]));
      for (const line of ruleLines(CONFIG.block[field]).concat(isSubDim(field) ? ruleLines(sub[field]) : [])) {
        const key = ruleKeyOf(field, line);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        const isOwn = own.has(line);
        const disabled = isOwn && isRuleDisabled(path, line);
        out.push({ key, dim: FIELD_REASON_DIM[field], field, line, own: isOwn, active: dimOn && !disabled, disabled });
      }
    }
    return out;
  }
  function matchRule(info) {
    if (isWhitelisted(info)) return null;
    for (const d of SYNC_DIMS) {
      const r = d.match(info);
      if (r) return r;
    }
    return null;
  }
  function apiNeeds() {
    let needTag = false;
    let needView = false;
    let needCard = false;
    for (const d of API_DIMS) {
      if (!d.active()) continue;
      if (d.needs === "tag") needTag = true;
      else if (d.needs === "view") needView = true;
      else if (d.needs === "card") needCard = true;
    }
    if (needCard) needView = true;
    return { needTag, needView, needCard };
  }
  function buildApiCtx(info, view, tags, cardData) {
    const ctx = { tags: tags || [], view: view || {} };
    if (cardData) {
      const c = cardData.card || cardData;
      ctx.sign = c.sign || "";
    }
    return ctx;
  }
  function matchApi(info, view, tags, cardData) {
    if (isWhitelisted(info)) return null;
    const ctx = buildApiCtx(info, view, tags, cardData);
    for (const d of API_DIMS) {
      if (d.source === "tag" && !(tags && tags.length)) continue;
      if (d.source === "view" && !view) continue;
      if (d.source === "card" && !cardData) continue;
      const r = d.match(info, ctx);
      if (r) return r;
    }
    return null;
  }

  // src/video-filter.ts
  var FILTER_WAIT_MS = 8e3;
  var verdicts = /* @__PURE__ */ new Map();
  var latestVerdicts = /* @__PURE__ */ new Map();
  var pending = /* @__PURE__ */ new Map();
  var sourceVerdicts = /* @__PURE__ */ new Map();
  var sourceKey = (i) => JSON.stringify([i.bvid, i.title, i.uid, i.up, i.partition, i.duration, i.views, i.likes, i.isLive, i.isAd, !!i.isDynamic]);
  var verdictKey = (bvid, title, uid) => JSON.stringify([bvid, title, uid]);
  function dataVerdict(bvid, title, uid) {
    const exact = bvid && title !== void 0 && uid !== void 0 ? verdicts.get(verdictKey(bvid, title, uid)) : null;
    const v = exact?.version === ruleVersion ? exact : bvid && latestVerdicts.get(bvid);
    return v && v.version === ruleVersion && (title === void 0 || v.info.title === title) && (!uid || v.info.uid === uid) ? v : null;
  }
  function remember(v, source) {
    if (v.version !== ruleVersion) return v;
    if (v.info.bvid) {
      capMapSet(sourceVerdicts, source, v, 2e3);
      capMapSet(verdicts, verdictKey(v.info.bvid, v.info.title, v.info.uid), v, 2e3);
      capMapSet(latestVerdicts, v.info.bvid, v, 2e3);
    }
    return v;
  }
  function sourceVerdict(info) {
    if (!info.bvid) return immediateVerdict(info);
    const key = sourceKey(info);
    const cached2 = sourceVerdicts.get(key);
    if (cached2?.version === ruleVersion) return cached2;
    const v = immediateVerdict(info);
    return v && remember(v, key);
  }
  function videoNeeds(info) {
    if (!CONFIG.apiFilters || !info.bvid || isWhitelisted(info)) return { needView: false, needTag: false, needCard: false };
    const n = apiNeeds();
    const b = CONFIG.block;
    const missingPart = !info.partition && (!M.blockPartition.empty || !M.blockKw.part.empty || !M.allowKw.part.empty);
    const missingUid = !info.uid && M.needUid;
    const missingDuration = info.duration == null && (b.minDuration > 0 || b.maxDuration > 0);
    const missingViews = info.views == null && (b.minViews > 0 || b.maxViews > 0 || b.spamLikeRatio > 0);
    const missingLikes = info.likes == null && (b.minLikes > 0 || b.maxLikes > 0 || b.spamLikeRatio > 0);
    n.needView = CONFIG.hideCharging || missingPart || missingUid || missingDuration || missingViews || missingLikes || n.needCard && !info.uid;
    return n;
  }
  function needsVideoMetadata(info) {
    const n = videoNeeds(info);
    return n.needView || n.needTag || n.needCard;
  }
  function enrich(info, view) {
    if (!view) return info;
    return {
      ...info,
      uid: info.uid || (!info.isDynamic && view.owner?.mid != null ? String(view.owner.mid) : ""),
      up: info.up || !info.isDynamic && view.owner?.name || "",
      partition: info.partition || view.tname || "",
      duration: info.duration ?? (typeof view.duration === "number" ? view.duration : null),
      views: info.views ?? (typeof view.stat?.view === "number" ? view.stat.view : null),
      likes: info.likes ?? (typeof view.stat?.like === "number" ? view.stat.like : null)
    };
  }
  function unresolvedAllow(info) {
    return CONFIG.apiFilters && !!info.bvid && (!info.uid && M.allowUidSet.size > 0 || !info.partition && !M.allowKw.part.empty);
  }
  function decide(info, meta) {
    const complete = enrich(info, meta?.view);
    return {
      info: complete,
      version: ruleVersion,
      reason: !CONFIG.enabled || unresolvedAllow(complete) ? null : matchRule(complete) || (CONFIG.apiFilters && meta ? matchApi(complete, meta.view, meta.tags, meta.card) : null)
    };
  }
  function missingMetadata(info, meta) {
    const complete = enrich(info, meta.view);
    const n = videoNeeds(complete);
    const b = CONFIG.block;
    n.needView = n.needView && (!complete.partition && (!M.blockPartition.empty || !M.blockKw.part.empty || !M.allowKw.part.empty) || !complete.uid && (M.needUid || n.needCard) || complete.duration == null && (b.minDuration > 0 || b.maxDuration > 0) || complete.views == null && (b.minViews > 0 || b.maxViews > 0 || b.spamLikeRatio > 0) || complete.likes == null && (b.minLikes > 0 || b.maxLikes > 0 || b.spamLikeRatio > 0) || CONFIG.hideCharging && meta.view?.is_upower_exclusive === void 0);
    n.needTag = n.needTag && meta.tags === null;
    n.needCard = n.needCard && !meta.card;
    return n;
  }
  function immediateVerdict(info) {
    if (!CONFIG.enabled || !CONFIG.apiFilters) return decide(info);
    rememberFeedMetadata(info);
    const meta = cachedMetadata(info.bvid, info.uid);
    const v = decide(info, meta);
    const complete = v.info;
    if (isWhitelisted(complete)) return v;
    const uncertainAllow = unresolvedAllow(complete);
    if (!CONFIG.allowMetadataRequests) return { ...v, deferred: uncertainAllow || needsVideoMetadata(complete) };
    if (uncertainAllow) return null;
    const n = missingMetadata(complete, meta);
    if (v.reason || !n.needView && !n.needTag && !n.needCard) return v;
    return null;
  }
  function evaluateVideo(info, deadline = Date.now() + FILTER_WAIT_MS, freshResponse = false) {
    const source = sourceKey(info);
    const cached2 = sourceVerdicts.get(source);
    if (!freshResponse && cached2?.version === ruleVersion) return Promise.resolve(cached2);
    const immediate = immediateVerdict(info);
    if (immediate) return Promise.resolve(remember(immediate, source));
    const meta = cachedMetadata(info.bvid, info.uid);
    const fallback = () => ({ ...decide(info, meta), deferred: true });
    if (riskGuard.blocked() || deadline <= Date.now()) return Promise.resolve(remember(fallback(), source));
    const key = source + ":" + ruleVersion;
    const existing = pending.get(key);
    if (existing) return existing;
    const version2 = ruleVersion;
    const n = missingMetadata(info, meta);
    const work = async () => {
      const jobs = [];
      if (n.needView) jobs.push(new Promise((resolve) => fetchView(info.bvid, (v) => {
        meta.view = v || meta.view;
        resolve();
      }, deadline)));
      if (n.needTag && meta.tags === null) jobs.push(new Promise((resolve) => fetchTags(info.bvid, (t) => {
        meta.tags = t;
        resolve();
      }, deadline)));
      if (n.needCard && !meta.card && info.uid) jobs.push(new Promise((resolve) => fetchCard(info.uid, (c) => {
        meta.card = c;
        resolve();
      }, deadline)));
      await Promise.all(jobs);
      if (n.needCard && !info.uid && meta.view?.owner?.mid && Date.now() < deadline) {
        await new Promise((resolve) => fetchCard(String(meta.view.owner.mid), (c) => {
          meta.card = c;
          resolve();
        }, deadline));
      }
      const missing = missingMetadata(info, meta);
      return { ...decide(info, meta), deferred: missing.needTag || missing.needView || missing.needCard };
    };
    const promise = new Promise((resolve) => {
      let settled = false;
      const finish = (v) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(remember({ ...v, version: version2 }, source));
      };
      const timer = setTimeout(() => finish(fallback()), Math.max(0, deadline - Date.now()));
      work().then(finish, () => finish(fallback()));
    }).finally(() => pending.delete(key));
    pending.set(key, promise);
    return promise;
  }

  // src/shadow.ts
  var shadowRoots = /* @__PURE__ */ new Set();
  var commentRoots = /* @__PURE__ */ new Set();
  var onRoot = () => {
  };
  function setShadowRootHandler(fn) {
    onRoot = fn;
    for (const r of shadowRoots) fn(r);
  }
  function addShadowRoot(root) {
    if (!root || shadowRoots.has(root) || root.host?.localName === "bfb-review-card" || root.host?.id === "bfb-overlay-host") return;
    shadowRoots.add(root);
    if (root.host && isCommentTag(root.host.tagName)) commentRoots.add(root);
    onRoot(root);
  }
  function pruneShadowRoots() {
    for (const r of shadowRoots) {
      if (r.host && r.host.isConnected) continue;
      shadowRoots.delete(r);
      commentRoots.delete(r);
    }
  }
  function harvestShadowRoots(root) {
    if (!root || !root.querySelectorAll) return;
    try {
      for (const el of root.querySelectorAll("*")) {
        if (el.shadowRoot && el.id !== "bfb-overlay-host") addShadowRoot(el.shadowRoot);
      }
    } catch (e) {
    }
  }

  // src/hide.ts
  function hideEl(el) {
    const h = el;
    if (!h.__bfbDisp) {
      h.__bfbDisp = { value: h.style.getPropertyValue("display"), priority: h.style.getPropertyPriority("display") };
    }
    if (h.style.getPropertyValue("display") !== "none" || h.style.getPropertyPriority("display") !== "important") {
      h.style.setProperty("display", "none", "important");
    }
  }
  function showEl(el) {
    const h = el;
    const saved = h.__bfbDisp;
    if (!saved) {
      return;
    }
    h.__bfbDisp = null;
    if (saved.value) h.style.setProperty("display", saved.value, saved.priority);
    else h.style.removeProperty("display");
  }

  // src/comments.ts
  function hostOf(root) {
    return root.host;
  }
  function asCommentHost(el) {
    return el && el.tagName && isCommentTag(el.tagName) ? el : null;
  }
  function replyTargetFromMessage(message) {
    const m = String(message || "").match(/^回复\s*@(.+?)\s*[:：]/u);
    return m ? m[1].trim() : "";
  }
  function cmtCleanMsg(msg, isSub) {
    let s = (msg || "").toString();
    if (isSub) s = s.replace(/^回复\s*@.+?\s*[:：]/u, "");
    return s.replace(/@[^@\s]+/g, " ").replace(/(\[[^[\]]+\])+/g, " ").trim();
  }
  var EMOJI_RE = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE00}-\u{FE0F}\u{1F1E6}-\u{1F1FF}\u200d\u{20E3}]/gu;
  function readCmt(host) {
    const d = host && host.__data || {};
    return readCmtData(d, { upMid: host?.__upMid, me: host?.__user?.uname });
  }
  function readCmtData(d, context = {}) {
    const member = d.member || {};
    const content = d.content || {};
    const lv = member.level_info && member.level_info.current_level;
    const vipStatus = member.vip && member.vip.vipStatus;
    return {
      uname: ((member.uname || "") + "").trim(),
      mid: d.mid ?? member.mid,
      rpid: d.rpid_str || d.rpid,
      parentId: d.parent_str || d.parent,
      replyToUname: replyTargetFromMessage(content.message),
      level: typeof lv === "number" ? lv : null,
      noface: (member.avatar || "").endsWith("noface.jpg") && (vipStatus === 0 || vipStatus == null),
      message: (content.message || "") + "",
      members: Array.isArray(content.members) ? content.members : [],
      isUpTop: !!(d.reply_control && d.reply_control.is_up_top),
      upMid: context.upMid,
      me: context.me
    };
  }
  function resolveReplyTarget(c, authors2) {
    const parentKey = c.parentId == null || String(c.parentId) === "0" ? "" : String(c.parentId);
    return parentKey && authors2 && authors2.get(parentKey) || c.replyToUname;
  }
  function matchComment(c, isSub) {
    const cc = CONFIG.comment;
    if (cc.allowUp && c.upMid != null && c.mid != null && String(c.mid) === String(c.upMid)) return null;
    if (cc.allowPin && !isSub && c.isUpTop) return null;
    if (cc.allowMe && c.me && (c.uname === c.me || c.message.includes("@" + c.me))) return null;
    if (c.uname && M.cmtUserSet.has(lc(c.uname))) return "评论用户:" + c.uname;
    if (cc.hideRepliesToBlockedUsers && isSub && c.replyToUname && M.cmtUserSet.has(lc(c.replyToUname))) {
      return "回复已屏蔽用户:" + c.replyToUname;
    }
    if (c.uname && textHit(c.uname, M.cmtUserKw)) return "评论昵称词";
    const clean = cmtCleanMsg(c.message, isSub);
    if (textHit(clean, M.cmtKw)) return "评论关键词";
    if (cc.minLevel > 0 && c.level != null && c.level < cc.minLevel) return `评论等级<${cc.minLevel}`;
    if (cc.hideNoFace && c.noface) return "默认头像非会员";
    if (cc.hideBot && c.uname && COMMENT_BOTS.has(c.uname)) return "AI机器人";
    if (cc.hideCallBot && c.members.some((m) => !!(m && m.uname && COMMENT_BOTS.has(m.uname)))) return "召唤AI";
    if (cc.hideAd && COMMENT_AD_RE.test(c.message)) return "带货评论";
    if (cc.hideCallOnly && c.message.replace(/@[^@\s]+/g, " ").trim() === "") return "纯@评论";
    if (cc.hideEmojiOnly && clean.replace(EMOJI_RE, "").trim() === "") return "纯表情评论";
    return null;
  }
  function renderPlaceholder(ph, host, reason) {
    const expanded = !!host.__bfbCmtExpanded;
    const txt = ph.querySelector(".bfb-ph-txt");
    const act = ph.querySelector(".bfb-ph-act");
    if (txt) txt.textContent = (expanded ? "已展开 · 命中：" : "已折叠 · 命中：") + reason;
    if (act) act.textContent = expanded ? "点击收起 ▴" : "点击展开 ▾";
    ph.style.opacity = expanded ? ".6" : "";
    if (expanded) showEl(host);
    else hideEl(host);
  }
  function collapseComment(host, reason) {
    if (host.__bfbCmtPh && host.__bfbCmtPh.isConnected) {
      renderPlaceholder(host.__bfbCmtPh, host, reason);
      return;
    }
    const parent = host.parentNode;
    if (!parent) {
      hideEl(host);
      return;
    }
    const ph = document.createElement("div");
    ph.className = "bfb-cmt-ph";
    ph.style.cssText = "display:flex;align-items:center;gap:8px;margin:4px 0;padding:6px 10px;border-radius:8px;background:rgba(251,114,153,.08);border:1px dashed rgba(251,114,153,.45);font-size:12px;color:#9499a0;cursor:pointer;user-select:none;line-height:1.5";
    ph.innerHTML = '<span class="bfb-ph-txt" style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></span><span class="bfb-ph-act" style="color:#fb7299;flex:none"></span>';
    ph.addEventListener("click", function() {
      host.__bfbCmtExpanded = !host.__bfbCmtExpanded;
      renderPlaceholder(ph, host, evaluated.get(host)?.reason || reason);
    });
    parent.insertBefore(ph, host);
    host.__bfbCmtPh = ph;
    renderPlaceholder(ph, host, reason);
  }
  function markComment(host, reason) {
    let mk = host.__bfbCmtMk;
    if (mk && mk.isConnected) {
      const t = mk.querySelector(".tx");
      if (t) t.textContent = "🔍 审查模式 · 命中：" + reason + "（未隐藏，仅标记）";
      return;
    }
    const parent = host.parentNode;
    if (!parent) return;
    mk = document.createElement("div");
    mk.className = "bfb-cmt-mk";
    mk.style.cssText = "display:flex;align-items:center;gap:8px;margin:4px 0;padding:5px 10px;border-radius:8px;background:rgba(251,114,153,.14);border:1px solid rgba(251,114,153,.55);font-size:12px;color:#c2185b;line-height:1.5";
    const tx = document.createElement("span");
    tx.className = "tx";
    tx.style.cssText = "flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap";
    tx.textContent = "🔍 审查模式 · 命中：" + reason + "（未隐藏，仅标记）";
    mk.appendChild(tx);
    parent.insertBefore(mk, host);
    host.__bfbCmtMk = mk;
  }
  function removeCmtMark(host) {
    if (host.__bfbCmtMk) {
      try {
        host.__bfbCmtMk.remove();
      } catch (e) {
      }
      host.__bfbCmtMk = null;
    }
  }
  function removeCmtPlaceholder(host) {
    if (host.__bfbCmtPh) {
      try {
        host.__bfbCmtPh.remove();
      } catch (e) {
      }
      host.__bfbCmtPh = null;
    }
  }
  var evaluated = /* @__PURE__ */ new WeakMap();
  function clearComment(host) {
    removeCmtPlaceholder(host);
    removeCmtMark(host);
    showEl(host);
    host.__bfbCmtHit = false;
    host.__bfbCmtExpanded = false;
    evaluated.delete(host);
  }
  var processComment = safe("processComment", function(host, isSub, authors2) {
    const prev = evaluated.get(host);
    const c = readCmt(host);
    if (!c.uname && !c.message) {
      if (prev) clearComment(host);
      return;
    }
    if (authors2 && isSub) c.replyToUname = resolveReplyTarget(c, authors2);
    const callsBot = CONFIG.comment.hideCallBot && c.members.some((m) => COMMENT_BOTS.has(m?.uname || ""));
    if (prev) {
      const p = prev.info;
      const same = p.rpid === c.rpid && p.mid === c.mid && p.uname === c.uname && p.message === c.message;
      if (!same) clearComment(host);
      else if (prev.version === ruleVersion && prev.callsBot === callsBot && p.replyToUname === c.replyToUname && p.me === c.me && p.upMid === c.upMid && p.isUpTop === c.isUpTop && p.level === c.level && p.noface === c.noface && (!host.__bfbCmtPh || host.__bfbCmtPh.isConnected) && (!host.__bfbCmtMk || host.__bfbCmtMk.isConnected)) return;
    }
    const reason = matchComment(c, isSub);
    if (reason) {
      if (CONFIG.reviewMode) {
        removeCmtPlaceholder(host);
        showEl(host);
        markComment(host, reason);
      } else if (CONFIG.comment.collapse) {
        removeCmtMark(host);
        collapseComment(host, reason);
      } else if (host.__bfbCmtExpanded) {
        removeCmtPlaceholder(host);
        removeCmtMark(host);
        showEl(host);
      } else {
        removeCmtPlaceholder(host);
        removeCmtMark(host);
        hideEl(host);
      }
      if (!host.__bfbCmtHit) {
        host.__bfbCmtHit = true;
        recordBlock(reason, { up: c.uname, title: cmtCleanMsg(c.message, isSub).slice(0, 40) }, "CMT");
      }
    } else if (host.__bfbCmtHit) clearComment(host);
    evaluated.set(host, { version: ruleVersion, info: c, callsBot, reason });
  });
  function revertComments() {
    for (const root of commentRoots) {
      const host = hostOf(root);
      if (host?.__bfbCmtHit) clearComment(host);
      else evaluated.delete(host);
    }
  }
  var lastCmtDiag = "";
  function scanComments() {
    if (!CONFIG.enabled || !CONFIG.comment.enabled) {
      revertComments();
      return;
    }
    let cmtHosts = 0;
    let authors2 = null;
    if (CONFIG.comment.hideRepliesToBlockedUsers && M.cmtUserSet.size > 0) {
      authors2 = /* @__PURE__ */ new Map();
      for (const root of commentRoots) {
        const host = hostOf(root);
        if (!host || !host.isConnected) continue;
        const d = host.__data;
        const rpid = d?.rpid_str || d?.rpid;
        const uname = d && d.member && String(d.member.uname || "").trim();
        if (rpid != null && String(rpid) !== "0" && uname) authors2.set(String(rpid), uname);
      }
    }
    for (const root of commentRoots) {
      const host = hostOf(root);
      if (!host?.isConnected) {
        if (host?.__bfbCmtHit) clearComment(host);
        continue;
      }
      const isSub = COMMENT_TAGS[host.tagName];
      if (isSub === void 0) continue;
      cmtHosts++;
      processComment(host, isSub, authors2);
    }
    if (CONFIG.debug) {
      const tags = {};
      for (const r of shadowRoots) {
        const h = r && r.host;
        if (h && h.tagName) tags[h.tagName] = (tags[h.tagName] || 0) + 1;
      }
      const sig = JSON.stringify(tags);
      if (sig !== lastCmtDiag) {
        lastCmtDiag = sig;
        log(`评论诊断｜shadowRoot 总数=${shadowRoots.size}｜评论宿主=${cmtHosts}｜各标签计数=`, tags);
      }
    }
  }
  var cmtQueued = false;
  function scheduleCommentScan() {
    if (!CONFIG.comment.enabled) return;
    if (cmtQueued) return;
    cmtQueued = true;
    queueMicrotask(() => {
      cmtQueued = false;
      scanComments();
    });
  }

  // src/comment-data.ts
  var isCommentUrl = (url) => /\/x\/v2\/reply\/(?:wbi\/main|main|reply)(?:[?]|$)/.test(url);
  var authors = /* @__PURE__ */ new Map();
  function filterCommentJson(url, json) {
    if (!isCommentUrl(url) || json?.code !== 0 || !json.data || !CONFIG.enabled || !CONFIG.comment.enabled || CONFIG.reviewMode || CONFIG.comment.collapse) return 0;
    const data = json.data;
    const scope = (() => {
      try {
        const q2 = new URL(url, "https://api.bilibili.com").searchParams;
        return (q2.get("type") || "") + ":" + (q2.get("oid") || "");
      } catch (e) {
        return "";
      }
    })();
    const context = { upMid: data.upper?.mid, me: data.current_user?.uname };
    const list = [];
    const pinnedItems = /* @__PURE__ */ new Set();
    const visit = (arr, pinned = false) => {
      if (!Array.isArray(arr)) return;
      list.push(arr);
      for (const d of arr) {
        if (!d || typeof d !== "object") continue;
        if (pinned) pinnedItems.add(d);
        const rpid = d.rpid_str || d.rpid;
        if (CONFIG.comment.hideRepliesToBlockedUsers && rpid != null && d.member?.uname) {
          capMapSet(authors, scope + ":" + rpid, String(d.member.uname).trim(), 3e3);
        }
        visit(d.replies);
      }
    };
    visit(data.replies);
    visit(data.hots);
    visit(data.top_replies, true);
    const topSlots = [];
    for (const [key, d] of Object.entries(data.top || {})) {
      if (d && typeof d === "object") {
        const arr = [d];
        topSlots.push({ key, list: arr });
        visit(arr, true);
      }
    }
    let removed = 0;
    const recorded = /* @__PURE__ */ new Set();
    const selfMid = typeof document !== "undefined" ? document.cookie.match(/(?:^|;\s*)DedeUserID=(\d+)/)?.[1] : "";
    const seen = /* @__PURE__ */ new Set();
    for (const arr of list) {
      if (seen.has(arr)) continue;
      seen.add(arr);
      for (let i = arr.length - 1; i >= 0; i--) {
        const d = arr[i];
        if (!d || typeof d !== "object") continue;
        const c = readCmtData(d, context);
        if (pinnedItems.has(d)) c.isUpTop = true;
        const isSub = !!c.parentId && String(c.parentId) !== "0";
        if (isSub && CONFIG.comment.hideRepliesToBlockedUsers) {
          c.replyToUname = authors.get(scope + ":" + c.parentId) || c.replyToUname;
        }
        if (CONFIG.comment.allowUp && context.upMid == null) continue;
        if (CONFIG.comment.allowMe && !context.me && selfMid && (String(c.mid) === selfMid || c.members.some((m) => String(m.mid) === selfMid) || c.message.includes("@"))) continue;
        const reason = matchComment(c, isSub);
        if (!reason) continue;
        arr.splice(i, 1);
        removed++;
        const id = String(c.rpid || c.uname + ":" + c.message);
        if (!recorded.has(id)) {
          recorded.add(id);
          recordBlock(reason, { up: c.uname, title: c.message.slice(0, 40) }, "CMT");
        }
      }
    }
    for (const slot of topSlots) if (!slot.list.length) data.top[slot.key] = null;
    return removed;
  }

  // src/net-xhr.ts
  function installXhrHooks(W, filters) {
    const proto = W.XMLHttpRequest?.prototype;
    if (!proto || proto.__bfb) return;
    const open = proto.open;
    const abort = proto.abort;
    const text2 = Object.getOwnPropertyDescriptor(proto, "responseText")?.get;
    const response = Object.getOwnPropertyDescriptor(proto, "response")?.get;
    const state = Object.getOwnPropertyDescriptor(proto, "readyState")?.get;
    if (!text2 || !response || !state) return;
    const active = /* @__PURE__ */ new WeakMap();
    proto.open = function(method, url, async = true, user, password) {
      const xhr = this;
      active.get(xhr)?.cleanup();
      active.delete(xhr);
      const target = typeof url === "string" ? filters.rewrite(url) : String(url);
      filters.note(target);
      if (!filters.matches(target)) return open.call(xhr, method, target, async, user, password);
      const context = filters.context?.(target);
      const endPending = filters.begin?.(target);
      let pending3 = true;
      const settled = () => {
        if (pending3) {
          pending3 = false;
          endPending?.();
        }
      };
      let closed = false;
      let gating = false;
      let complete = false;
      let replay = false;
      let parsed = false;
      let json;
      let raw;
      let result;
      let resultText;
      const events = [];
      const rawState = () => state.call(xhr);
      const canFilter = () => xhr.responseType === "" || xhr.responseType === "text" || xhr.responseType === "json";
      const parse = () => {
        if (parsed) return;
        parsed = true;
        raw = response.call(xhr);
        if (xhr.responseType === "json") json = raw;
        else if (typeof raw === "string" && raw) {
          try {
            json = JSON.parse(raw);
          } catch (e) {
          }
        }
      };
      const commit = (changed) => {
        if (xhr.responseType === "json") result = json ?? raw;
        else {
          resultText = changed ? JSON.stringify(json) : raw;
          result = resultText;
        }
        complete = true;
        settled();
      };
      const syncRead = () => {
        if (complete) return;
        parse();
        let changed = 0;
        try {
          if (json) changed = filters.sync(target, json, context);
        } catch (e) {
          if (e?.name === "AbortError") {
            xhr.abort();
            throw e;
          }
        }
        commit(changed);
      };
      Object.defineProperties(xhr, {
        readyState: { configurable: true, get: () => gating ? 3 : rawState() },
        responseText: {
          configurable: true,
          get: () => {
            if (xhr.responseType !== "" && xhr.responseType !== "text") return text2.call(xhr);
            if (gating || async && rawState() === 3) return "";
            if (rawState() !== 4 || !canFilter()) return text2.call(xhr);
            syncRead();
            return resultText;
          }
        },
        response: {
          configurable: true,
          get: () => {
            if (gating || async && rawState() === 3 && canFilter()) return xhr.responseType === "json" ? null : "";
            if (rawState() !== 4 || !canFilter()) return response.call(xhr);
            syncRead();
            return result;
          }
        }
      });
      const makeEvent = (event) => {
        if (W.ProgressEvent && "loaded" in event) {
          const p = event;
          return new W.ProgressEvent(event.type, { lengthComputable: p.lengthComputable, loaded: p.loaded, total: p.total });
        }
        return new (W.Event || Event)(event.type);
      };
      const flush = () => {
        if (closed) return;
        gating = false;
        replay = true;
        try {
          for (const event of events) {
            if (closed) break;
            xhr.dispatchEvent(makeEvent(event));
          }
        } finally {
          replay = false;
          events.length = 0;
        }
      };
      const capture = (event) => {
        if (closed || replay || complete || !async || !canFilter() || xhr.status === 0) return;
        const rs = rawState();
        if (rs === 3 && (event.type === "readystatechange" || event.type === "progress")) {
          event.stopImmediatePropagation();
          return;
        }
        if (rs !== 4) return;
        event.stopImmediatePropagation();
        events.push(event);
        if (gating) return;
        gating = true;
        parse();
        Promise.resolve().then(() => json ? filters.async(target, json, context) : 0).then(
          (changed) => {
            if (!closed) {
              commit(changed);
              flush();
            }
          },
          (error) => {
            if (closed) return;
            if (error?.name === "AbortError") xhr.abort();
            else {
              commit(0);
              flush();
            }
          }
        );
      };
      const types = ["readystatechange", "progress", "load", "loadend"];
      for (const type of types) xhr.addEventListener(type, capture, true);
      const finishedNative = () => {
        if (!gating) settled();
      };
      for (const type of ["loadend", "error", "abort", "timeout"]) xhr.addEventListener(type, finishedNative, true);
      const cleanup = () => {
        closed = true;
        settled();
        events.length = 0;
        for (const type of types) xhr.removeEventListener(type, capture, true);
        for (const type of ["loadend", "error", "abort", "timeout"]) xhr.removeEventListener(type, finishedNative, true);
        for (const prop of ["readyState", "responseText", "response"]) Reflect.deleteProperty(xhr, prop);
      };
      active.set(xhr, {
        cleanup,
        cancel: () => {
          const wasGating = gating;
          cleanup();
          return wasGating;
        }
      });
      try {
        return open.call(xhr, method, target, async, user, password);
      } catch (e) {
        cleanup();
        active.delete(xhr);
        throw e;
      }
    };
    proto.abort = function() {
      const cancelled = active.get(this)?.cancel();
      active.delete(this);
      const value = abort.call(this);
      if (cancelled) {
        for (const type of ["readystatechange", "abort", "loadend"]) this.dispatchEvent(new (W.Event || Event)(type));
      }
      return value;
    };
    proto.__bfb = true;
  }

  // src/home-feed.ts
  var metadata = /* @__PURE__ */ new Map();
  function rememberHomeItems(items) {
    for (const item of items) {
      const info = normFeedItem(item);
      if (!info?.bvid) continue;
      const previous = metadata.get(info.bvid);
      const current2 = previous && compatible(info, previous) ? mergeHomeInfo(info, previous) : info;
      if (item && typeof item === "object" && ("goto" in item || "card_goto" in item)) {
        current2.isAd = info.isAd;
        current2.isLive = info.isLive;
      }
      capMapSet(metadata, info.bvid, current2, 2e3);
    }
  }
  function completeHomeInfo(info) {
    const raw = info.bvid && metadata.get(info.bvid);
    if (!raw || !compatible(info, raw)) return info;
    return mergeHomeInfo(raw, info);
  }
  function compatible(a, b) {
    return (!a.uid || !b.uid || a.uid === b.uid) && (!a.title || !b.title || a.title === b.title);
  }
  function mergeHomeInfo(primary, fallback) {
    return {
      ...primary,
      title: primary.title || fallback.title,
      uid: primary.uid || fallback.uid,
      up: primary.up || fallback.up,
      partition: primary.partition || fallback.partition,
      link: primary.link || fallback.link,
      views: primary.views ?? fallback.views,
      likes: primary.likes ?? fallback.likes,
      duration: primary.duration ?? fallback.duration,
      isAd: primary.isAd || fallback.isAd,
      isLive: primary.isLive || fallback.isLive
    };
  }

  // src/net.ts
  function searchVideoSources(data) {
    if (!Array.isArray(data?.result)) return [];
    const groups = data.result;
    if (!groups.length || !groups[0]?.result_type) {
      return !groups.length || groups.some((it) => it?.type === "video" || it?.bvid) ? [{ items: groups }] : [];
    }
    const sources = [];
    for (const group of groups) {
      if (!Array.isArray(group?.data)) continue;
      if (group.result_type === "video") sources.push({ items: group.data });
      if (group.result_type === "bili_user" || group.result_type === "user") {
        for (const user of group.data) if (Array.isArray(user?.res)) {
          sources.push({ items: user.res, norm: (it) => it && normFeedItem({ ...it, owner: { mid: user.mid, name: user.uname } }) });
        }
      }
    }
    return sources;
  }
  var feedSources = (hook, data) => {
    if (hook.lists) return hook.lists(data);
    const items = hook.get(data);
    return items ? [{ items, norm: hook.norm }] : [];
  };
  var FEED_HOOKS = [
    { re: /\/x\/web-interface\/wbi\/index\/top\/feed\/rcmd/, get: (d) => d && Array.isArray(d.item) ? d.item : null },
    { re: /\/x\/web-interface\/index\/top\/feed\/rcmd/, get: (d) => d && Array.isArray(d.item) ? d.item : null },
    { re: /\/x\/web-interface\/ranking\/v2/, get: (d) => d && Array.isArray(d.list) ? d.list : null },
    { re: /\/x\/web-interface\/popular(\/|\?|$)/, get: (d) => d && Array.isArray(d.list) ? d.list : null },
    { re: /\/x\/web-interface\/archive\/related/, get: (d) => Array.isArray(d) ? d : null },
    // 搜索页：type=视频 时 data.result 直接是视频数组；综合(all/v2) 时 data.result 是分组，取 result_type==='video' 的 data
    {
      re: /\/x\/web-interface\/(?:wbi\/)?search\/(type|all\/v2)/,
      get: (d) => {
        if (!d || !Array.isArray(d.result)) return null;
        if (d.result.length && d.result[0] && d.result[0].result_type) {
          const g = d.result.find((x) => x.result_type === "video");
          return g && Array.isArray(g.data) ? g.data : null;
        }
        return searchVideoSources(d)[0]?.items || null;
      },
      lists: searchVideoSources
    },
    // 动态流与个人空间动态（t / space.bilibili.com）。DOM 层只能在卡片
    // 画出来之后再隐藏，且抠不到 UID 这类权威字段。接到拦截层后与首页同源同判。
    // 只删 data.items 里的项，不动 offset/has_more：分页游标由 B 站维护，改它会打乱后续加载。
    { re: /\/x\/polymer\/web-dynamic\/v1\/feed\/(all|space)/, get: (d) => d && Array.isArray(d.items) ? d.items : null, norm: normDynamicItem }
  ];
  var memoUrl = null;
  var memoHook = null;
  function findFeedHook(url) {
    if (!url) return null;
    if (url === memoUrl) return memoHook;
    let hit = null;
    for (const h of FEED_HOOKS) {
      if (h.re.test(url)) {
        hit = h;
        break;
      }
    }
    memoUrl = url;
    memoHook = hit;
    return hit;
  }
  var isFeedUrl = (url) => !!findFeedHook(url);
  var isFilteredUrl = (url) => isFeedUrl(url) || isCommentUrl(url) || isMetadataUrl(url);
  function filterVideoList(arr, norm = normFeedItem, record = (reason, info) => recordBlock(reason, info, "NET")) {
    if (!CONFIG.enabled || CONFIG.reviewMode) return 0;
    let first = -1;
    const kept = [];
    for (let i = 0; i < arr.length; i++) {
      const item = arr[i];
      try {
        const info = norm(item);
        const verdict = info && sourceVerdict(info);
        if (verdict?.reason) {
          record(verdict.reason, verdict.info);
          if (first < 0) first = i;
          continue;
        }
      } catch (e) {
        log("拦截层 单项判定异常（已跳过）", e);
      }
      if (first >= 0) kept.push(item);
    }
    if (first < 0) return 0;
    const removed = arr.length - first - kept.length;
    if (kept.length < 16384) arr.splice(first, arr.length - first, ...kept);
    else {
      for (let i = 0; i < kept.length; i++) arr[first + i] = kept[i];
      arr.length -= removed;
    }
    return removed;
  }
  async function prepareVideoList(arr, norm = normFeedItem) {
    if (!CONFIG.enabled || CONFIG.reviewMode || !CONFIG.apiFilters) return;
    const deadline = Date.now() + FILTER_WAIT_MS;
    health.pendingFilters++;
    try {
      await Promise.all(arr.map(async (item) => {
        try {
          const info = norm(item);
          if (info) await evaluateVideo(info, deadline, true);
        } catch (e) {
          log("拦截层 异步判定异常（已放行）", e);
        }
      }));
    } finally {
      health.pendingFilters--;
    }
  }
  function filterFeedJson(url, json, preserveHome = false) {
    if (!json || json.code !== 0 || !json.data) return 0;
    const hook = findFeedHook(url);
    if (!hook) return 0;
    const sources = feedSources(hook, json.data);
    if (!sources.length) return 0;
    health.feedParsed++;
    health.feedItems += sources.reduce((count, source) => count + source.items.length, 0);
    let removed = 0;
    for (const { items, norm } of sources) {
      for (const it of items) if (it?.stat?.like != null || it?.stats?.like != null) health.feedLikes++;
      if (preserveHome) rememberHomeItems(items);
      else removed += filterVideoList(items, norm);
      health.feedKept += items.length;
    }
    if (removed) log(`拦截层 删除 ${removed} 项 @ ${url.split("?")[0]}`);
    return removed;
  }
  async function filterFeedJsonAsync(url, json, preserveHome = false) {
    if (!CONFIG.enabled || CONFIG.reviewMode || !CONFIG.apiFilters) return filterFeedJson(url, json, preserveHome);
    if (!json || json.code !== 0 || !json.data) return 0;
    const hook = findFeedHook(url);
    if (!hook) return 0;
    const sources = feedSources(hook, json.data);
    if (!sources.length) return 0;
    await Promise.all(sources.map(({ items, norm }) => prepareVideoList(items, norm)));
    return filterFeedJson(url, json, preserveHome);
  }
  var SIGNED_RE = /[?&]w_rid=/;
  var NET = /* @__PURE__ */ (() => {
    const preFns = [];
    const postFns = [];
    return {
      addPre: (fn) => preFns.push(fn),
      addPost: (fn, asyncFn = fn) => postFns.push({ sync: fn, async: asyncFn }),
      hasPre: () => preFns.length > 0,
      rewriteUrl(url) {
        let u = url;
        for (const fn of preFns) {
          try {
            const r = fn(u);
            if (typeof r === "string" && r) u = r;
          } catch (e) {
            logErr("NET.pre", e);
          }
        }
        if (u !== url && SIGNED_RE.test(url)) {
          health.signedSkipped++;
          return url;
        }
        return u;
      },
      runJson(url, json) {
        let removed = 0;
        for (const fn of postFns) {
          try {
            removed += fn.sync(url, json) || 0;
          } catch (e) {
            logErr("NET.post", e);
          }
        }
        return removed;
      },
      async runJsonAsync(url, json) {
        let removed = 0;
        for (const fn of postFns) {
          try {
            removed += await fn.async(url, json) || 0;
          } catch (e) {
            logErr("NET.post.async", e);
          }
        }
        return removed;
      }
    };
  })();
  function rewriteRequestUrl(url) {
    return NET.hasPre() ? NET.rewriteUrl(url) : url;
  }
  var RCMD_RE = /\/x\/web-interface\/(wbi\/)?index\/top\/feed\/rcmd/;
  var homeFeedEpoch = 0;
  function advanceHomeFeedEpoch() {
    homeFeedEpoch++;
  }
  var homeRequestContext = (url) => RCMD_RE.test(url) && isBilibiliHome() ? homeFeedEpoch : void 0;
  function discardStaleHomeFeed(json, context, note = true) {
    if (typeof context !== "number" || context === homeFeedEpoch) return null;
    if (note && json?.code === 0 && Array.isArray(json.data?.item)) health.feedParsed++;
    throw new DOMException("Homepage recommendation generation changed", "AbortError");
  }
  NET.addPost(
    (url, json) => filterFeedJson(url, json, homeRequestContext(url) !== void 0),
    (url, json) => filterFeedJsonAsync(url, json, homeRequestContext(url) !== void 0)
  );
  NET.addPost(filterCommentJson);
  NET.addPost((url, json) => {
    observeMetadata(url, json);
    return 0;
  });
  NET.addPre((url) => {
    if (!CONFIG.enabled || !CONFIG.boostFeedLoad) return;
    if (RCMD_RE.test(url) && /[?&]ps=\d+/.test(url)) {
      return url.replace(/([?&]ps=)\d+/, "$130");
    }
  });
  async function filterResponseJson(url, json, context) {
    const stale = discardStaleHomeFeed(json, context);
    if (stale !== null) return stale;
    const removed = await NET.runJsonAsync(url, json);
    return removed + (discardStaleHomeFeed(json, context, false) || 0);
  }
  function installNetworkHooks() {
    const W = typeof unsafeWindow !== "undefined" ? unsafeWindow : window;
    const RespCtor = W.Response || Response;
    if (typeof W.fetch === "function" && !W.fetch.__bfb) {
      const origFetch = W.fetch;
      const wrapped = function(input, init) {
        let input2 = input;
        if (typeof input === "string") input2 = rewriteRequestUrl(input);
        const url = typeof input2 === "string" ? input2 : input2?.url || input2?.href || "";
        const signal = init?.signal || input?.signal;
        const context = homeRequestContext(url);
        const p = origFetch.call(this, input2, init);
        health.noteRequest(url);
        if (!isFilteredUrl(url)) return p;
        const feed = isFeedUrl(url);
        if (feed) {
          health.feedMatched++;
          health.pendingResponses++;
        }
        return p.then(async (resp) => {
          const checkAbort = () => {
            if (signal?.aborted) throw signal.reason || new (W.DOMException || DOMException)("The operation was aborted.", "AbortError");
          };
          let json;
          try {
            json = await resp.clone().json();
          } catch (e) {
            checkAbort();
            return resp;
          }
          checkAbort();
          const changed = await filterResponseJson(url, json, context);
          checkAbort();
          if (!changed) return resp;
          const h = new (W.Headers || Headers)(resp.headers);
          h.delete("content-encoding");
          h.delete("content-length");
          const filtered = new RespCtor(JSON.stringify(json), { status: resp.status, statusText: resp.statusText, headers: h });
          const preserve = (out) => {
            for (const key of ["url", "type", "redirected"]) Object.defineProperty(out, key, { value: resp[key], configurable: true });
            const clone = out.clone.bind(out);
            out.clone = () => preserve(clone());
            return out;
          };
          return preserve(filtered);
        }).finally(() => {
          if (feed) health.pendingResponses--;
        });
      };
      wrapped.__bfb = true;
      try {
        W.fetch = wrapped;
      } catch (e) {
        logErr("installNetworkHooks.fetch", e);
      }
    }
    installXhrHooks(W, {
      matches: isFilteredUrl,
      rewrite: rewriteRequestUrl,
      note: (url) => {
        health.noteRequest(url);
        if (isFeedUrl(url)) health.feedMatched++;
      },
      context: homeRequestContext,
      begin: (url) => {
        const feed = isFeedUrl(url);
        if (feed) health.pendingResponses++;
        return () => {
          if (feed) health.pendingResponses--;
        };
      },
      sync: (url, json, context) => discardStaleHomeFeed(json, context) ?? NET.runJson(url, json),
      async: filterResponseJson
    });
  }

  // src/initial-search.ts
  function nativeSearchEvents(app) {
    const provides = (app?._instance || app?._container?._vnode?.component)?.provides;
    for (const key of Reflect.ownKeys(provides || {})) {
      const bus = provides[key];
      if (typeof bus?.emit === "function" && typeof bus?.all?.has === "function" && bus.all.has("submitSearch")) return bus;
    }
    return null;
  }
  function replayInitialVideoSearch(app, state, context) {
    const store = state?.searchTypeResponse;
    const snapshot = store?.searchTypeResponse;
    const original = store?.querySearchByType;
    const bus = nativeSearchEvents(app);
    if (!bus || typeof original !== "function" || !Array.isArray(snapshot?.result) || !context.isCurrent()) return Promise.resolve(false);
    return new Promise((resolve) => {
      let finished = false;
      const restore2 = () => {
        if (store.querySearchByType === wrapped) store.querySearchByType = original;
      };
      const finish = (replayed) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        restore2();
        resolve(replayed);
      };
      const wrapped = function(params, ...rest) {
        restore2();
        if (!context.isCurrent() || params?.search_type !== "video" || params.keyword !== context.keyword || Number(params.page) !== context.page) {
          finish(false);
          return original.apply(this, [params, ...rest]);
        }
        queueMicrotask(() => queueMicrotask(() => finish(true)));
        return Promise.resolve(snapshot);
      };
      const timer = setTimeout(() => finish(false), context.waitMs ?? 500);
      try {
        store.querySearchByType = wrapped;
        bus.emit("submitSearch");
      } catch (e) {
        finish(false);
      }
    });
  }

  // src/ui/review.styles.ts
  var grid = ":where(body:has(>#bfb-badge:not(.off))) :is(.recommended-container_floor-aside,.recommended-container_overseas)>.container";
  var hidden = ':is(:empty,[hidden],[style*="display: none"],[style*="display:none"],:not([data-bfb-api]):is([style*="visibility: hidden"],[style*="visibility:hidden"]))';
  var homeReviewLayout = `
  /* 放宽原站头部的数量上限，保留其它工具的内联隐藏和 !important。 */
  ${grid}:has(.bfb-review,bfb-review-card)>.feed-card:has(.bili-video-card):not([hidden],[data-bfb-replaced]){display:block}
  :is(#app,#i_cecream,body) [data-bfb-replaced]{display:none!important}
  /* 其它脚本只移除或隐藏了唯一的内层时，自动收起空外壳。节点复用后自动失效。 */
  ${grid}>:is(.feed-card,.bili-feed-card):empty,
  ${grid}>:is(.feed-card,.bili-feed-card):has(>:is(.bili-video-card,.bili-feed-card):only-child${hidden}),
  ${grid}>.feed-card:has(>.bili-feed-card:only-child>.bili-video-card:only-child${hidden}){display:none!important}
`;
  var reviewStyle = `
    .bfb-review{outline:2px solid #fb7299 !important;outline-offset:-2px;border-radius:8px;position:relative !important}
    .bfb-tag{position:absolute;top:6px;left:6px;z-index:9;display:flex;align-items:center;gap:6px;max-width:calc(100% - 12px);box-sizing:border-box;background:#862044;color:#fff;border:1px solid #ff94b4;border-radius:7px;padding:3px 5px 3px 8px;font:600 12px/1.5 system-ui,sans-serif;box-shadow:0 2px 8px #0004}
    .bfb-tag .rs{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .bfb-tag button{border:none;border-radius:4px;background:#fff;color:#146041;font-size:12px;padding:2px 6px;cursor:pointer;white-space:nowrap}
`;
  var isolatedReviewStyle = `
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

  // src/home-review.ts
  var entries2 = /* @__PURE__ */ new Map();
  var captured = /* @__PURE__ */ new WeakMap();
  var marked = /* @__PURE__ */ new WeakMap();
  var restoredCards = /* @__PURE__ */ new WeakSet();
  var isRestoredHomeReviewCard = (card) => restoredCards.has(card);
  var cardId = (el) => el.querySelector('a[href*="/video/BV"]')?.getAttribute("href")?.match(/\/video\/(BV[0-9A-Za-z]+)(?=[/?#]|$)/)?.[1];
  var validId = (id) => /^BV[0-9A-Za-z]+$/.test(id);
  var dirty = false;
  var scheduled = false;
  var reviewing = false;
  var checkedVersion = -1;
  var watch;
  var activeMark;
  function removeSnapshot(entry) {
    entry.restored?.remove();
    entry.replaced?.removeAttribute("data-bfb-replaced");
    entry.restored = entry.replaced = void 0;
  }
  function pruneHomeReview() {
    for (const [bvid, entry] of entries2) {
      if (entry.grid.isConnected) continue;
      removeSnapshot(entry);
      entries2.delete(bvid);
    }
  }
  function rememberHomeReviewBatch(grid2, { order, hits }) {
    for (const { info, cover } of hits) {
      if (!validId(info.bvid)) continue;
      const old = entries2.get(info.bvid);
      if (old && old.grid !== grid2) removeSnapshot(old);
      const entry = old?.grid === grid2 ? old : { grid: grid2, info, order, index: -1, attempts: 0 };
      entry.order = order;
      entry.info = info;
      if (cover) entry.cover = cover;
      entries2.set(info.bvid, entry);
    }
    dirty = true;
    if (activeMark) scheduleHomeReview(activeMark);
  }
  function rememberHomeReviewCard(card, info) {
    if (!validId(info.bvid) || !isBilibiliHome() || !(card instanceof HTMLElement) || !card.isConnected || restoredCards.has(card) || cardId(card) !== info.bvid) return;
    const cell = cellOf(card);
    const grid2 = cell.parentElement;
    if (!grid2 || isUnsafeHideTarget(cell)) return;
    const old = entries2.get(info.bvid);
    if (old && old.grid !== grid2) removeSnapshot(old);
    const entry = old?.grid === grid2 ? old : { info, grid: grid2, order: [], index: -1, attempts: 0 };
    if (old === entry && captured.get(card) === info.bvid && (!CONFIG.reviewMode || entry.native === card)) return;
    captured.set(card, info.bvid);
    if (CONFIG.reviewMode) entry.native = card;
    entry.info = { ...info };
    const img = card.querySelector(".bili-video-card__cover img") ?? card.querySelector("picture img,img");
    const url = img?.currentSrc || img?.src;
    if (url && /^(?:https?:)?\/\/i\d+\.hdslb\.com\/bfs\//i.test(url)) entry.cover = url;
    if (!entry.order.length) {
      entry.index = Array.prototype.indexOf.call(grid2.children, cell);
      const order = [];
      for (let i = Math.max(0, entry.index - 5); i <= entry.index + 5; i++) {
        const id = grid2.children[i] && cardId(grid2.children[i]);
        if (id) order.push(id);
      }
      entry.order = order;
    }
    entries2.set(info.bvid, entry);
    dirty = true;
  }
  function reviewNeighbor(order, id, cells) {
    const at = order.indexOf(id);
    if (at < 0) return null;
    for (let i = at + 1; i < order.length; i++) if (cells.has(order[i])) return { cell: cells.get(order[i]), after: false };
    for (let i = at - 1; i >= 0; i--) if (cells.has(order[i])) return { cell: cells.get(order[i]), after: true };
    return null;
  }
  function dataCard({ info, cover, grid: grid2 }) {
    const card = document.createElement("article");
    const link = document.createElement("a");
    link.href = "/video/" + info.bvid + "/";
    link.target = "_blank";
    link.rel = "noopener";
    const picture = document.createElement("div");
    picture.className = "bfb-cover";
    if (typeof cover === "string" && /^(?:https?:)?\/\/i\d+\.hdslb\.com\/bfs\//i.test(cover)) {
      const image = document.createElement("img");
      image.loading = "lazy";
      image.alt = "";
      const sample = grid2.querySelector(".bili-video-card picture img")?.currentSrc;
      const suffix = sample?.match(/@\d+w_\d+h_1c_!web-home-[\w-]+\.(?:avif|webp)$/)?.[0];
      const url = cover.replace(/^(?:http:)?\/\//, "https://");
      image.src = suffix && /\.(?:jpg|png|webp)$/i.test(url) ? url + suffix : url;
      picture.append(image);
    }
    if (info.duration && info.duration > 0) {
      const duration = document.createElement("span");
      const seconds = Math.floor(info.duration);
      const clock = [Math.floor(seconds / 60) % 60, seconds % 60];
      if (seconds >= 3600) clock.unshift(Math.floor(seconds / 3600));
      duration.textContent = clock.map((unit) => String(unit).padStart(2, "0")).join(":");
      picture.append(duration);
    }
    const title = document.createElement("strong");
    title.textContent = info.title || info.bvid;
    link.append(picture, title);
    const owner = document.createElement("a");
    owner.textContent = info.up || info.uid;
    if (/^\d+$/.test(info.uid)) {
      owner.href = "https://space.bilibili.com/" + info.uid;
      owner.target = "_blank";
      owner.rel = "noopener";
    }
    card.append(link, owner);
    return card;
  }
  function restore(entry, reason, mark) {
    const slot = document.createElement("bfb-review-card");
    slot.className = "bfb-review-slot";
    slot.setAttribute(ATTR_BLOCKED, "1");
    restoredCards.add(slot);
    cacheCardInfo(slot, entry.info);
    const root = slot.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = isolatedReviewStyle;
    const card = dataCard(entry);
    mark(card, reason, entry.info);
    root.append(style, card);
    entry.attempts++;
    entry.restored = slot;
    return slot;
  }
  function visible(el) {
    if (!el?.isConnected) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    if (typeof el.checkVisibility === "function") {
      return el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
    }
    for (let current2 = el; current2; current2 = current2.parentElement) {
      const css = getComputedStyle(current2);
      if (css.display === "none" || css.visibility === "hidden" || css.opacity === "0" || css.contentVisibility === "hidden") return false;
    }
    return true;
  }
  var videoLink = 'a[href*="/video/BV"]';
  var coverBox = ".bili-video-card__cover, .bfb-cover";
  var titleText = ".bili-video-card__info--tit > a, .video-card-title, h3[title] > a, strong";
  var reasonLabel = ":scope > .bfb-tag .rs";
  var passButton = ":scope > .bfb-tag button";
  function reviewCardVisible(card) {
    if (!card || !visible(card)) return false;
    const link = card.querySelector(videoLink);
    const title = card.querySelector(titleText);
    const cover = card.querySelector(coverBox);
    const reason = card.querySelector(reasonLabel);
    const pass = card.querySelector(passButton);
    return visible(link) && getComputedStyle(link).pointerEvents !== "none" && (!cover || visible(cover)) && !!title?.textContent?.trim() && visible(title) && !!reason?.textContent && visible(reason) && visible(pass) && getComputedStyle(pass).pointerEvents !== "none";
  }
  function restoredCard(entry) {
    return entry.restored?.shadowRoot?.querySelector("article") ?? void 0;
  }
  function reconcile(grid2, group, mark) {
    for (const entry of group) entry.replaced?.removeAttribute("data-bfb-replaced");
    const cards = /* @__PURE__ */ new Map();
    const cells = /* @__PURE__ */ new Map();
    for (const card of grid2.querySelectorAll(VIDEO_CARD_SELECTOR)) {
      if (restoredCards.has(card) || card.closest(".recommended-swipe")) continue;
      const id = cardId(card);
      if (!id) continue;
      cards.set(id, card);
      const cell = cellOf(card);
      if (cell instanceof HTMLElement && cell.parentElement === grid2) cells.set(id, cell);
    }
    for (const entry of group) {
      const id = entry.info.bvid;
      const card = entry.native = cards.get(id);
      if (!card && entry.cell?.parentElement === grid2 && entry.cell.matches(".feed-card,.bili-feed-card") && !entry.cell.querySelector(VIDEO_CARD_SELECTOR) && !entry.cell.textContent?.trim()) cells.set(id, entry.cell);
      entry.cell = cells.get(id);
      if (entry.verdict?.version !== ruleVersion) {
        const verdict = dataVerdict(id, entry.info.title, entry.info.uid) || immediateVerdict(entry.info);
        entry.verdict = { version: ruleVersion, reason: verdict?.reason ?? null };
      }
      const reason = entry.verdict.reason;
      const previous = card && marked.get(card);
      if (reason && card && (previous?.id !== id || previous.version !== ruleVersion)) {
        mark(card, reason, entry.info);
        marked.set(card, { id, version: ruleVersion });
      }
      const fallback = restoredCard(entry);
      if (reason && fallback) mark(fallback, reason, entry.info);
    }
    const checks = group.map((entry) => {
      const reason = entry.verdict?.reason;
      const native = !!reason && reviewCardVisible(entry.native);
      const restored = reason && !native && entry.restored?.parentElement === grid2 && visible(entry.restored) && reviewCardVisible(restoredCard(entry)) ? entry.restored : void 0;
      return { entry, reason, native, restored };
    });
    const missing = [];
    for (const { entry, reason, native, restored } of checks) {
      const id = entry.info.bvid;
      if (!reason || native) {
        removeSnapshot(entry);
        entry.attempts = 0;
        continue;
      }
      if (!restored) {
        removeSnapshot(entry);
        if (entry.attempts < 2) missing.push({ entry, reason });
        continue;
      }
      entry.replaced = entry.cell;
      entry.replaced?.setAttribute("data-bfb-replaced", "");
      cells.set(id, restored);
    }
    for (const { entry, reason } of missing) {
      const { info, order, index: index2 } = entry;
      const original = cells.get(info.bvid);
      const near = reviewNeighbor(order, info.bvid, cells);
      const anchor = original || (near ? near.after ? near.cell.nextElementSibling : near.cell : grid2.children[index2] || grid2.querySelector(":scope > .load-more-anchor"));
      if (original) {
        entry.replaced = original;
        original.setAttribute("data-bfb-replaced", "");
      }
      const restored = restore(entry, reason, mark);
      grid2.insertBefore(restored, anchor);
      cells.set(info.bvid, restored);
    }
    if (missing.length) invalidateReview();
    watch?.observe(grid2, { childList: true });
    const attrs = { attributes: true, attributeFilter: ["hidden", "style", "class"] };
    for (const entry of group) {
      if (!entry.verdict?.reason) continue;
      if (entry.restored) watch?.observe(entry.restored, attrs);
      if (entry.cell && !entry.native) watch?.observe(entry.cell, { childList: true, subtree: true });
      for (let el = entry.native; el && el !== grid2; el = el.parentElement ?? void 0) {
        watch?.observe(el, { ...attrs, childList: true });
      }
      if (entry.native) {
        for (const selector of [videoLink, coverBox, titleText, ".bili-video-card__info--tit", ":scope > .bfb-tag", reasonLabel, passButton]) {
          const node = entry.native.querySelector(selector);
          if (node) watch?.observe(node, { ...attrs, childList: true });
        }
      }
    }
  }
  function invalidateReview() {
    dirty = true;
    if (activeMark) scheduleHomeReview(activeMark);
  }
  function scheduleHomeReview(mark) {
    if (!CONFIG.enabled || !CONFIG.reviewMode || !isBilibiliHome()) {
      activeMark = void 0;
      watch?.disconnect();
      if (!reviewing) return;
      reviewing = false;
      for (const entry of entries2.values()) {
        removeSnapshot(entry);
        entry.native = entry.cell = void 0;
        entry.attempts = 0;
      }
      return;
    }
    activeMark = mark;
    if (scheduled || !entries2.size || reviewing && checkedVersion === ruleVersion && !dirty) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      if (!CONFIG.enabled || !CONFIG.reviewMode || !isBilibiliHome()) return;
      pruneHomeReview();
      reviewing = true;
      checkedVersion = ruleVersion;
      dirty = false;
      watch ??= new MutationObserver((records) => {
        if (records.some((r) => r.target !== document.head || [...r.addedNodes, ...r.removedNodes].some((node) => node instanceof Element && node.matches('style,link[rel="stylesheet"]')))) invalidateReview();
      });
      watch.disconnect();
      if (!entries2.size) return;
      if (document.head) watch.observe(document.head, { childList: true });
      if (document.body) watch.observe(document.body, { attributes: true, attributeFilter: ["class"] });
      const groups = /* @__PURE__ */ new Map();
      for (const entry of entries2.values()) {
        if (!groups.has(entry.grid)) groups.set(entry.grid, []);
        groups.get(entry.grid).push(entry);
      }
      for (const [grid2, group] of groups) reconcile(grid2, group, mark);
    });
  }
  function homeReviewSummary() {
    if (!CONFIG.enabled || !CONFIG.reviewMode || !isBilibiliHome()) return "";
    let native = 0, restored = 0, hidden2 = 0, missing = 0;
    for (const entry of entries2.values()) {
      if (!entry.grid.isConnected || !entry.verdict?.reason) continue;
      if (entry.restored?.parentElement === entry.grid && visible(entry.restored) && reviewCardVisible(restoredCard(entry))) {
        restored++;
        if (entry.native?.isConnected) hidden2++;
      } else if (reviewCardVisible(entry.native)) native++;
      else missing++;
    }
    const detail = restored ? `（原卡缺失 ${restored - hidden2}，内容不全或隐藏 ${hidden2}）` : "";
    return `首页审查 · 原卡 ${native} · 原位补回 ${restored}${detail} · 未显示 ${missing}`;
  }

  // src/home-grid.ts
  var NAMES = /* @__PURE__ */ new Set(["RecommendContainer_FloorAside", "RecommendContainer_Overseas"]);
  var CARD_NAMES = /* @__PURE__ */ new Set(["FeedCard", "BiliVideoCard", "BiliLiveCard"]);
  var componentName = (type) => type?.__name || type?.name;
  var adapters = /* @__PURE__ */ new Set();
  var owners = /* @__PURE__ */ new Map();
  var nativeVideoTemplate;
  var hasClass = (node, name) => typeof node?.props?.class === "string" && node.props.class.split(/\s+/).includes(name);
  var isSkeleton = (props) => props?.skeleton === true || props?.skeleton === "";
  var cloneChildren = (node, children2) => ({ ...node, children: children2, dynamicChildren: null, patchFlag: -2 });
  function mapChildren(nodes, visit) {
    let changed;
    for (let i = 0; i < nodes.length; i++) {
      const child = visit(nodes[i]);
      if (!changed && child !== nodes[i]) changed = nodes.slice(0, i);
      if (changed && child !== null) changed.push(child);
    }
    return changed || nodes;
  }
  var emptyContent = (child) => child == null || Array.isArray(child) && child.every(emptyContent) || child.type === /* @__PURE__ */ Symbol.for("v-cmt") || child.type === /* @__PURE__ */ Symbol.for("v-fgt") && Array.isArray(child.children) && child.children.every(emptyContent);
  function blocked(item, batch) {
    if (!CONFIG.enabled || CONFIG.reviewMode && !batch) return false;
    const normalized = normFeedItem(item);
    if (!normalized) return false;
    const info = completeHomeInfo(normalized);
    if (batch && info.bvid) batch.order.push(info.bvid);
    const v = sourceVerdict(info);
    if (!v?.reason) return false;
    if (batch && info.bvid) batch.hits.push({ info: v.info, cover: item.pic || item.cover });
    if (CONFIG.reviewMode) return false;
    health.homeGridFiltered = true;
    recordHomeBlock(v.reason, v.info, "NET");
    return true;
  }
  function adaptHomeRender(tree, videoTemplate, onBatch) {
    let template = videoTemplate;
    const floorTypes = /* @__PURE__ */ new Set();
    const discover = (node) => {
      if (Array.isArray(node)) {
        node.forEach(discover);
        return;
      }
      if (!node || typeof node !== "object") return;
      if (componentName(node.type) === "BiliVideoCard") template ||= node;
      if (node.props?.info?.isFloor) floorTypes.add(node.type);
      if (hasClass(node, "load-more-anchor") && Array.isArray(node.children)) {
        for (const ch of node.children) if (isSkeleton(ch?.props) && ch.type && typeof ch.type === "object") floorTypes.add(ch.type);
      }
      if (Array.isArray(node.children)) node.children.forEach(discover);
    };
    let batch;
    const adapt = (root) => {
      batch = onBatch && CONFIG.enabled ? { order: [], hits: [] } : void 0;
      if (CONFIG.enabled && !CONFIG.reviewMode) discover(root);
      const result = visit(root);
      if (batch?.hits.length) onBatch?.(batch);
      batch = void 0;
      return result;
    };
    const visit = (node) => {
      if (Array.isArray(node)) return mapChildren(node, visit);
      if (!node || typeof node !== "object" || !node.__v_isVNode) return node;
      const p = node.props;
      if (CONFIG.enabled && !CONFIG.reviewMode && isSkeleton(p) && template && node.type !== template.type && floorTypes.has(node.type)) {
        return {
          ...template,
          key: node.key,
          props: { skeleton: true, animation: p.animation },
          scopeId: node.scopeId,
          slotScopeIds: node.slotScopeIds,
          ref: null,
          el: null,
          component: null,
          children: null,
          dynamicChildren: null,
          patchFlag: -2
        };
      }
      let out = node;
      if (CONFIG.enabled && !CONFIG.reviewMode && p?.info?.isFloor && Array.isArray(p.info.list)) {
        const list = p.info.list.filter((item) => !blocked(item));
        if (!list.length) return null;
        if (list.length !== p.info.list.length) out = { ...node, props: { ...p, info: {
          ...p.info,
          list,
          displayItem: list.includes(p.info.displayItem) ? p.info.displayItem : list[0]
        } }, dynamicChildren: null, patchFlag: -2 };
      } else if (p?.info && !isSkeleton(p) && CARD_NAMES.has(componentName(node.type) || "") && blocked(p.info, batch)) return null;
      if (Array.isArray(out.children)) {
        const children2 = visit(out.children);
        if (children2 === out.children) return out;
        if ((hasClass(out, "feed-card") || hasClass(out, "bili-feed-card")) && children2.every(emptyContent)) return null;
        out = cloneChildren(out, children2);
      } else if (out.children && typeof out.children === "object") {
        const slots = { ...out.children };
        for (const key of Object.keys(slots)) if (typeof slots[key] === "function") {
          const original = slots[key];
          const wrapped = (...args) => adapt(original(...args));
          Object.assign(wrapped, original);
          slots[key] = wrapped;
        }
        slots._ = 2;
        delete slots.$stable;
        out = cloneChildren(out, slots);
      }
      return out;
    };
    return adapt(tree);
  }
  function resetHomeComponentTree(tree, generation, beforeMount) {
    if (Array.isArray(tree)) return mapChildren(tree, (node) => resetHomeComponentTree(node, generation, beforeMount));
    if (!tree || typeof tree !== "object" || !tree.__v_isVNode) return tree;
    if (NAMES.has(componentName(tree.type) || "")) {
      const original = tree.props?.onVnodeBeforeMount;
      return {
        ...tree,
        key: `bfb-home:${generation}:${String(tree.key ?? componentName(tree.type))}`,
        props: { ...tree.props, onVnodeBeforeMount: (node, ...args) => {
          if (Array.isArray(original)) original.forEach((fn) => fn(node, ...args));
          else original?.(node, ...args);
          beforeMount(node);
        } },
        el: null,
        component: null,
        dynamicChildren: null,
        patchFlag: -2
      };
    }
    if (Array.isArray(tree.children)) {
      const children2 = resetHomeComponentTree(tree.children, generation, beforeMount);
      return children2 === tree.children ? tree : cloneChildren(tree, children2);
    }
    if (tree.children && typeof tree.children === "object") {
      const slots = { ...tree.children };
      for (const key of Object.keys(slots)) if (typeof slots[key] === "function") {
        const original = slots[key];
        slots[key] = Object.assign((...args) => resetHomeComponentTree(original(...args), generation, beforeMount), original);
      }
      slots._ = 2;
      delete slots.$stable;
      return cloneChildren(tree, slots);
    }
    return tree;
  }
  function attachRender(instance) {
    if (!instance || adapters.has(instance) || typeof instance.render !== "function") return;
    const original = instance.render;
    const onBatch = (batch) => queueMicrotask(() => {
      if (instance.isUnmounted) return;
      const root = instance.subTree?.el;
      if (!(root instanceof HTMLElement)) return;
      const grid2 = root.matches(".container") ? root : root.querySelector(":scope > .container");
      if (grid2?.isConnected) rememberHomeReviewBatch(grid2, batch);
    });
    instance.render = function(...args) {
      const tree = original.apply(this, args);
      try {
        return adaptHomeRender(tree, nativeVideoTemplate, onBatch);
      } catch (e) {
        logErr("首页渲染适配", e);
        return tree;
      }
    };
    adapters.add(instance);
  }
  function attachOwner(parent) {
    if (!parent || owners.has(parent) || typeof parent.render !== "function" || typeof parent.proxy?.$forceUpdate !== "function") return;
    const state = { generation: 0 };
    const original = parent.render;
    parent.render = function(...args) {
      const tree = original.apply(this, args);
      return state.generation ? resetHomeComponentTree(tree, state.generation, (node) => attachRender(node.component)) : tree;
    };
    owners.set(parent, state);
  }
  function canResetHomeFeedView() {
    return [...owners.keys()].some((parent) => !parent.isUnmounted);
  }
  async function resetHomeFeedView() {
    resetHomeCounts();
    const updates = [];
    for (const [parent, state] of owners) {
      if (parent.isUnmounted) {
        owners.delete(parent);
        continue;
      }
      state.generation++;
      parent.proxy.$forceUpdate();
      updates.push(parent.proxy.$nextTick());
    }
    await Promise.all(updates);
    if (updates.length) pruneHomeReview();
    for (const instance of adapters) if (instance.isUnmounted) adapters.delete(instance);
  }
  function attach(app) {
    let videoTemplate;
    const instances = [];
    const seen = /* @__PURE__ */ new Set();
    const walk = (node) => {
      if (!node || typeof node !== "object" || seen.has(node)) return;
      seen.add(node);
      if (componentName(node.type) === "BiliVideoCard") videoTemplate ||= node;
      if (node.component) {
        if (NAMES.has(componentName(node.component.type) || "")) instances.push(node.component);
        walk(node.component.subTree);
      }
      if (Array.isArray(node.children)) node.children.forEach(walk);
    };
    walk(app?._container?._vnode);
    if (videoTemplate) nativeVideoTemplate = {
      __v_isVNode: true,
      __v_skip: true,
      type: videoTemplate.type,
      shapeFlag: videoTemplate.shapeFlag,
      ctx: null,
      dirs: null,
      transition: null,
      suspense: null,
      anchor: null,
      appContext: null
    };
    for (const instance of instances) {
      attachOwner(instance.parent);
      attachRender(instance);
      instance.proxy?.$forceUpdate?.();
    }
  }
  function refreshHomeGrid() {
    for (const instance of adapters) {
      if (instance.isUnmounted) adapters.delete(instance);
      else instance.proxy?.$forceUpdate?.();
    }
  }
  function installHomeGrid() {
    if (!isBilibiliHome()) return;
    const watched = /* @__PURE__ */ new WeakSet();
    const observer = new MutationObserver(() => inspect());
    const connect = (app) => {
      attach(app);
      if (adapters.size) observer.disconnect();
    };
    const inspect = () => {
      for (const root of document.querySelectorAll("#app, #i_cecream")) {
        if (watched.has(root)) continue;
        watched.add(root);
        const r = root;
        if (r.__vue_app__) {
          connect(r.__vue_app__);
          continue;
        }
        const d = Object.getOwnPropertyDescriptor(r, "__vue_app__");
        if (d && (!d.configurable || d.get || d.set)) continue;
        let app;
        Object.defineProperty(r, "__vue_app__", {
          configurable: true,
          enumerable: true,
          get: () => app,
          set: (value) => {
            app = value;
            try {
              connect(value);
            } catch (e) {
              logErr("首页组件发现", e);
            }
          }
        });
      }
    };
    observer.observe(document, { childList: true, subtree: true });
    inspect();
    setTimeout(() => observer.disconnect(), 15e3);
  }

  // src/initial-data.ts
  var pendingContainers = /* @__PURE__ */ new Map();
  var observedStates = /* @__PURE__ */ new WeakMap();
  function isInitialStatePending(card) {
    if (!pendingContainers.size) return false;
    for (const selector of pendingContainers.keys()) if (!card || card.closest(selector)) return true;
    return false;
  }
  var unwrapState = (value) => value?.__v_isRef ? value.value : value;
  function piniaStateFromApp(app) {
    const provides = app?._context?.provides;
    if (!provides) return null;
    for (const key of Reflect.ownKeys(provides)) {
      const stores = provides[key]?._s;
      if (!stores || typeof stores.get !== "function") continue;
      const state = {};
      for (const name of ["feed", "searchResponse", "searchTypeResponse"]) {
        const store = stores.get(name);
        if (store) state[name] = store;
      }
      if (Object.keys(state).length) return state;
    }
    return null;
  }
  function notifyInitialState(state) {
    for (const [storeName, field] of [["feed", "data"], ["searchResponse", "searchAllResponse"], ["searchTypeResponse", "searchTypeResponse"]]) {
      const store = unwrapState(state?.[storeName]);
      const current2 = store?.[field];
      const value = unwrapState(current2);
      if (!value || typeof value !== "object") continue;
      if (current2?.__v_isRef) current2.value = { ...value };
      else store[field] = { ...value };
    }
  }
  function initialVideoSources(state) {
    if (!state || typeof state !== "object") return [];
    const feed = unwrapState(unwrapState(state.feed)?.data);
    const recommendations = [feed?.recommend?.item, feed?.head?.recommend, state.recommendData?.item];
    const candidates = [...recommendations, state.related, state.videoRelated, state.rankList, state.videoList];
    const home = isBilibiliHome();
    const sources = candidates.filter(Array.isArray).map((items) => ({ items, home: home && recommendations.includes(items) }));
    sources.push(...searchVideoSources(unwrapState(unwrapState(state.searchResponse)?.searchAllResponse)));
    sources.push(...searchVideoSources(unwrapState(unwrapState(state.searchTypeResponse)?.searchTypeResponse)));
    const seen = /* @__PURE__ */ new Set();
    return sources.filter(({ items }) => !seen.has(items) && !!seen.add(items));
  }
  var initialCount = (sources) => new Set(sources.flatMap(({ items }) => items.map((it) => it?.bvid || it))).size;
  function filterInitialState(state) {
    observeInitialMetadata(state);
    const sources = initialVideoSources(state);
    if (sources.length && !observedStates.has(state)) {
      health.initialParsed++;
      health.initialItems += initialCount(sources);
    }
    const recorded = /* @__PURE__ */ new Set();
    const home = isBilibiliHome();
    const record = (reason, info) => {
      if (!info) return;
      if (home) return recordHomeBlock(reason, info, "NET");
      const key = info.bvid || info.uid + ":" + info.title;
      if (recorded.has(key)) return;
      recorded.add(key);
      if (info.bvid && blockedLog.some((x) => x.bvid === info.bvid && x.src === "DOM")) return;
      recordBlock(reason, info, "NET");
    };
    let removed = 0;
    for (const source of sources) {
      if (source.home) rememberHomeItems(source.items);
      else removed += filterVideoList(source.items, source.norm, record);
    }
    if (sources.length) {
      const kept = initialCount(sources);
      health.initialKept += kept - (observedStates.get(state) || 0);
      observedStates.set(state, kept);
    }
    return removed;
  }
  function installInitialStateHooks(onReady) {
    const W = typeof unsafeWindow !== "undefined" ? unsafeWindow : window;
    const process = (state) => {
      try {
        observeInitialMetadata(state);
        if (!CONFIG.enabled || CONFIG.reviewMode) {
          filterInitialState(state);
          return;
        }
        const sources = initialVideoSources(state);
        const needsGate = sources.some(({ items, norm = normFeedItem }) => items.some((it) => {
          const info = norm(it);
          if (!info) return false;
          const verdict = immediateVerdict(info);
          return !verdict || !!verdict.reason;
        }));
        if (!needsGate) {
          filterInitialState(state);
          return;
        }
        const started = Date.now();
        const pageKey = location.pathname + location.search;
        const home = isBilibiliHome();
        const container = home ? HOME_RECOMMEND_CONTAINER : location.hostname === "search.bilibili.com" ? SEARCH_VIDEO_CONTAINER : VIDEO_CARD_SELECTORS.join(",");
        pendingContainers.set(container, (pendingContainers.get(container) || 0) + 1);
        const style = document.createElement("style");
        style.textContent = `${container}{visibility:hidden!important}`;
        (document.head || document.documentElement)?.appendChild(style);
        let finished = false;
        let mountTimer;
        const mountedApp = () => document.querySelector("#app")?.__vue_app__ || document.querySelector("#i_cecream")?.__vue_app__;
        const finish = () => {
          if (finished) return;
          finished = true;
          clearTimeout(watchdog);
          clearTimeout(mountTimer);
          const app = mountedApp();
          let live;
          let removed = 0;
          try {
            if (app) {
              live = piniaStateFromApp(app) || state;
              removed = filterInitialState(live);
              if (removed) notifyInitialState(live);
              if (home) refreshHomeGrid();
            }
          } catch (e) {
            logErr("首屏状态过滤", e);
          }
          const release = () => queueMicrotask(() => {
            const count = (pendingContainers.get(container) || 1) - 1;
            if (count) pendingContainers.set(container, count);
            else pendingContainers.delete(container);
            try {
              onReady();
            } catch (e) {
              logErr("首屏兜底扫描", e);
            }
            requestAnimationFrame(() => {
              try {
                onReady();
              } finally {
                style.remove();
              }
            });
          });
          const remaining = FILTER_WAIT_MS + 500 - (Date.now() - started);
          if (removed && app && location.hostname === "search.bilibili.com" && location.pathname === "/video" && remaining > 0) {
            const query = new URLSearchParams(location.search);
            const version2 = ruleVersion;
            Promise.resolve().then(() => replayInitialVideoSearch(app, live, {
              keyword: query.get("keyword") || "",
              page: Number(query.get("page") || 1),
              waitMs: Math.min(500, remaining),
              isCurrent: () => CONFIG.enabled && !CONFIG.reviewMode && ruleVersion === version2 && location.pathname + location.search === pageKey
            })).then(release, release);
          } else release();
        };
        const watchdog = setTimeout(finish, FILTER_WAIT_MS + 500);
        const waitForMount = () => {
          if (finished) return;
          if (mountedApp()) finish();
          else mountTimer = setTimeout(waitForMount, 20);
        };
        Promise.all(sources.map(({ items, norm }) => prepareVideoList(items, norm))).then(waitForMount, waitForMount);
      } catch (e) {
        logErr("首屏状态钩子", e);
      }
    };
    for (const key of ["__pinia", "__INITIAL_STATE__"]) {
      const descriptor = Object.getOwnPropertyDescriptor(W, key);
      if (descriptor && (!descriptor.configurable || descriptor.get || descriptor.set)) continue;
      let value = descriptor?.value;
      try {
        Object.defineProperty(W, key, {
          configurable: true,
          enumerable: descriptor?.enumerable ?? true,
          get: () => value,
          set: (next) => {
            value = next;
            process(next);
          }
        });
        if (value) process(value);
      } catch (e) {
        logErr("installInitialStateHooks", e);
      }
    }
  }

  // src/home-refresh.ts
  var WEB_CHANGE = 3;
  var WEB_LOAD_MORE = 4;
  var pagingGuards = /* @__PURE__ */ new WeakSet();
  var replacingFeeds = /* @__PURE__ */ new WeakSet();
  function hasNativeHomeContent(feed) {
    const head = unwrapState(feed?.data)?.head?.recommend;
    return Array.isArray(head) && head.some((item) => item && (item.goto || item.card_goto) !== "login_card");
  }
  function isHomeBrowsingInput(event) {
    return !event.defaultPrevented && !event.target?.closest?.('[id^="bfb-"], .bfb-modal-back');
  }
  function guardNativeWebPaging(feed, suspended) {
    if (!feed || pagingGuards.has(feed) || typeof feed.updateParams !== "function") return;
    const original = feed.updateParams;
    feed.updateParams = function(type, ...args) {
      if (type === WEB_LOAD_MORE && suspended()) throw new DOMException("Homepage native paging is suspended", "AbortError");
      return original.apply(this, [type, ...args]);
    };
    pagingGuards.add(feed);
  }
  function createHomeRefreshHandler(deps) {
    let busy = false;
    return (event) => {
      if (!deps.enabled() || !deps.isHome() || event.button !== 0) return;
      const target = event.target;
      const button = target?.closest(HOME_ROLL_BUTTON);
      if (!button && !target?.closest(HOME_FULL_REFRESH)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (busy || deps.loading()) return;
      busy = true;
      const disabled = button?.disabled;
      if (button) button.disabled = true;
      Promise.resolve().then(deps.refresh).then((handled) => {
        if (!handled) deps.reload();
      }, (error) => deps.failed?.(error)).finally(() => {
        busy = false;
        if (button) button.disabled = disabled;
      });
    };
  }
  function beginHomeRefreshLayoutGuard(doc) {
    const patches = [];
    const patch = (style, name, own) => {
      patches.push({ style, name, value: style.getPropertyValue(name), priority: style.getPropertyPriority(name), own });
      style.setProperty(name, own, "important");
    };
    for (const el of [doc.documentElement, doc.body]) if (el) {
      patch(el.style, "overflow-anchor", "none");
    }
    const view = doc.defaultView;
    if (doc.body && view) patch(doc.body.style, "min-height", `${Math.ceil(view.scrollY + view.innerHeight)}px`);
    let restored = false;
    return () => {
      if (restored) return;
      restored = true;
      for (const p of patches) if (p.style.getPropertyValue(p.name) === p.own && p.style.getPropertyPriority(p.name) === "important") {
        if (p.value) p.style.setProperty(p.name, p.value, p.priority);
        else p.style.removeProperty(p.name);
      }
    };
  }
  async function replaceNativeWebFeed(feed, deps, loadMore = false) {
    const previous = unwrapState(feed.data).recommend;
    const type = loadMore ? WEB_LOAD_MORE : WEB_CHANGE;
    if (!loadMore) deps.advance();
    await feed.getHead({ ...feed.getPsParams(type), fresh_type: type, fetch_row: loadMore ? Number(feed.fetch_row) + 3 : 1 });
    if (unwrapState(feed.data).recommend === previous) throw new Error("网页版推荐刷新失败，已保留原列表；未切换匿名或 App 推荐");
    if (!loadMore) feed.fetch_row = 1;
    feed.noMoreFeed = false;
    const init = feed.initRequest;
    const guardedInit = function(...args) {
      return hasNativeHomeContent(feed) ? init.apply(this, args) : Promise.resolve();
    };
    feed.initRequest = guardedInit;
    try {
      await deps.reset();
    } finally {
      if (feed.initRequest === guardedInit) feed.initRequest = init;
    }
    await deps.afterPaint();
  }
  function nativeFeed() {
    for (const root of document.querySelectorAll("#app, #i_cecream")) {
      const feed = piniaStateFromApp(root.__vue_app__)?.feed;
      if (typeof feed?.getHead === "function" && typeof feed?.getPsParams === "function") {
        guardNativeWebPaging(feed, () => CONFIG.enabled && (replacingFeeds.has(feed) || !CONFIG.reviewMode && !hasNativeHomeContent(feed)));
        return feed;
      }
    }
    return null;
  }
  function installHomeRefresh() {
    const W = typeof unsafeWindow !== "undefined" ? unsafeWindow : window;
    const isHome = isBilibiliHome;
    let running = false;
    const refresh = async (loadMore = false) => {
      const feed = nativeFeed();
      if (!feed || !canResetHomeFeedView()) return false;
      if (running) return true;
      running = true;
      replacingFeeds.add(feed);
      const restore2 = beginHomeRefreshLayoutGuard(document);
      try {
        await replaceNativeWebFeed(feed, {
          reset: resetHomeFeedView,
          advance: advanceHomeFeedEpoch,
          afterPaint: () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
        }, loadMore);
        replacingFeeds.delete(feed);
        if (W.scrollY > 0) W.dispatchEvent(new W.Event("scroll"));
        return true;
      } finally {
        restore2();
        replacingFeeds.delete(feed);
        running = false;
      }
    };
    const failed = (error) => {
      logErr("首页 WEB 完整换新", error);
      toast(error instanceof Error ? error.message : "网页版推荐刷新失败，已保留原列表", "error");
    };
    document.addEventListener("click", createHomeRefreshHandler({
      enabled: () => CONFIG.enabled,
      isHome,
      loading: () => running || !!unwrapState(nativeFeed()?.data)?.loading,
      refresh,
      reload: () => location.reload(),
      failed
    }), true);
    const recoverEmpty = () => {
      if (!CONFIG.enabled || !isHome() || running || CONFIG.reviewMode) return;
      const feed = nativeFeed();
      const data = unwrapState(feed?.data);
      if (!feed || data?.loading || feed.noMoreFeed || !Array.isArray(data?.head?.recommend) || hasNativeHomeContent(feed)) return;
      if (W.scrollY + W.innerHeight + 200 < document.body.scrollHeight) return;
      void refresh(true).catch(failed);
    };
    W.addEventListener("wheel", (event) => {
      if (isHomeBrowsingInput(event) && event.deltaY > 0) recoverEmpty();
    }, { passive: true });
    W.addEventListener("keydown", (event) => {
      if (!isHomeBrowsingInput(event) || event.target?.closest?.('input,textarea,select,[contenteditable],a,button,[role="button"]')) return;
      if (["ArrowDown", "PageDown", "End", " "].includes(event.key)) recoverEmpty();
    });
    let touchY = 0;
    W.addEventListener("touchstart", (event) => {
      touchY = event.touches[0]?.clientY ?? 0;
    }, { passive: true });
    W.addEventListener("touchmove", (event) => {
      const y = event.touches[0]?.clientY ?? touchY;
      if (isHomeBrowsingInput(event) && y < touchY) recoverEmpty();
      touchY = y;
    }, { passive: true });
  }

  // src/events.ts
  var handler = () => {
  };
  function setRulesChangedHandler(fn) {
    handler = fn;
  }
  function emitRulesChanged() {
    handler();
  }

  // src/subscriptions/refresh.ts
  function metaGet(meta, key) {
    if (!meta) return void 0;
    if (meta[key] != null) return meta[key];
    const lk = key.toLowerCase();
    for (const k in meta) if (k.toLowerCase() === lk) return meta[k];
    return void 0;
  }
  function cmpVer(a, b) {
    const pa = String(a).split(".").map((n) => parseInt(n, 10) || 0);
    const pb = String(b).split(".").map((n) => parseInt(n, 10) || 0);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      const d = (pa[i] || 0) - (pb[i] || 0);
      if (d) return d < 0 ? -1 : 1;
    }
    return 0;
  }
  var DAY_MS = 24 * 36e5;
  function parseExpires(s) {
    const m = String(s ?? "").trim().match(/^(\d+)\s*([hd])?/i);
    if (!m) return DAY_MS;
    const n = Math.max(1, parseInt(m[1], 10) || 1);
    return n * ((m[2] || "d").toLowerCase() === "h" ? 36e5 : DAY_MS);
  }
  var SUB_MAX_LEN = 2 * 1024 * 1024;
  function fetchSubText(url, cb) {
    const sent = gmRequest({
      method: "GET",
      url,
      timeout: 15e3,
      onload: (r) => {
        if (!(r.status >= 200 && r.status < 300) || !r.responseText) return cb(null, "HTTP " + r.status);
        if (r.responseText.length > SUB_MAX_LEN) return cb(null, "订阅内容过大（>2MB）");
        cb(r.responseText, null);
      },
      onerror: () => cb(null, "网络错误"),
      ontimeout: () => cb(null, "超时")
    });
    if (!sent) cb(null, "无 GM_xmlhttpRequest");
  }
  function syncSubscription(url, cb) {
    fetchSubText(url, (text2, err) => {
      const store = loadSubStore();
      const finish = (patch, ok) => {
        const prev = store[url] || {};
        if (ok) {
          store[url] = patch;
        } else if (prev.ok && prev.rules) {
          store[url] = Object.assign(prev, { error: patch.error, lastError: Date.now() });
        } else {
          store[url] = Object.assign(prev, patch);
        }
        saveSubStore(store);
        cb?.(ok);
      };
      if (err || !text2) return finish({ lastSync: Date.now(), ok: false, error: err || "空内容" }, false);
      try {
        const { meta, rules } = parseSubscription(text2);
        const count = SUB_DIMS.reduce((n, d) => n + (rules[d] && rules[d].length || 0), 0);
        finish({ meta, rules, lastSync: Date.now(), ok: true, count, error: null }, true);
        const minV = metaGet(meta, "minScriptVersion");
        if (minV && cmpVer(VERSION, minV) < 0) toast(`订阅「${metaGet(meta, "title") || url}」建议脚本升级到 ≥ ${minV}（部分规则可能未识别）`);
      } catch (e) {
        finish({ lastSync: Date.now(), ok: false, error: "解析失败" }, false);
      }
    });
  }
  function refreshSubscriptions(force, done) {
    const store = loadSubStore();
    const urls = new Set((CONFIG.subscriptions || []).map((s) => s && s.url).filter(Boolean));
    let pruned = false;
    for (const k of Object.keys(store)) {
      if (!urls.has(k)) {
        delete store[k];
        pruned = true;
      }
    }
    if (pruned) saveSubStore(store);
    const due = (CONFIG.subscriptions || []).filter((s) => {
      if (!s || !s.enabled || !s.url) return false;
      if (force) return true;
      const e = store[s.url];
      if (!e || !e.ok) return true;
      return Date.now() - (e.lastSync || 0) >= parseExpires(metaGet(e.meta, "expires"));
    });
    if (!due.length) return done?.(0);
    let pending3 = due.length;
    let changed = 0;
    due.forEach(
      (s) => syncSubscription(s.url, (ok) => {
        if (ok) changed++;
        if (--pending3 === 0) {
          if (changed) emitRulesChanged();
          done?.(changed);
        }
      })
    );
  }

  // src/hotsearch.ts
  function applyHotSearchStyle() {
    let st = document.getElementById("bfb-hotsearch-style");
    if (CONFIG.hideHotSearch) {
      if (!st) {
        st = document.createElement("style");
        st.id = "bfb-hotsearch-style";
        document.head.appendChild(st);
      }
      st.textContent = HOTSEARCH_SELECTORS.join(",") + "{display:none !important}";
    } else if (st) {
      st.remove();
    }
  }

  // src/rules.ts
  function addEntries(entries3) {
    const byArr = /* @__PURE__ */ new Map();
    for (const e of entries3) {
      const v = (e.value ? String(e.value) : "").trim();
      if (!v) continue;
      const list = byArr.get(e.arr);
      if (list) list.push(v);
      else byArr.set(e.arr, [v]);
    }
    let n = 0;
    for (const [arr, values] of byArr) n += pushUnique(arr, values);
    if (n) {
      saveConfig();
      emitRulesChanged();
    }
    return n;
  }
  function removeEntries(entries3) {
    const byArr = /* @__PURE__ */ new Map();
    for (const e of entries3) {
      let set = byArr.get(e.arr);
      if (!set) byArr.set(e.arr, set = /* @__PURE__ */ new Set());
      set.add(String(e.value));
    }
    let n = 0;
    for (const [arr, kill] of byArr) {
      let w = 0;
      for (let r = 0; r < arr.length; r++) {
        if (kill.has(String(arr[r]))) n++;
        else arr[w++] = arr[r];
      }
      arr.length = w;
    }
    if (n) {
      saveConfig();
      emitRulesChanged();
    }
    return n;
  }
  var addToList = (arr, value) => addEntries([{ arr, value }]) > 0;
  var removeFromList = (arr, value) => removeEntries([{ arr, value }]) > 0;
  function pushUnique(arr, values) {
    const seen = new Set(arr.map(String));
    let n = 0;
    for (const v of values) {
      const s = String(v);
      if (!seen.has(s)) {
        seen.add(s);
        arr.push(s);
        n++;
      }
    }
    return n;
  }
  function clearLists(...arrs) {
    let n = 0;
    for (const a of arrs) {
      n += a.length;
      a.length = 0;
    }
    if (n) {
      saveConfig();
      emitRulesChanged();
    }
    return n;
  }
  function restoreToList(arr, value, at) {
    const v = (value ? String(value) : "").trim();
    if (!v || arr.map(String).includes(v)) return;
    arr.splice(at >= 0 && at <= arr.length ? at : arr.length, 0, v);
    saveConfig();
    emitRulesChanged();
  }
  function toggleRuleDisabled(path, line) {
    const off = !isRuleDisabled(path, line);
    setRuleDisabled(path, line, off);
    saveConfig();
    emitRulesChanged();
    return off;
  }

  // src/dom.ts
  var countedEls = /* @__PURE__ */ new WeakMap();
  var recognizedCards = /* @__PURE__ */ new WeakSet();
  var recognizedCount = 0;
  var pendingCards = /* @__PURE__ */ new WeakMap();
  var repairedReview = /* @__PURE__ */ new WeakMap();
  var waitingVisuals = /* @__PURE__ */ new WeakMap();
  var hiddenCells = /* @__PURE__ */ new WeakMap();
  var localBatch = [];
  var domBatch = [];
  var batchQueued = false;
  function queueVerdict(result, apply, info) {
    if ("reason" in result) localBatch.push({ result, apply, info });
    else domBatch.push({ result, apply, info });
    if (batchQueued) return;
    batchQueued = true;
    queueMicrotask(() => {
      batchQueued = false;
      const ready2 = localBatch, batch = domBatch;
      localBatch = [];
      domBatch = [];
      for (const job of ready2) job.apply(job.result.reason, job.result.info);
      if (ready2.length) scheduleHomeReview(markCard);
      if (!batch.length) return;
      Promise.all(batch.map((job) => job.result.catch(() => ({ reason: null, info: job.info })))).then((results) => {
        results.forEach((v, index2) => batch[index2].apply(v.reason, v.info));
        scheduleHomeReview(markCard);
      });
    });
  }
  function waitForVerdict(card) {
    if (!waitingVisuals.has(card)) waitingVisuals.set(card, { value: card.style.getPropertyValue("visibility"), priority: card.style.getPropertyPriority("visibility") });
    card.style.setProperty("visibility", "hidden", "important");
  }
  function endWait(card) {
    const saved = waitingVisuals.get(card);
    if (!saved) return;
    waitingVisuals.delete(card);
    if (saved.value) card.style.setProperty("visibility", saved.value, saved.priority);
    else card.style.removeProperty("visibility");
  }
  function revealCard(card) {
    showEl(card);
    const cell = cellOf(card);
    if (hiddenCells.get(cell) === card) {
      hiddenCells.delete(cell);
      showEl(cell);
    }
  }
  function releaseReusedCell(target) {
    for (let el = target; el; el = el.parentElement) {
      const owner = hiddenCells.get(el);
      if (!owner) continue;
      if (!el.contains(owner)) {
        hiddenCells.delete(el);
        showEl(el);
      }
      break;
    }
  }
  function clearVisual(card) {
    if (!card.hasAttribute(ATTR_BLOCKED)) return;
    revealCard(card);
    card.classList.remove("bfb-review");
    const t = card.querySelector(":scope > .bfb-tag");
    if (t) t.remove();
    card.removeAttribute(ATTR_BLOCKED);
  }
  var reviewKeys = /* @__PURE__ */ new WeakMap();
  function markCard(card, reason, info) {
    if (!card.hasAttribute(ATTR_BLOCKED)) card.setAttribute(ATTR_BLOCKED, "1");
    if (!card.classList.contains("bfb-review")) card.classList.add("bfb-review");
    const key = JSON.stringify([reason, info.bvid, info.uid, info.up, info.title]);
    const old = card.querySelector(":scope > .bfb-tag");
    if (old && reviewKeys.get(card) === key) return;
    old?.remove();
    reviewKeys.set(card, key);
    const tag = document.createElement("div");
    tag.className = "bfb-tag";
    const rs = document.createElement("span");
    rs.className = "rs";
    rs.textContent = "拦截 · " + reason;
    rs.title = reason;
    tag.appendChild(rs);
    if (info.up || info.uid || info.bvid) {
      const pass = document.createElement("button");
      pass.textContent = "放行";
      pass.title = "误伤了？把该 UP 加白名单，永不再拦";
      pass.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (info.uid) addToList(CONFIG.allow.uids, info.uid);
        else if (info.up) addToList(CONFIG.allow.upNames, info.up);
        else if (info.bvid) addToList(CONFIG.allow.keywords, info.title || info.bvid);
        toast("已放行：" + (info.up || info.title || info.bvid));
        refreshPanelIfOpen();
      };
      tag.appendChild(pass);
    }
    card.appendChild(tag);
  }
  var gutterBoxes = /* @__PURE__ */ new Set();
  function applyGutterFix(box) {
    box.classList.remove("bfb-gutter-fix");
    box.style.removeProperty("column-gap");
    try {
      const cs = getComputedStyle(box);
      if (!cs.display.includes("flex") || cs.flexWrap !== "wrap") return;
      if (parseFloat(cs.columnGap) > 0) return;
      let gutter = 0;
      let sawZero = false;
      for (const ch of Array.from(box.children)) {
        const m = parseFloat(getComputedStyle(ch).marginRight) || 0;
        if (m > 0) gutter = gutter || m;
        else sawZero = true;
        if (gutter && sawZero) break;
      }
      if (!gutter || !sawZero) return;
      box.style.columnGap = gutter + "px";
      box.classList.add("bfb-gutter-fix");
      log(() => `列间距改由容器提供（${gutter}px），避免隐藏后 nth-child 奇偶错位`);
    } catch (e) {
    }
  }
  var gutterResizeArmed = false;
  function armGutterResize() {
    if (gutterResizeArmed) return;
    gutterResizeArmed = true;
    let t = null;
    window.addEventListener("resize", () => {
      if (t) clearTimeout(t);
      t = setTimeout(() => {
        t = null;
        for (const box of gutterBoxes) {
          if (!box.isConnected) gutterBoxes.delete(box);
          else applyGutterFix(box);
        }
      }, GUTTER_RECALC_MS);
    });
  }
  function fixParityGutter(box) {
    if (!box || !(box instanceof HTMLElement)) return;
    if (gutterBoxes.has(box)) return;
    gutterBoxes.add(box);
    armGutterResize();
    applyGutterFix(box);
  }
  function blockVideo(card, reason, info) {
    rememberHomeReviewCard(card, info);
    if (CONFIG.reviewMode) {
      revealCard(card);
      markCard(card, reason, info);
    } else {
      const cell = cellOf(card);
      if (cell !== card && !isUnsafeHideTarget(cell)) {
        hiddenCells.set(cell, card);
        hideEl(cell);
      }
      hideEl(card);
      if (!isBilibiliHome()) fixParityGutter(cell.parentElement);
    }
    if (!card.hasAttribute(ATTR_BLOCKED)) card.setAttribute(ATTR_BLOCKED, "1");
    if (isBilibiliHome()) return recordHomeBlock(reason, info, "DOM");
    const key = info.bvid || info.uid + ":" + info.title;
    if (countedEls.get(card) === key) return;
    countedEls.set(card, key);
    recordBlock(reason, info, "DOM");
  }
  var processCard = safe("processCard", function(card, fresh = false, extracted) {
    if (!CONFIG.enabled || isRestoredHomeReviewCard(card)) return;
    if (isInitialStatePending(card)) return;
    let info = extracted ?? extractCardInfo(card, M.needUid);
    if (!info.title && !info.up && !info.isLive) {
      if (card.hasAttribute(PROCESSED) || pendingCards.has(card)) {
        pendingCards.delete(card);
        endWait(card);
        clearVisual(card);
        card.removeAttribute(PROCESSED);
        card.removeAttribute(ATTR_API);
        countedEls.delete(card);
        cacheCardInfo(card, info);
      }
      return;
    }
    if (card.closest(SWIPE_BANNER)) return;
    if (isBilibiliHome() && info.bvid) info = completeHomeInfo(info);
    if (!recognizedCards.has(card)) {
      recognizedCards.add(card);
      health.cardsSeen = Math.max(health.cardsSeen, ++recognizedCount);
    }
    const displayed = !fresh && card.hasAttribute(PROCESSED);
    const previous = cachedCardInfo(card);
    if (previous && previous.bvid === info.bvid && previous.title === info.title) {
      info = { ...info, uid: info.uid || previous.uid, partition: info.partition || previous.partition, likes: info.likes ?? previous.likes, views: info.views ?? previous.views };
    }
    card.setAttribute(PROCESSED, "1");
    cacheCardInfo(card, info);
    const token = {};
    pendingCards.set(card, token);
    const version2 = ruleVersion;
    const apply = safe("applyVerdict", (reason, complete) => {
      if (pendingCards.get(card) !== token || version2 !== ruleVersion) return;
      pendingCards.delete(card);
      if (!card.isConnected) {
        endWait(card);
        clearVisual(card);
        card.removeAttribute(PROCESSED);
        card.removeAttribute(ATTR_API);
        return;
      }
      cacheCardInfo(card, complete);
      endWait(card);
      if (reason && CONFIG.enabled) {
        if (!CONFIG.reviewMode && card.classList.contains("bfb-review")) {
          card.classList.remove("bfb-review");
          card.querySelector(":scope > .bfb-tag")?.remove();
        }
        blockVideo(card, reason, complete);
      } else clearVisual(card);
    });
    const known = dataVerdict(info.bvid, info.title, info.uid) || immediateVerdict(info);
    if (known) {
      if ((displayed || CONFIG.reviewMode) && known.reason) rememberHomeReviewCard(card, info);
      queueVerdict(known, apply, info);
      return;
    }
    if (!displayed && !CONFIG.reviewMode) waitForVerdict(card);
    card.setAttribute(ATTR_API, "1");
    queueVerdict(evaluateVideo(info), apply, info);
  });
  function scanAddedNode(node) {
    if (!CONFIG.enabled || node.nodeType !== 1 || !node.isConnected) return false;
    const el = node;
    const self = el.matches(VIDEO_CARD_SELECTOR) && !el.hasAttribute(PROCESSED);
    if (self) processCard(el);
    if (!el.firstElementChild) return self;
    const cards = el.querySelectorAll(UNPROCESSED_CARD_SELECTOR);
    for (const card of cards) processCard(card);
    return self || cards.length > 0;
  }
  function inspectChangedCard(node, seen) {
    if (!CONFIG.enabled) return;
    const el = node.nodeType === 1 ? node : node.parentElement;
    const card = el?.closest(VIDEO_CARD_SELECTOR);
    if (!card || isRestoredHomeReviewCard(card) || el?.closest("#bfb-panel, .bfb-tag")) return;
    if (seen?.has(card)) return;
    seen?.add(card);
    const old = cachedCardInfo(card);
    if (!old) {
      processCard(card);
      return;
    }
    if (CONFIG.reviewMode && card.hasAttribute(ATTR_BLOCKED) && (!card.classList.contains("bfb-review") || !card.querySelector(":scope > .bfb-tag"))) {
      const repairKey = JSON.stringify([ruleVersion, old.bvid, old.title, old.up]);
      if (repairedReview.get(card) !== repairKey) {
        repairedReview.set(card, repairKey);
        processCard(card);
        return;
      }
    }
    const raw = extractCardInfo(card, M.needUid);
    const info = isBilibiliHome() && raw.bvid && (raw.title || raw.up || raw.isLive) ? completeHomeInfo(raw) : raw;
    if (!info.title && !info.up && !info.isLive) {
      if (card.hasAttribute(PROCESSED)) processCard(card, true, info);
      return;
    }
    if (info.bvid !== old.bvid || info.title !== old.title || info.up !== old.up || info.uid && info.uid !== old.uid || info.isLive !== old.isLive || info.isAd !== old.isAd) {
      processCard(card, true, info);
    }
  }
  function queryAllRoots(selector) {
    const out = Array.from(document.querySelectorAll(selector));
    for (const r of shadowRoots) {
      if (!r.host || !r.host.isConnected) continue;
      try {
        const found = r.querySelectorAll(selector);
        if (found.length) out.push(...found);
      } catch (e) {
        logErr("queryAllRoots", e);
      }
    }
    return out;
  }
  function scanAll() {
    if (!CONFIG.enabled) return;
    scheduleHomeReview(markCard);
    const cards = timed("scan.query", () => queryAllRoots(UNPROCESSED_CARD_SELECTOR));
    if (cards.length > health.cardsSeen) health.cardsSeen = cards.length;
    timed(
      "scan.cards",
      () => cards.forEach((card) => {
        if (card.closest && card.closest(SWIPE_BANNER)) return;
        processCard(card);
      })
    );
  }
  function rescanAfterRuleChange() {
    timed("rules.rebuild", rebuildRules);
    refreshHomeGrid();
    queryAllRoots("[" + PROCESSED + "]").forEach((el) => {
      el.removeAttribute(ATTR_API);
      pendingCards.delete(el);
      if (!CONFIG.enabled) {
        clearVisual(el);
        endWait(el);
      } else processCard(el);
    });
    scanAll();
    scanComments();
    scheduleHomeReview(markCard);
  }

  // src/scanner.ts
  var STEADY_THROTTLE_MS = 250;
  var PRUNE_ROOTS_MS = 3e4;
  function createScanScheduler(deps) {
    let firstPaint = true;
    let queued = false;
    const run = () => {
      queued = false;
      deps.scan();
    };
    const request = () => {
      if (queued) return;
      queued = true;
      if (firstPaint) deps.raf(run);
      else deps.timeout(run, STEADY_THROTTLE_MS);
    };
    return {
      request,
      toSteadyState() {
        if (!firstPaint) return;
        firstPaint = false;
      }
    };
  }
  var installed = false;
  function startScanner() {
    if (installed) return;
    installed = true;
    const scheduler = createScanScheduler({
      scan: scanAll,
      raf: (cb) => typeof requestAnimationFrame === "function" ? requestAnimationFrame(cb) : setTimeout(cb, 0),
      timeout: (cb, ms) => setTimeout(cb, ms)
    });
    const observer = new MutationObserver(
      safe("observer", (muts) => {
        let touched = false;
        const home = isBilibiliHome();
        const changedCards = /* @__PURE__ */ new Set();
        for (const m of muts) {
          if (m.removedNodes.length) releaseReusedCell(m.target);
          inspectChangedCard(m.target, changedCards);
          if (!home && (m.type === "attributes" || m.type === "characterData")) touched = true;
          if (!m.addedNodes || !m.addedNodes.length) continue;
          if (!home) touched = true;
          for (const n of m.addedNodes) {
            const el = n;
            if (scanAddedNode(n)) touched = true;
            if (n.nodeType === 1 && el.shadowRoot && el.id !== "bfb-overlay-host") {
              addShadowRoot(el.shadowRoot);
              touched = true;
            }
          }
        }
        if (!touched && (home || !changedCards.size)) return;
        scheduler.request();
      })
    );
    const observeOptions = { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["href", "title", "data-mid", "data-up-mid"] };
    observer.observe(document, observeOptions);
    const cmtObserver = new MutationObserver(safe("cmtObserver", () => scheduleCommentScan()));
    setShadowRootHandler((root) => {
      const target = root.host && isCommentTag(root.host.tagName) ? cmtObserver : observer;
      try {
        target.observe(root, target === observer ? observeOptions : { childList: true, subtree: true, characterData: true });
      } catch (e) {
      }
    });
    setInterval(pruneShadowRoots, PRUNE_ROOTS_MS);
    scanAll();
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => scheduler.toSteadyState(), { once: true });
    } else {
      scheduler.toSteadyState();
    }
  }

  // src/ui/icons.ts
  var paths = {
    shield: "M12 3 4 6v6c0 4.5 4 7.5 8 9 4-1.5 8-4.5 8-9V6z M8.5 12l2.4 2.5 4.7-5",
    base: "M4 7h3m4 0h9M4 17h9m4 0h3M9 5a2 2 0 1 0 .01 4A2 2 0 1 0 9 5M15 15a2 2 0 1 0 .01 4A2 2 0 1 0 15 15",
    black: "M21 12A9 9 0 1 1 3 12a9 9 0 1 1 18 0M6 6l12 12",
    allow: "M21 12A9 9 0 1 1 3 12a9 9 0 1 1 18 0M8 12l3 3 5-6",
    api: "M3 4h18l-7 9v6l-4 2v-8z",
    comment: "M4 4h16v13H9l-5 4z M8 9h8 M8 13h5",
    library: "M4 4v16M8 4v16m4-16v16m3-15 5 14",
    batch: "M4 5h11v12H4z M9 20h10V9 M7 9h5 M7 13h3",
    backup: "M4 5h16v5H4z M5 10v10h14V10 M10 14h4",
    cloud: "M7 18H6A5 5 0 0 1 5 8a7 7 0 0 1 13 1 4.5 4.5 0 1 1 0 9h-1 M12 20V11m-3 3 3-3 3 3",
    log: "M3 5v5h5M3 10a9 9 0 1 1 2 8M12 7v6l3 2",
    health: "M2 12h5l3-8 4 16 3-8h5",
    refresh: "M20 5v5h-5M4 19v-5h5M5 9a8 8 0 0 1 15 1M19 15a8 8 0 0 1-15-1",
    close: "M6 6l12 12M6 18 18 6",
    pause: "M8 5v14 M16 5v14",
    play: "M6 4v16l13-8z",
    video: "M4 4h16v16H4z M10 9v6l5-3z",
    text: "M4 7V4h16v3 M12 4v16 M8 20h8",
    search: "M17 10A7 7 0 1 1 3 10a7 7 0 1 1 14 0M15 15l6 6",
    chevron: "M9 6l6 6-6 6",
    eye: "M2 12S6 5 12 5s10 7 10 7-4 7-10 7-10-7-10-7z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
    hide: "M3 3l18 18M10 5a10 10 0 0 1 12 7l-3 4M6 7l-4 5s4 7 10 7l4-1M10 10a3 3 0 0 0 4 4",
    user: "M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 20c0-7 16-7 16 0",
    userMinus: "M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M2 20c0-7 14-7 14 0M16 11h6",
    down: "M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4",
    up: "M12 15V3M7 8l5-5 5 5M4 16v4h16v-4",
    share: "M14 4h6v6M20 4 10 14M9 5H4v15h15v-5",
    list: "M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11"
  };
  function icon(name, size = 17) {
    return `<svg class="bfb-icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
  }

  // src/blacklist.ts
  function resolveUidByBvid(bvid, cb) {
    fetchView(bvid, (d) => {
      if (d && d.owner) cb(String(d.owner.mid), d.owner.name || "");
      else cb("", "");
    }, void 0, true);
  }
  var REL_ERR = {
    "-101": "未登录或登录已过期",
    "-111": "CSRF 校验失败，请刷新页面重试",
    "-352": "触发 B 站风控，请稍后再试",
    22120: "该用户已在你的黑名单中"
  };
  var relErr = (code) => code == null ? "" : REL_ERR[String(code)] || "";
  function relationModify(uid, act, done) {
    const csrf = getCookie("bili_jct");
    if (!csrf) {
      done({ code: -101, msg: "", outcome: "noauth" });
      return;
    }
    gmRequest({
      method: "POST",
      url: "https://api.bilibili.com/x/relation/modify",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      // gaia_source=web_main 贴合当前官方 web 端行为，降低被风控/失败概率
      data: `fid=${encodeURIComponent(uid)}&act=${act}&re_src=11&gaia_source=web_main&csrf=${encodeURIComponent(csrf)}`,
      withCredentials: true,
      onload: (res) => {
        let code = null;
        let msg = "";
        try {
          const j = JSON.parse(res.responseText);
          code = j.code;
          msg = j.message || "";
        } catch (e) {
        }
        riskGuard.note(code);
        done({ code, msg, outcome: "replied" });
      },
      onerror: () => done({ code: null, msg: "", outcome: "neterr" })
    });
  }
  function doBlacklist(uid, upName, cb, quiet) {
    const label = upName || uid;
    const addLocal = () => {
      if (upName) setUidName(uid, upName);
      if (quiet) pushUnique(CONFIG.block.uids, [String(uid)]);
      else addToList(CONFIG.block.uids, String(uid));
    };
    relationModify(uid, 5, ({ code, msg, outcome }) => {
      addLocal();
      const ok = code === 0 || code === 22120;
      if (ok) logBlocked("拉黑", { up: upName || CONFIG.uidNames && CONFIG.uidNames[String(uid)] || "", uid: String(uid) }, "BL");
      if (!quiet) {
        if (outcome === "noauth") toast(`未登录，已本地屏蔽「${label}」(未同步账号黑名单)`, "warn");
        else if (outcome === "neterr") toast(`网络错误，已本地屏蔽：${label}`, "error");
        else if (code === 0) toast(`已拉黑并同步账号黑名单：${label}（刷新后不再推荐）`, "success", { label: "撤销", onClick: () => unblockUp(String(uid), upName) });
        else if (code === 22120) toast(`「${label}」此前已在账号黑名单，已本地同步`, "success");
        else toast(`账号侧拉黑失败（${relErr(code) || msg || "code " + code}），已本地屏蔽：${label}`, "warn");
      }
      cb?.(ok, code);
    });
  }
  function unblockUp(uid, upName, cb) {
    const label = upName || uid;
    relationModify(uid, 6, ({ code, msg, outcome }) => {
      removeFromList(CONFIG.block.uids, String(uid));
      const ok = code === 0 && outcome === "replied";
      if (outcome === "noauth") toast(`已移出本地屏蔽：${label}（未登录，账号黑名单未变动）`, "warn");
      else if (outcome === "neterr") toast(`网络错误，已移出本地屏蔽：${label}`, "error");
      else toast(ok ? `已撤销拉黑：${label}（刷新后恢复推荐）` : `账号侧撤销失败（${relErr(code) || msg || "code " + code}），已移出本地屏蔽：${label}`, ok ? "success" : "warn");
      cb?.(ok, code);
    });
  }
  var BL_DELAY = 900;
  var BL_JITTER = 700;
  function doBlacklistMany(targets, cb, onProgress) {
    const list = [];
    const seen = /* @__PURE__ */ new Set();
    for (const t of targets) {
      const uid = String(t && t.uid || "");
      if (uid && !seen.has(uid)) {
        seen.add(uid);
        list.push({ uid, name: t && t.name || "" });
      }
    }
    let added = 0;
    let already = 0;
    let done = 0;
    let i = 0;
    const failed = [];
    let cancelled = false;
    let finished = false;
    let timer = null;
    const noCsrf = !getCookie("bili_jct");
    const snapshot = (paused) => ({
      done,
      added,
      already,
      ok: added + already,
      fail: failed.length,
      total: list.length,
      paused: !!paused,
      wait: paused ? Math.ceil(riskGuard.remaining() / 1e3) : 0,
      cancelled
    });
    const report = (paused) => onProgress?.(snapshot(paused));
    const finish = () => {
      if (finished) return;
      finished = true;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      if (CONFIG.debug && failed.length) {
        const byCode = {};
        failed.forEach((f) => byCode[String(f.code)] = (byCode[String(f.code)] || 0) + 1);
        log("批量拉黑失败按 code 分布：", byCode, failed);
      }
      if (list.length) {
        saveConfig();
        emitRulesChanged();
      }
      cb?.({ added, already, failed, total: list.length, done, cancelled });
    };
    const next = () => {
      if (cancelled || i >= list.length) return finish();
      if (riskGuard.blocked()) {
        report(true);
        timer = setTimeout(next, riskGuard.remaining() + 50);
        return;
      }
      timer = null;
      const t = list[i++];
      doBlacklist(
        t.uid,
        t.name,
        (s, code) => {
          done++;
          if (code === 0) added++;
          else if (code === 22120) already++;
          else failed.push({ uid: t.uid, code });
          report(false);
          if (cancelled) return finish();
          timer = setTimeout(next, noCsrf ? 0 : BL_DELAY + Math.random() * BL_JITTER);
        },
        true
      );
    };
    if (!list.length) finish();
    else next();
    return {
      cancel() {
        if (finished) return;
        cancelled = true;
        if (timer) finish();
      }
    };
  }
  function blacklistUp(info, cb, cardEl = null) {
    let uid = info && info.uid ? String(info.uid) : "";
    let upName = info && info.up || "";
    let bvid = info && info.bvid || "";
    if (cardEl) {
      const live = extractCardInfo(cardEl);
      uid = uid || live.uid;
      upName = upName || live.up;
      bvid = bvid || live.bvid;
    }
    if (CONFIG.blacklistCollab && bvid) {
      toast("正在读取联合投稿名单…");
      fetchView(bvid, (d) => {
        const targets = [];
        if (d && d.owner) targets.push({ uid: d.owner.mid, name: d.owner.name || "" });
        if (d && Array.isArray(d.staff)) d.staff.forEach((s) => targets.push({ uid: s.mid, name: s.name || "" }));
        if (!targets.length && uid) targets.push({ uid, name: upName });
        if (!targets.length) {
          if (upName) {
            addToList(CONFIG.block.upNames, upName);
            toast(`未能解析名单，已按 UP 名本地屏蔽：${upName}`);
          } else {
            toast("该卡片信息不足，无法拉黑");
          }
          cb?.(false);
          return;
        }
        doBlacklistMany(targets, (r) => {
          const ok = r.added + r.already;
          toast(targets.length > 1 ? `联合投稿：已拉黑 ${ok}/${r.total} 位作者${r.failed.length ? `（失败 ${r.failed.length}）` : ""}` : `已拉黑：${targets[0].name || targets[0].uid}`);
          cb?.(ok > 0);
        });
      }, void 0, true);
      return;
    }
    if (uid) {
      doBlacklist(uid, upName, cb);
      return;
    }
    if (bvid) {
      toast("正在解析该 UP 的 UID…");
      resolveUidByBvid(bvid, (rid, rname) => {
        if (rid) {
          doBlacklist(rid, rname || upName, cb);
        } else if (upName) {
          addToList(CONFIG.block.upNames, upName);
          toast(`未能解析 UID，已按 UP 名本地屏蔽：${upName}`);
          cb?.(false);
        } else {
          toast("未能解析该 UP，已跳过");
          cb?.(false);
        }
      });
      return;
    }
    if (upName) {
      addToList(CONFIG.block.upNames, upName);
      toast(`该卡片没拿到 UID/BV，已按 UP 名本地屏蔽：${upName}`);
    } else {
      toast("该卡片信息不足，无法拉黑");
    }
    cb?.(false);
  }
  var BLACKS_PAGE_SIZE = 50;
  var BLACKS_DELAY = 400;
  var BLACKS_JITTER = 300;
  var BLACKS_RETRY_MAX = 4;
  var BLACKS_MAX_PAGES = 400;
  function importAccountBlacklist(cb, onProgress) {
    const uids = [];
    const names = {};
    let total = 0;
    let retries = 0;
    const finish = (truncated) => {
      const added = pushUnique(CONFIG.block.uids, uids);
      for (const uid of Object.keys(names)) setUidName(uid, names[uid]);
      if (added || Object.keys(names).length) {
        saveConfig();
        emitRulesChanged();
      }
      cb({ total, fetched: uids.length, added, truncated });
    };
    const page = (pn) => {
      if (pn > BLACKS_MAX_PAGES) return finish(true);
      if (riskGuard.blocked()) {
        onProgress?.(uids.length, total, true);
        setTimeout(() => page(pn), riskGuard.remaining() + 50);
        return;
      }
      const sent = gmRequest({
        method: "GET",
        url: `https://api.bilibili.com/x/relation/blacks?re_version=0&ps=${BLACKS_PAGE_SIZE}&pn=${pn}`,
        withCredentials: true,
        timeout: 12e3,
        onload: (r) => {
          let j = null;
          try {
            j = JSON.parse(r.responseText);
          } catch (e) {
          }
          const code = j && typeof j.code === "number" ? j.code : null;
          riskGuard.note(code);
          if (code !== null && RISK_CODES.has(code)) {
            if (++retries > BLACKS_RETRY_MAX) return finish(true);
            onProgress?.(uids.length, total, true);
            setTimeout(() => page(pn), riskGuard.remaining() + 50);
            return;
          }
          if (!j || code !== 0 || !j.data) return cb(null);
          retries = 0;
          const list = Array.isArray(j.data.list) ? j.data.list : [];
          total = typeof j.data.total === "number" ? j.data.total : total;
          for (const it of list) {
            if (!it || it.mid == null) continue;
            const uid = String(it.mid);
            uids.push(uid);
            if (it.uname) names[uid] = String(it.uname);
          }
          onProgress?.(uids.length, total, false);
          if (list.length >= BLACKS_PAGE_SIZE) setTimeout(() => page(pn + 1), BLACKS_DELAY + Math.random() * BLACKS_JITTER);
          else finish(false);
        },
        onerror: () => cb(null),
        ontimeout: () => cb(null)
      });
      if (!sent) cb(null);
    };
    page(1);
  }

  // src/home-feedback.ts
  function findNativeHomeFeedback(root, card, bvid) {
    const seen = /* @__PURE__ */ new Set();
    const walk = (node) => {
      if (!node || typeof node !== "object" || seen.has(node)) return;
      seen.add(node);
      const props = node.props;
      if (node.el === card && node.type?.name === "BiliVideoCard" && props?.info?.bvid === bvid && props.info.goto === "av" && props.info.dislike_switch && typeof props.onClickNointerest === "function") return props;
      const subtree = walk(node.component?.subTree) || walk(node.suspense?.activeBranch);
      if (subtree) return subtree;
      if (Array.isArray(node.children)) for (const child of node.children) {
        const match = walk(child);
        if (match) return match;
      }
    };
    return walk(root);
  }
  var sentCards = /* @__PURE__ */ new WeakMap();
  function sendHomeBlockFeedback(card, bvid) {
    try {
      if (!isBilibiliHome() || !card.isConnected || !/^BV[0-9A-Za-z]+$/.test(bvid) || sentCards.get(card) === bvid || riskGuard.blocked() || !getCookie("bili_jct")) return;
      const href = card.querySelector('a[href*="/video/"]')?.getAttribute("href");
      if (href?.match(/\/video\/(BV[0-9A-Za-z]+)(?=[/?#]|$)/)?.[1] !== bvid) return;
      for (const root of document.querySelectorAll("#app, #i_cecream")) {
        const nativeRoot = root;
        const native = findNativeHomeFeedback(nativeRoot._vnode ?? nativeRoot.__vue_app__?._container?._vnode, card, bvid);
        if (!native?.onClickNointerest) continue;
        sentCards.set(card, bvid);
        for (const option of [
          { text: "内容不感兴趣", value: 1, reason: 1 },
          { text: "不想看此UP主", value: 2, reason: 4 }
        ]) {
          try {
            void Promise.resolve(native.onClickNointerest(option)).catch((e) => logErr("首页屏蔽反馈", e));
          } catch (e) {
            logErr("首页屏蔽反馈", e);
          }
        }
        return;
      }
    } catch (e) {
      logErr("首页屏蔽反馈", e);
    }
  }

  // src/ui/menu/locate.ts
  function elementOf(t) {
    return t instanceof Element ? t : null;
  }
  var foreignControls = [
    ".gz_shielding_button",
    ".gz_def_shielding_button",
    ".gz_shielding_comment_button",
    ".gz_shielding_comment_after_button",
    ".gz-shielding-comment-menu-entry",
    ".sponsorBlockCategoryPill",
    ".sponsorCategoryTooltip",
    ".sbSegmentOverlay",
    "#sponsorBlockPopupContainer"
  ].join(",");
  function onForeignControl(e) {
    return e.defaultPrevented || !!elementOf(e.target)?.closest(foreignControls);
  }
  function findCard(e) {
    const path = e.composedPath && e.composedPath() || [];
    for (const node of path) {
      const el = elementOf(node);
      if (el?.matches(foreignControls)) return null;
      if (el && (el.localName === "bfb-review-card" || el.matches(VIDEO_CARD_SELECTOR))) return el;
    }
    const t = elementOf(e.target);
    return t ? t.closest(VIDEO_CARD_SELECTOR + ",bfb-review-card") : null;
  }
  function findVideoPageUp(e) {
    if (pageType() !== "播放页") return null;
    const path = e.composedPath && e.composedPath() || [];
    let link = null;
    for (const node of path) {
      const el = elementOf(node);
      if (!el) continue;
      if (isCommentTag(el.tagName) || el.matches(PAGE_HEADER_SELECTOR)) return null;
      if (!link && el.matches('a[href*="space.bilibili.com"]')) link = el;
    }
    if (!link) return null;
    const uid = ((link.getAttribute("href") || "").match(/space\.bilibili\.com\/(\d+)/) || [])[1] || "";
    if (!uid) return null;
    let up = (link.getAttribute("title") || link.textContent || "").trim();
    if (!up) {
      const box = link.closest(VIDEO_PAGE_UP_BOX);
      const nameEl = box && box.querySelector(VIDEO_PAGE_UP_NAME);
      up = (nameEl && (nameEl.getAttribute("title") || nameEl.textContent) || "").trim();
    }
    return { uid, up, bvid: (location.pathname.match(/(BV[0-9A-Za-z]+)/) || [])[1] || "" };
  }
  function findCommentHost(e) {
    const path = e.composedPath && e.composedPath() || [];
    for (const node of path) {
      const host = asCommentHost(elementOf(node));
      if (host) return host;
    }
    return null;
  }

  // src/ui/confirm.ts
  var current = null;
  function baseModal(opts, fill) {
    return new Promise((resolve) => {
      if (current) current.close();
      const previous = document.activeElement;
      const back = document.createElement("div");
      back.className = "bfb-modal-back";
      const box = document.createElement("div");
      box.className = "bfb-modal" + (opts.danger ? " danger" : "");
      box.setAttribute("role", "dialog");
      box.setAttribute("aria-modal", "true");
      const title = document.createElement("div");
      title.className = "bfb-modal-title";
      title.id = "bfb-modal-title";
      box.setAttribute("aria-labelledby", title.id);
      title.textContent = opts.title || "确认操作";
      box.appendChild(title);
      let done = false;
      const ctl = { close: () => settle(null) };
      const settle = (v) => {
        if (done) return;
        done = true;
        document.removeEventListener("keydown", onKey, true);
        back.remove();
        if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
        if (current === ctl) current = null;
        resolve(v);
      };
      let valueGetter = () => null;
      const submit = () => settle(valueGetter());
      const cancel = () => settle(null);
      const onKey = (e) => {
        if (e.isComposing) return;
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          cancel();
        } else if (e.key === "Enter" && e.target instanceof HTMLInputElement && box.contains(e.target)) {
          e.preventDefault();
          e.stopPropagation();
          submit();
        } else if (e.key === "Tab") {
          const options = Array.from(box.querySelectorAll("input,button"));
          const index2 = options.findIndex((el) => el === document.activeElement);
          e.preventDefault();
          options[(index2 + (e.shiftKey ? -1 : 1) + options.length) % options.length]?.focus();
        }
      };
      const filled = fill(box, submit, cancel);
      box.addEventListener("keydown", (e) => e.stopPropagation());
      const msg = box.querySelector(".bfb-modal-msg");
      if (msg) {
        msg.id = "bfb-modal-msg";
        box.setAttribute("aria-describedby", msg.id);
      }
      valueGetter = filled.value;
      back.appendChild(box);
      (document.body || document.documentElement).appendChild(back);
      current = ctl;
      back.onclick = (e) => {
        if (e.target === back) cancel();
      };
      document.addEventListener("keydown", onKey, true);
      (filled.focus || box).focus();
    });
  }
  function mkBtns(opts, submit, cancel) {
    const btns = document.createElement("div");
    btns.className = "bfb-modal-btns";
    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "bfb-modal-btn ghost";
    cancelBtn.textContent = opts.cancelText || "取消";
    cancelBtn.onclick = cancel;
    const ok = document.createElement("button");
    ok.type = "button";
    ok.className = "bfb-modal-btn" + (opts.danger ? " danger" : "");
    ok.textContent = opts.okText || "确定";
    ok.onclick = submit;
    btns.append(cancelBtn, ok);
    return { btns, ok: opts.danger ? cancelBtn : ok };
  }
  function confirmModal(message, opts = {}) {
    return baseModal(opts, (box, submit, cancel) => {
      const msg = document.createElement("div");
      msg.className = "bfb-modal-msg";
      msg.textContent = message;
      box.appendChild(msg);
      const { btns, ok } = mkBtns(opts, submit, cancel);
      box.appendChild(btns);
      return { focus: ok, value: () => true };
    }).then((v) => v === true);
  }
  function promptModal(message, opts = {}) {
    return baseModal(opts, (box, submit, cancel) => {
      const msg = document.createElement("div");
      msg.className = "bfb-modal-msg";
      msg.textContent = message;
      box.appendChild(msg);
      const input = document.createElement("input");
      input.type = "text";
      input.className = "bfb-modal-input";
      input.setAttribute("aria-labelledby", "bfb-modal-msg");
      if (opts.placeholder) input.placeholder = opts.placeholder;
      if (opts.value) input.value = opts.value;
      box.appendChild(input);
      const { btns } = mkBtns(opts, submit, cancel);
      box.appendChild(btns);
      return { focus: input, value: () => input.value };
    });
  }

  // src/ui/menu/shared.ts
  function confirmBlacklist(name) {
    return confirmModal(`确定拉黑「${name}」并写入账号黑名单？
刷新后不再推荐、不可一键撤销（未登录则仅本地屏蔽）。`, {
      title: "拉黑确认",
      okText: "拉黑",
      danger: true
    });
  }

  // src/ui/menu/overlay.ts
  var menuCSS = `
  #bfb-ctxmenu {
    position:absolute;left:0;top:0;
    z-index:1;pointer-events:auto;box-sizing:border-box;
    /* 按最长一行定宽，translate 的百分比跟随菜单实际尺寸，无需同步测量。 */
    transform:translate(clamp(8px,var(--x),var(--bounds-w,100vw) - 100% - 8px),
                        clamp(8px,var(--y),var(--bounds-h,100vh) - 100% - 8px));
    width:max-content;max-width:min(210px,100% - 16px);max-height:calc(100% - 16px);
    padding:3px;overflow:auto;overscroll-behavior:contain;user-select:none;
    color:var(--ink);background:var(--paper);border:1px solid var(--line);border-radius:8px;box-shadow:0 6px 20px #0002;
  }
  @supports (width:1cqw) {
    :host{container-type:size}
    #bfb-ctxmenu{--bounds-w:100cqw;--bounds-h:100cqh}
  }
  .bfb-ctx-item {
    appearance:none;display:flex;align-items:center;box-sizing:border-box;gap:7px;cursor:pointer;
    width:100%;min-width:0;margin:0;padding:5px 7px;border:0;border-radius:4px;
    font:inherit;font-size:13px;font-weight:500;line-height:18px;text-align:left;
    overflow-wrap:anywhere;white-space:normal;color:inherit;background:none
  }
  .bfb-icon{flex:none;display:block;color:var(--sub);pointer-events:none}
  .bfb-ctx-item code{font:12px/1 Consolas,ui-monospace,monospace;color:var(--sub)}
  .bfb-ctx-item:is([data-icon="userMinus"],[data-icon="video"],[data-icon="list"]) .bfb-icon{color:var(--blue)}
  .bfb-ctx-item[data-icon="black"] .bfb-icon{color:var(--danger)}
  .bfb-ctx-item:is(:hover,:focus-visible){background:var(--soft)}
  .bfb-ctx-item:focus-visible{outline:1px solid var(--sub);outline-offset:-1px}
  .ctx-divider{margin:3px 6px;height:1px;background:var(--line)}
`;
  var overlayHost = null;
  var overlayRoot = null;
  function getOverlayRoot() {
    if (overlayRoot) {
      if (!overlayRoot.host.isConnected) document.documentElement.appendChild(overlayRoot.host);
      return overlayRoot;
    }
    const host = document.createElement("div");
    host.id = "bfb-overlay-host";
    host.style.cssText = "position:fixed;inset:0;z-index:100002;pointer-events:none;contain:strict";
    const root = host.attachShadow({ mode: "open" });
    const st = document.createElement("style");
    st.textContent = menuCSS + ".blk{position:fixed;pointer-events:auto;background:rgba(251,114,153,.95);color:#fff;border-radius:8px;padding:4px 10px;font-size:12px;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.28);font-family:system-ui,Arial;user-select:none;display:none}.blk:hover{background:#fb7299}.hidev{position:fixed;pointer-events:auto;background:rgba(45,45,52,.92);color:#fff;border-radius:8px;padding:4px 10px;font-size:12px;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.28);font-family:system-ui,Arial;user-select:none;display:none}.hidev:hover{background:#2d2d34}";
    root.appendChild(st);
    (document.documentElement || document.body).appendChild(host);
    overlayHost = host;
    overlayRoot = root;
    return root;
  }

  // src/ui/menu/context.ts
  function showVideoPageUpMenu(e) {
    const info = findVideoPageUp(e);
    if (!info) return;
    const label = info.up || "UID " + info.uid;
    e.preventDefault();
    e.stopPropagation();
    const items = [];
    const sel = selectedText();
    if (sel) {
      items.push({
        icon: "list",
        label: `屏蔽含「${sel}」关键词`,
        act: () => {
          addToList(CONFIG.block.keywords, sel);
          toast(`已加入关键词：${sel}`);
          refreshPanelIfOpen();
        }
      });
    }
    items.push({
      icon: "userMinus",
      label: `屏蔽 UP「${label}」`,
      act: () => {
        addToList(CONFIG.block.uids, info.uid);
        toast(`已屏蔽 UP：${label}（此后不再向你推荐其视频）`);
        refreshPanelIfOpen();
      }
    });
    items.push({
      icon: "black",
      label: "拉黑 UP 主（同步到账号）",
      act: () => {
        confirmBlacklist(label).then((ok) => {
          if (ok) blacklistUp(info, refreshPanelIfOpen);
        });
      }
    });
    items.push({
      icon: "allow",
      label: "将 UP 主加入白名单",
      act: () => {
        addToList(CONFIG.allow.uids, info.uid);
        toast(`已加入白名单：${label}`);
        refreshPanelIfOpen();
      }
    });
    if (info.bvid) {
      items.push({
        icon: "video",
        label: "屏蔽此视频",
        bvid: info.bvid,
        act: () => {
          addToList(CONFIG.block.bvids, info.bvid);
          toast(`已屏蔽视频：${info.bvid}`);
          refreshPanelIfOpen();
        }
      });
    }
    items.push({ icon: "base", label: "打开设置面板", act: openPanel });
    renderCtxMenu(e, items);
  }
  var ctxMenuEl = null;
  function closeCtxMenu() {
    if (ctxMenuEl) {
      ctxMenuEl.remove();
      ctxMenuEl = null;
    }
  }
  var hasSelection = false;
  function onMenuSelectionChange() {
    hasSelection = window.getSelection()?.type === "Range";
  }
  function selectedText() {
    if (!hasSelection) return "";
    const t = window.getSelection()?.toString().trim() || "";
    return t.length <= 30 ? t : "";
  }
  function shouldUseNativeContextMenu(shiftKey, inverted) {
    return shiftKey !== inverted;
  }
  function menuCardInfo(card) {
    const cached2 = cachedCardInfo(card);
    if (cached2 && card.localName === "bfb-review-card") return cached2;
    if (cached2?.bvid && cached2.up) {
      const href = card.querySelector('a[href*="/video/"]')?.getAttribute("href");
      if (href?.match(/\/video\/(BV[0-9A-Za-z]+)/)?.[1] === cached2.bvid) return cached2;
    }
    return extractCardInfo(card, false);
  }
  function blockUid(card, info) {
    if (info.uid) return info.uid;
    const fresh = extractCardInfo(card, true);
    return fresh.up === info.up && fresh.bvid === info.bvid ? fresh.uid : "";
  }
  function onContextMenu(e) {
    closeCtxMenu();
    if (shouldUseNativeContextMenu(e.shiftKey, CONFIG.invertShiftRightClick)) return;
    if (!CONFIG.enabled || !CONFIG.rightClickBlock || onForeignControl(e)) return;
    if (CONFIG.comment.enabled) {
      const cmtHost = findCommentHost(e);
      if (cmtHost) {
        const c = readCmt(cmtHost);
        const citems = [];
        const csel = selectedText();
        if (csel) {
          citems.push({
            icon: "list",
            label: `屏蔽评论关键词「${csel}」`,
            act: () => {
              addToList(CONFIG.comment.keywords, csel);
              toast(`已加入评论关键词：${csel}`);
              refreshPanelIfOpen();
            }
          });
        }
        if (c.uname) {
          citems.push({
            icon: "userMinus",
            label: `屏蔽评论用户「${c.uname}」`,
            act: () => {
              addToList(CONFIG.comment.userNames, c.uname);
              toast(`已屏蔽评论用户：${c.uname}`);
              refreshPanelIfOpen();
            }
          });
        }
        if (citems.length) {
          e.preventDefault();
          e.stopPropagation();
          renderCtxMenu(e, citems);
          return;
        }
      }
    }
    const card = findCard(e);
    if (!card) return showVideoPageUpMenu(e);
    const info = menuCardInfo(card);
    if (!info.up && !info.bvid) return;
    e.preventDefault();
    e.stopPropagation();
    const items = [];
    const sel = selectedText();
    if (sel) {
      items.push({
        icon: "list",
        label: `屏蔽含「${sel}」关键词`,
        act: () => {
          addToList(CONFIG.block.keywords, sel);
          toast(`已加入关键词：${sel}`);
          refreshPanelIfOpen();
        }
      });
    }
    if (info.up) {
      const up = info.up;
      items.push({
        icon: "userMinus",
        label: `屏蔽 UP「${up}」`,
        act: () => {
          const uid = blockUid(card, info);
          const added = uid ? addToList(CONFIG.block.uids, uid) : addToList(CONFIG.block.upNames, up);
          if (added) {
            rememberHomeReviewCard(card, info);
            sendHomeBlockFeedback(card, info.bvid);
          }
          toast(`已屏蔽 UP：${up}`);
          refreshPanelIfOpen();
        }
      });
      items.push({
        icon: "black",
        label: "拉黑 UP 主（同步到账号）",
        act: () => {
          confirmBlacklist(up).then((ok) => {
            if (!ok) return;
            rememberHomeReviewCard(card, info);
            sendHomeBlockFeedback(card, info.bvid);
            blacklistUp(info, refreshPanelIfOpen, card);
          });
        }
      });
      items.push({
        icon: "allow",
        label: "将 UP 主加入白名单",
        act: () => {
          addToList(CONFIG.allow.upNames, up);
          toast(`已加入白名单：${up}`);
          refreshPanelIfOpen();
        }
      });
    }
    if (info.bvid) {
      const bvid = info.bvid;
      items.push({
        icon: "video",
        label: "屏蔽此视频",
        bvid,
        act: () => {
          if (addToList(CONFIG.block.bvids, bvid)) {
            rememberHomeReviewCard(card, info);
            sendHomeBlockFeedback(card, bvid);
          }
          toast(`已屏蔽视频：${bvid}`);
          refreshPanelIfOpen();
        }
      });
    }
    items.push({
      icon: "hide",
      label: "临时隐藏这张卡片",
      act: () => {
        card.setAttribute(PROCESSED, "1");
        blockVideo(card, "手动", info);
      }
    });
    items.push({ icon: "base", label: "打开设置面板", act: openPanel });
    renderCtxMenu(e, items);
  }
  function renderCtxMenu(e, items) {
    const menu = document.createElement("div");
    menu.id = "bfb-ctxmenu";
    menu.setAttribute("role", "menu");
    menu.setAttribute("aria-label", "屏蔽操作");
    const rows = items.map((it, index2) => {
      if (index2 && it.icon === "base") {
        const line = document.createElement("div");
        line.className = "ctx-divider";
        menu.appendChild(line);
      }
      const row = document.createElement("button");
      row.type = "button";
      row.setAttribute("role", "menuitem");
      row.className = "bfb-ctx-item";
      row.dataset.icon = it.icon;
      row.innerHTML = icon(it.icon, 15);
      const label = document.createElement("span");
      label.textContent = it.bvid ? it.label + " " : it.label;
      if (it.bvid) {
        const id = document.createElement("code");
        id.textContent = it.bvid;
        label.appendChild(id);
      }
      row.appendChild(label);
      row.onclick = () => {
        closeCtxMenu();
        it.act();
      };
      menu.appendChild(row);
      return row;
    });
    menu.onkeydown = (e2) => e2.stopPropagation();
    menu.style.setProperty("--x", e.clientX + "px");
    menu.style.setProperty("--y", e.clientY + "px");
    getOverlayRoot().appendChild(menu);
    ctxMenuEl = menu;
    if (e.button !== 2 || "pointerType" in e && !e.pointerType) rows[0]?.focus({ preventScroll: true });
  }
  function onMenuKeyDown(e) {
    const menu = ctxMenuEl;
    if (!menu) return;
    if (e.key === "Escape" || e.key === "Tab") {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
      closeCtxMenu();
      return;
    }
    const direction = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!direction) return;
    e.preventDefault();
    e.stopPropagation();
    const rows = Array.from(menu.querySelectorAll("button"));
    const index2 = rows.indexOf(getOverlayRoot().activeElement);
    const next = index2 < 0 ? direction === 1 ? 0 : rows.length - 1 : (index2 + direction + rows.length) % rows.length;
    rows[next]?.focus();
  }

  // src/ui/menu/hover.ts
  var hoverBtns = null;
  var hoverCard = null;
  function hoverInfo(card) {
    return cachedCardInfo(card) || extractCardInfo(card);
  }
  function ensureHoverBtns() {
    if (hoverBtns) return hoverBtns;
    const root = getOverlayRoot();
    const blk = document.createElement("div");
    blk.className = "blk";
    blk.textContent = "拉黑 UP";
    blk.title = "拉黑该 UP（同步账号黑名单）";
    blk.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const card = hoverCard;
      if (!card) return;
      const info = hoverInfo(card);
      const label = info.up || info.bvid;
      if (!label) {
        toast("该卡片信息不足，无法拉黑");
        return;
      }
      confirmBlacklist(label).then((ok) => {
        if (!ok) return;
        rememberHomeReviewCard(card, info);
        sendHomeBlockFeedback(card, info.bvid);
        blacklistUp(info, refreshPanelIfOpen, card);
        hideHoverBtn();
      });
    };
    root.appendChild(blk);
    const hidev = document.createElement("div");
    hidev.className = "hidev";
    hidev.textContent = "不看这个";
    hidev.title = "不再显示这个视频（按 BV 号屏蔽，刷新后仍隐藏，可在黑名单撤销）";
    hidev.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!hoverCard) return;
      const info = hoverInfo(hoverCard);
      const bvid = info.bvid;
      if (!bvid) {
        toast("该卡片没有 BV 号，无法按视频隐藏", "warn");
        return;
      }
      if (addToList(CONFIG.block.bvids, bvid)) {
        rememberHomeReviewCard(hoverCard, info);
        sendHomeBlockFeedback(hoverCard, bvid);
        toast(`已隐藏这个视频：${info.title || bvid}`, "success", { label: "撤销", onClick: () => removeFromList(CONFIG.block.bvids, bvid) });
      } else {
        toast("该视频此前已隐藏");
      }
      refreshPanelIfOpen();
      hideHoverBtn();
    };
    root.appendChild(hidev);
    hoverBtns = { blk, hidev };
    return hoverBtns;
  }
  function hideHoverBtn() {
    if (hoverBtns) {
      hoverBtns.blk.style.display = "none";
      hoverBtns.hidev.style.display = "none";
    }
    hoverCard = null;
  }
  function positionHoverBtn(card) {
    const r = card.getBoundingClientRect();
    if (r.width < 80 || r.height < 60) return hideHoverBtn();
    const { blk, hidev } = ensureHoverBtns();
    const left = Math.max(8, r.left + 8);
    const top = Math.max(8, r.top + 8);
    blk.style.left = left + "px";
    blk.style.top = top + "px";
    blk.style.display = "block";
    hidev.style.left = left + "px";
    hidev.style.top = top + 30 + "px";
    hidev.style.display = "block";
    hoverCard = card;
  }
  var pendingHover = null;
  var hoverRaf = 0;
  function resolveHover() {
    hoverRaf = 0;
    const e = pendingHover;
    pendingHover = null;
    if (!e) return;
    const card = findCard(e);
    if (!card) hideHoverBtn();
    else if (card !== hoverCard) positionHoverBtn(card);
  }
  function onCardHover(e) {
    if (!CONFIG.enabled || !CONFIG.cardHoverBtn) return;
    const t = elementOf(e.target);
    if (t && t === overlayHost) return;
    pendingHover = e;
    if (hoverRaf) return;
    hoverRaf = typeof requestAnimationFrame === "function" ? requestAnimationFrame(resolveHover) : setTimeout(resolveHover, 16);
  }

  // src/ui/panel/ctx.ts
  function setBatchBusy(host, busy) {
    for (const group of host.querySelectorAll("fieldset[data-batch-actions]")) {
      group.disabled = busy;
    }
  }
  function setting(id, label, hint = "") {
    return `<label class="switch"><span>${label}${hint ? "<small>" + hint + "</small>" : ""}</span><input type="checkbox" role="switch" aria-label="${label}" id="bfb-${id}"></label>`;
  }
  function q(root, sel) {
    const el = root.querySelector(sel);
    if (!el) throw new Error("[bfb] 面板模板缺少元素: " + sel);
    return el;
  }
  var statsRefresh = null;
  function setStatsRefresh(fn) {
    statsRefresh = fn;
  }
  function runStatsRefresh() {
    if (statsRefresh) statsRefresh();
  }
  function hasStatsRefresh() {
    return !!statsRefresh;
  }

  // src/ui/panel.styles.ts
  GM_addStyle(`
    .bfb-gutter-fix > *{margin-right:0 !important}
    ${homeReviewLayout}
    ${reviewStyle}
    #bfb-badge{position:fixed;right:18px;bottom:18px;z-index:99999;background:#fb7299;color:#fff;border-radius:24px;padding:8px 14px;font-size:13px;cursor:grab;box-shadow:0 4px 14px rgba(0,0,0,.2);font-family:system-ui,Arial;user-select:none;touch-action:none}
    #bfb-badge.dragging{cursor:grabbing;transition:none}
    #bfb-badge.locked{left:auto!important;top:auto!important;right:18px!important;bottom:18px!important;width:max-content;max-width:calc(100vw - 36px);box-sizing:border-box;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer;touch-action:manipulation}
    /* BPX 常驻一个空举报容器；只有弹窗内容挂载且未被隐藏时才隐藏按钮。 */
    body:has(.bpx-player-dm-report-wrap:not([hidden],[aria-hidden="true"],[style*="display:none"],[style*="display: none"]) > :not([hidden],[aria-hidden="true"],[style*="display:none"],[style*="display: none"])) #bfb-badge{visibility:hidden!important;pointer-events:none}
    #bfb-badge.off{background:#999}
    #bfb-badge.warn{background:#e67e22}

    /* 只在脚本表面定义颜色，不影响站点原有主题。 */
    :is(#bfb-panel,#bfb-overlay-host,#bfb-toasts,.bfb-modal-back){
      --bg:#eef1f6;--paper:#fff;--input:#f9fbfe;--soft:#eef1f6;--hover:#e3e8f1;--line:#dce1e9;--edge:#c2cad8;
      --blue:#195cb2;--teal:#067268;--violet:#7340b6;--amber:#995308;
      --ink:#222634;--sub:#626979;--muted:#737988;--brand:#cf3566;--accent:#dc3a70;--on:#fff;--tint:#ffedf3;
      --danger:#bf3642;--danger-bg:#fff0f0;--success:#157650;--success-bg:#e6f7ef;--neutral:#768095;
      --glow:rgba(238,69,127,.16);--track:#b7bdca;
      color-scheme:light;color:var(--ink);font:14px/1.55 system-ui,"Microsoft YaHei UI","PingFang SC",sans-serif;
      font-variant-numeric:tabular-nums;text-align:left;letter-spacing:normal
    }
    @media(prefers-color-scheme:dark){
      :is(#bfb-panel,#bfb-overlay-host,#bfb-toasts,.bfb-modal-back){
        --bg:#101219;--paper:#1e222d;--input:#141822;--soft:#313746;--hover:#40485a;--line:#343b4b;--edge:#505a70;
        --blue:#8bc2ff;--teal:#66decb;--violet:#caabff;--amber:#ffc477;
        --ink:#eff1f7;--sub:#b5baca;--muted:#a2a9b9;--brand:#ff93b7;--accent:#ff88ad;--on:#351221;--tint:#422938;
        --danger:#ff989f;--danger-bg:#44272f;--success:#7cdfb4;--success-bg:#203c35;--neutral:#949db0;
        --track:#505664;color-scheme:dark
      }
    }
    :is(#bfb-panel,#bfb-toasts,.bfb-modal-back) *{box-sizing:border-box;font-family:inherit;letter-spacing:normal}
    :is(#bfb-panel,#bfb-toasts) :is(button,input,textarea,select),.bfb-modal-back :is(button,input){margin:0;font-size:inherit;color:inherit;line-height:1.45}
    :is(#bfb-panel,#bfb-toasts) button,.bfb-modal-back button{
      appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;min-width:0;
      border:1px solid transparent;background:none;color:var(--ink);border-radius:8px;
      font-size:13px;font-weight:500;cursor:pointer;padding:7px 12px;transition:background .14s,color .14s,border-color .14s
    }
    :is(#bfb-panel,#bfb-toasts,.bfb-modal-back) button:disabled{opacity:.52;cursor:default}
    :is(#bfb-panel,#bfb-toasts,.bfb-modal-back) :is(button,a,summary,input):focus-visible{outline:2px solid var(--brand);outline-offset:2px}
    :is(#bfb-panel,#bfb-toasts,.bfb-modal-back) .bfb-icon{flex:none;display:block;vertical-align:middle;pointer-events:none;stroke:currentColor;fill:none}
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
    #bfb-panel #bfb-check-update{white-space:nowrap;flex:none;font-size:12px;padding:6px 8px;color:var(--sub);border-color:var(--line)}
    #bfb-panel .icon-btn{padding:5px;color:var(--sub);flex:none}
    #bfb-panel .search-toggle{margin-left:auto}
    #bfb-panel button:is(.icon-btn,#bfb-check-update):hover{color:var(--ink);background:var(--soft)}
    #bfb-panel #bfb-check-update[data-state=available]{background:var(--accent);color:var(--on);font-weight:650}
    #bfb-panel #bfb-check-update[data-state=success]{color:var(--success)}
    #bfb-panel #bfb-check-update[data-state=error]{color:var(--danger)}
    #bfb-panel a{color:var(--brand);text-decoration:none;font-size:inherit}
    #bfb-panel a:hover{text-decoration:underline}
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
      #bfb-panel #bfb-check-update{padding-inline:5px}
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

  // src/ui/field/models.ts
  var nameBudget = 0;
  function resetNameBudget() {
    nameBudget = NAME_RESOLVE_MAX;
  }
  var nameFlushTimer = null;
  var NAME_FLUSH_MS = 400;
  function scheduleNameFlush(rerender) {
    if (nameFlushTimer) clearTimeout(nameFlushTimer);
    nameFlushTimer = setTimeout(() => {
      nameFlushTimer = null;
      saveConfig();
      rerender();
    }, NAME_FLUSH_MS);
  }
  function chipModel(arr, groupMode = false, path) {
    return {
      count: () => arr.length,
      entries: () => arr.map((v) => ({ key: v, value: v, arr, path })),
      clear: () => {
        clearLists(arr);
      },
      add: (raw) => {
        if (groupMode) {
          const parts2 = raw.split(/[+,，、\s]+/).map((s) => s.trim()).filter(Boolean);
          if (parts2.length < 2) {
            toast("组合标签至少要 2 个，如：原神 鸣潮");
            return false;
          }
          if (addToList(arr, parts2.join("+"))) {
            toast(`已添加组合：${parts2.join(" & ")}`);
            return true;
          }
          toast("该组合已存在");
          return false;
        }
        const parts = splitRuleInput(raw);
        if (!parts.length) return false;
        const added = addEntries(parts.map((v) => ({ arr, value: v })));
        if (added) toast(`已添加 ${added} 条${parts.length > added ? `（${parts.length - added} 条已存在）` : ""}`);
        else toast("均已存在，未重复添加");
        return true;
      },
      decorate: (entry, chip, txt) => {
        if (groupMode) chip.classList.add("group");
        txt.textContent = groupMode ? String(entry.value).split("+").join(" & ") : entry.value;
      },
      // 可搜文本 = 存的值 + 显示的值（组合标签存 `a+b`、显示 `a & b`，两种写法都得搜得到）。
      texts: (entry) => groupMode ? [String(entry.value), String(entry.value).split("+").join(" & ")] : [String(entry.value)]
    };
  }
  function upModel(names, uids, namePath, uidPath) {
    return {
      count: () => names.length + uids.length,
      entries: () => names.map((v) => ({ key: "n:" + v, value: v, arr: names, uid: false, path: namePath })).concat(uids.map((v) => ({ key: "u:" + v, value: v, arr: uids, uid: true, path: uidPath }))),
      clear: () => {
        clearLists(names, uids);
      },
      add: (raw) => {
        const parts = splitRuleInput(raw);
        if (!parts.length) return false;
        const added = addEntries(parts.map((v) => ({ arr: /^\d+$/.test(v) ? uids : names, value: v })));
        toast(added ? `已添加 ${added} 条` : "均已存在，未重复添加");
        return true;
      },
      // UID 条目按数字和解析出的 UP 名都能搜到——用户记得住的是名字，不是一串数字。
      texts: (entry) => entry.uid ? [String(entry.value), CONFIG.uidNames[String(entry.value)] || ""] : [String(entry.value)],
      decorate: (entry, chip, txt, rerender) => {
        if (!entry.uid) {
          txt.textContent = entry.value;
          return;
        }
        const nm = CONFIG.uidNames[String(entry.value)];
        txt.textContent = nm || entry.value;
        chip.classList.add("uidchip");
        chip.title = "UID " + entry.value;
        if (!nm && nameBudget > 0) {
          nameBudget--;
          fetchCard(entry.value, (d) => {
            const name = d && d.card && d.card.name;
            if (name) {
              setUidName(entry.value, name);
              scheduleNameFlush(rerender);
            }
          });
        }
      }
    };
  }

  // src/ui/listfilter.ts
  function makeMatcher(query) {
    const q2 = (query || "").trim();
    if (!q2) return null;
    if (q2.length > 2 && q2.startsWith("/") && q2.endsWith("/")) {
      try {
        const re = new RegExp(q2.slice(1, -1), "i");
        return (t) => re.test(t);
      } catch (e) {
      }
    }
    const lc2 = q2.toLowerCase();
    return (t) => t.toLowerCase().indexOf(lc2) >= 0;
  }
  function filterBy(items, query, textsOf) {
    const m = makeMatcher(query);
    if (!m) return items;
    return items.filter((it) => textsOf(it).some((t) => !!t && m(t)));
  }

  // src/ui/pagination.ts
  function pageBounds(total, size, requested) {
    const pages = Math.max(1, Math.ceil(total / size));
    const page = Math.max(1, Math.min(pages, Math.trunc(requested) || 1));
    const start = (page - 1) * size;
    return { pages, page, start, end: Math.min(start + size, total) };
  }
  function pager(host, size, redraw) {
    let current2 = 1;
    host.classList.add("bfb-pager");
    host.innerHTML = `<span></span><button>上一页</button><label><input aria-label="跳转页码" type="number" min="1"> / <b></b></label><button>下一页</button>`;
    const [prev, next] = host.querySelectorAll("button");
    const input = host.querySelector("input");
    const count = host.querySelector("b");
    const range = host.querySelector("span");
    const go = (value) => {
      const n = Math.min(+input.max, Math.max(1, Math.trunc(value) || 1));
      input.value = String(n);
      if (current2 === n) return;
      current2 = n;
      redraw();
    };
    prev.onclick = () => go(current2 - 1);
    next.onclick = () => go(current2 + 1);
    input.onchange = () => go(input.valueAsNumber);
    input.onkeydown = (e) => {
      if (e.key === "Enter") go(input.valueAsNumber);
    };
    return {
      reset: () => {
        current2 = 1;
      },
      showIndex: (index2) => {
        current2 = Math.floor(index2 / size) + 1;
      },
      slice(list) {
        const { page, pages, start, end } = pageBounds(list.length, size, current2);
        current2 = page;
        host.hidden = pages <= 1;
        range.textContent = `${start + 1}–${end} / ${list.length} 条`;
        prev.disabled = page === 1;
        next.disabled = page === pages;
        input.max = count.textContent = String(pages);
        input.value = String(page);
        return list.slice(start, end);
      }
    };
  }

  // src/ui/field/list.ts
  var SYNTAX_CHEATSHEET = "<b>规则语法速查</b><br>· <code>原神</code> —— 普通词，<b>包含</b>即命中，忽略大小写与全角半角<br>· <code>/震惊.*竟然/</code> —— 以 <code>/</code> 包裹为<b>正则</b>，可加 <code>/…/i</code> 等标志<br>· <code>title:原神</code> / <code>up:营销号</code> / <code>part:资讯</code> —— 只匹配 标题 / UP 名 / 分区（不写前缀 = 三者都匹配）<br>· <code>原神 鸣潮</code> —— 仅「组合标签」字段：<b>同时</b>含这一组全部标签才屏蔽<br>· 一次可粘贴多条，用<b>换行</b>或<b>逗号</b>分隔；以 <code>/</code> 开头的行整行保留，不会被逗号拆断<br>· 可在「规则与订阅」中使用正则测试器。";
  var collapseState = {};
  function fieldKind(id) {
    if (["allow-uids", "allow-upNames", "block-up", "cmt-users"].includes(id)) return "user";
    if (id === "block-bvids") return "video";
    if (id.endsWith("keywords") || id === "cmt-userkw") return "text";
    return "list";
  }
  function renderListField(host, o) {
    const model = o.model;
    const el = (t, c) => {
      const e = document.createElement(t);
      if (c) e.className = c;
      return e;
    };
    const sec = el("div", "sec field" + (o.isAllow ? " allow" : ""));
    sec.id = "bfb-" + o.id;
    const kind = fieldKind(o.id);
    sec.dataset.kind = kind;
    const lab = el("button", "field-head");
    const collapsed = !!collapseState[o.id];
    lab.setAttribute("aria-expanded", String(!collapsed));
    const caret = el("span", "caret");
    caret.innerHTML = icon("chevron", 16);
    const lt = el("span", "lt");
    lt.textContent = o.label;
    const cnt = el("span", "cnt");
    cnt.textContent = String(model.count() || "");
    const glyph = el("span", "field-icon");
    glyph.innerHTML = icon(kind, 16);
    lab.append(glyph, lt, cnt, caret);
    sec.appendChild(lab);
    const body = el("div", "field-body");
    body.style.display = collapsed ? "none" : "block";
    sec.appendChild(body);
    lab.onclick = () => {
      const now = body.style.display === "none";
      body.style.display = now ? "block" : "none";
      collapseState[o.id] = !now;
      lab.setAttribute("aria-expanded", String(now));
    };
    const addrow = el("div", "addrow");
    const input = document.createElement("input");
    input.type = "text";
    input.setAttribute("aria-label", "添加" + o.label);
    input.placeholder = o.placeholder || "输入后点添加";
    if (o.inputTitle) input.title = o.inputTitle;
    const btn = document.createElement("button");
    btn.textContent = "添加";
    const help = document.createElement("button");
    help.type = "button";
    help.className = "chip-search-x";
    help.textContent = "语法";
    help.title = "规则语法速查";
    addrow.appendChild(input);
    addrow.appendChild(btn);
    if (!["allow-uids", "allow-upNames", "block-up", "block-bvids", "cmt-users"].includes(o.id)) addrow.appendChild(help);
    body.appendChild(addrow);
    const cheat = el("div", "hint");
    cheat.style.display = "none";
    cheat.innerHTML = SYNTAX_CHEATSHEET;
    help.onclick = () => cheat.style.display = cheat.style.display === "none" ? "block" : "none";
    body.appendChild(cheat);
    if (o.hint) {
      const h = el("div", "hint");
      h.style.marginTop = "6px";
      h.textContent = o.hint;
      body.appendChild(h);
    }
    const search = el("div", "chip-search");
    const sInput = document.createElement("input");
    sInput.setAttribute("aria-label", "搜索" + o.label);
    sInput.type = "text";
    sInput.placeholder = "搜索本列表（支持 /正则/）";
    const sClear = el("button", "chip-search-x");
    sClear.innerHTML = icon("close", 15);
    sClear.setAttribute("aria-label", "清除搜索");
    sClear.title = "清除搜索";
    search.appendChild(sInput);
    search.appendChild(sClear);
    body.appendChild(search);
    const bar = el("div", "chip-bar");
    const actions = el("div", "list-tools");
    actions.append(search, bar);
    const pageEl = el("div");
    const pages = pager(pageEl, CHIP_RENDER_MAX, () => renderChips());
    body.append(actions, pageEl);
    const chips = el("div", "chips");
    body.appendChild(chips);
    let manage = false;
    let query = "";
    const selected = /* @__PURE__ */ new Set();
    let visCache = null;
    const visible2 = () => {
      if (!visCache) visCache = filterBy(model.entries(), query, (e) => model.texts ? model.texts(e) : [String(e.value)]);
      return visCache;
    };
    const invalidateVis = () => visCache = null;
    const filtering = () => !!query.trim();
    const renderBar = () => {
      bar.innerHTML = "";
      if (!model.count()) {
        manage = false;
        return;
      }
      const mk = (text2, fn, primary) => {
        const b = el("button", "chip-act" + (primary ? " primary" : ""));
        b.textContent = text2;
        b.onclick = fn;
        bar.appendChild(b);
      };
      if (!manage) {
        mk("批量管理", () => {
          manage = true;
          selected.clear();
          renderChips();
        });
        return;
      }
      mk(filtering() ? "全选匹配" : "全选所有页", () => {
        visible2().forEach((e) => selected.add(e.key));
        syncSelection();
      });
      mk("反选", () => {
        visible2().forEach((e) => selected.has(e.key) ? selected.delete(e.key) : selected.add(e.key));
        syncSelection();
      });
      mk(`删除所选(${selected.size})`, async () => {
        if (!selected.size) {
          toast("未勾选任何项");
          return;
        }
        const entries3 = visible2().filter((e) => selected.has(e.key));
        if (!await confirmModal(`将删除选中的 ${entries3.length} 条${o.label}，包括其他页的选择。此操作不可撤销。`, { title: "删除所选规则", okText: "删除", danger: true })) return;
        const n = removeEntries(entries3);
        selected.clear();
        renderChips();
        toast(`已删除 ${n} 条`);
      }, true);
      const vis = visible2();
      mk(filtering() ? `删除匹配(${vis.length})` : "清空", () => {
        if (!model.count()) return;
        if (filtering()) {
          if (!vis.length) return;
          confirmModal(`确定删除匹配「${query.trim()}」的 ${vis.length} 条？此操作不可撤销（其余 ${model.count() - vis.length} 条保留）。`, { title: "删除匹配项", okText: "删除", danger: true }).then((ok) => {
            if (!ok) return;
            removeEntries(vis);
            selected.clear();
            renderChips();
            toast(`已删除 ${vis.length} 条`);
          });
          return;
        }
        confirmModal(`确定清空该列表全部 ${model.count()} 条？此操作不可撤销。`, { title: "清空列表", okText: "清空", danger: true }).then((ok) => {
          if (!ok) return;
          model.clear();
          selected.clear();
          renderChips();
        });
      });
      mk("完成", () => {
        manage = false;
        selected.clear();
        renderChips();
      });
    };
    const syncSelection = () => {
      const nodes = chips.querySelectorAll(".chip");
      let i = 0;
      for (const e of pages.slice(visible2())) {
        const node = nodes[i++];
        if (node) {
          node.classList.toggle("sel", selected.has(e.key));
          node.setAttribute("aria-pressed", String(selected.has(e.key)));
        }
      }
      renderBar();
    };
    const renderChips = () => {
      invalidateVis();
      chips.innerHTML = "";
      const total = model.count();
      const list = visible2();
      const shown = pages.slice(list);
      cnt.textContent = filtering() && total ? `${list.length}/${total}` : String(total || "");
      search.style.display = total > LIST_SEARCH_MIN || filtering() ? "flex" : "none";
      sClear.hidden = !query;
      if (!total) {
        renderBar();
        return;
      }
      if (!list.length) {
        const e = el("div", "empty");
        e.textContent = `（${total} 条里没有匹配「${query.trim()}」的项）`;
        chips.appendChild(e);
        renderBar();
        return;
      }
      resetNameBudget();
      shown.forEach((entry) => {
        const chip = el(manage ? "button" : "span", "chip" + (manage && selected.has(entry.key) ? " sel" : ""));
        const txt = document.createElement("span");
        txt.className = "rule-value";
        model.decorate(entry, chip, txt, renderChips);
        const off = !!entry.path && isRuleDisabled(entry.path, entry.value);
        const regex = kind !== "user" && kind !== "video" && /^(?:(?:title|up|part)\s*:\s*)?\/.*\/[a-z]*$/i.test(entry.value.trim());
        const uid = entry.uid || o.id === "allow-uids";
        if (regex) chip.classList.add("regex");
        if (off) chip.classList.add("off");
        const label = off ? "已停用" : regex ? "正则" : uid ? "UID" : kind === "user" ? "名称" : "";
        if (label) {
          const badge = el("span", "rule-badge");
          badge.textContent = label;
          chip.appendChild(badge);
        }
        if (regex || off || kind === "video" || entry.value.length > 16) chip.classList.add("wide");
        chip.appendChild(txt);
        if (manage) {
          chip.setAttribute("aria-pressed", String(selected.has(entry.key)));
          chip.style.cursor = "pointer";
          chip.title = "点击勾选 / 取消";
          chip.onclick = () => {
            if (selected.has(entry.key)) selected.delete(entry.key);
            else selected.add(entry.key);
            chip.classList.toggle("sel", selected.has(entry.key));
            chip.setAttribute("aria-pressed", String(selected.has(entry.key)));
            renderBar();
          };
        } else {
          if (entry.path) {
            const t = document.createElement("button");
            t.className = "chip-toggle";
            t.innerHTML = icon(off ? "play" : "pause", 15);
            t.title = off ? "重新启用这条规则" : "暂时停用这条规则（保留在名单里，不参与匹配）";
            t.setAttribute("aria-label", (off ? "启用 " : "停用 ") + entry.value);
            t.onclick = (ev) => {
              ev.stopPropagation();
              toggleRuleDisabled(entry.path, entry.value);
              renderChips();
            };
            chip.appendChild(t);
          }
          const x = document.createElement("button");
          x.className = "chip-delete";
          x.innerHTML = icon("close", 15);
          x.setAttribute("aria-label", "删除 " + entry.value);
          x.title = "删除";
          x.onclick = () => {
            const { arr, value } = entry;
            const at = arr.indexOf(value);
            removeFromList(arr, value);
            renderChips();
            toast(`已删除：${value}`, "info", {
              label: "撤销",
              onClick: () => {
                restoreToList(arr, value, at);
                renderChips();
              }
            });
          };
          chip.appendChild(x);
        }
        chips.appendChild(chip);
      });
      renderBar();
    };
    const setQuery = (v) => {
      if (query === v) return;
      query = v;
      pages.reset();
      selected.clear();
      renderChips();
    };
    sInput.addEventListener("input", () => setQuery(sInput.value));
    sClear.onclick = () => {
      sInput.value = "";
      setQuery("");
      sInput.focus();
    };
    const doAdd = () => {
      const before = model.count();
      if (model.add(input.value)) {
        const raw = input.value.trim();
        input.value = "";
        sInput.value = "";
        query = "";
        selected.clear();
        if (model.count() > before) {
          const added = model.entries().findIndex((e) => e.value === raw);
          pages.showIndex(added < 0 ? model.count() - 1 : added);
        }
        renderChips();
        input.focus();
      }
    };
    btn.onclick = doAdd;
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.isComposing) doAdd();
    });
    renderChips();
    host.appendChild(sec);
  }

  // src/ui/field/controls.ts
  function bindControl(root, id, obj, key, opts = {}) {
    const el = root.querySelector("#" + id);
    if (!el) return;
    const isCheck = el instanceof HTMLInputElement && el.type === "checkbox";
    if (isCheck) el.checked = !!obj[key];
    else el.value = obj[key] != null ? String(obj[key]) : opts.number ? "0" : "";
    el.onchange = () => {
      let v;
      if (isCheck) v = el.checked;
      else if (opts.number && el instanceof HTMLInputElement) {
        const n = Number(el.value);
        const bounded = Math.max(Number(el.min || 0), Math.min(Number(el.max || Infinity), Number.isFinite(n) ? n : 0));
        v = opts.int ? Math.trunc(bounded) : bounded;
        el.value = String(v);
      } else v = el.value;
      obj[key] = v;
      saveConfig();
      if (opts.after) opts.after();
    };
  }
  function listOf(obj, key) {
    const v = key ? obj[key] : void 0;
    if (!Array.isArray(v)) throw new Error("[bfb] 字段描述表的 key 不是名单数组: " + key);
    return v;
  }
  function renderFields(host, defs) {
    defs.forEach((f) => {
      if (f.kind === "up") {
        renderListField(host, {
          id: "block-up",
          label: f.label,
          hint: f.hint,
          placeholder: "输入 UP 名 或 UID（纯数字自动识别）",
          inputTitle: "可一次粘贴多条，用逗号或换行分隔；纯数字按 UID，其余按 UP 名",
          model: upModel(CONFIG.block.upNames, CONFIG.block.uids, "block.upNames", "block.uids")
        });
        return;
      }
      const arr = listOf(f.scope === "allow" ? CONFIG.allow : CONFIG.block, f.key);
      renderListField(host, {
        id: (f.scope || "block") + "-" + f.key,
        label: f.label,
        hint: f.hint,
        placeholder: f.placeholder,
        isAllow: f.scope === "allow",
        inputTitle: f.groupMode ? "输入一组标签，用空格或逗号分隔，表示同时含这些标签才拦" : "可一次粘贴多条，用逗号或换行分隔",
        model: chipModel(arr, f.groupMode, `${f.scope === "allow" ? "allow" : "block"}.${f.key}`)
      });
    });
  }

  // src/ui/panel/sections/base.ts
  var baseSection = {
    tab: "base",
    render(host) {
      host.innerHTML = `
      <section class="sec">
        <h3>拦截方式<small>修改自动保存</small></h3>
        ${setting("enabled", "启用拦截", "暂停后保留所有规则。")}
        ${setting("review", "审查模式", "在首页原位显示本脚本拦截的视频和命中原因。其他页面请刷新。")}
      </section>
      <section class="sec">
        <h3>内容过滤</h3>
        ${setting("ad", "屏蔽广告与推广卡片")}
        ${setting("live", "屏蔽直播推荐")}
        ${setting("hotsearch", "隐藏搜索框热搜词")}
      </section>
      <section class="sec">
        <h3>快捷操作</h3>
        ${setting("rclick", "启用右键菜单", "在卡片上快速屏蔽、拉黑或放行。")}
        ${setting("invert-shift-rclick", "反转 Shift + 右键", "开启后，按住 Shift 右键才显示脚本菜单。")}
        ${setting("hoverbtn", "悬停时显示快捷按钮", "显示「拉黑」和「不看这个」。")}
        ${setting("lock-badge", "锁定悬浮按钮", "固定在窗口右下角，文字保持单行。")}
        ${setting("collab", "拉黑联合投稿的所有合作者", "拉黑 UP 主时同时写入账号黑名单。")}
      </section>
      <section class="sec">
        <h3>文字匹配</h3>
        ${setting("fuzzy", "模糊匹配", "忽略夹在文字中的空格和符号，例如“原 神”和“原.神”。")}
        ${setting("trad", "简繁归一", "把繁体内容转成简体再匹配。")}
      </section>
      <section class="sec">
        <h3>通知与调试</h3>
        ${setting("notifications", "显示页面通知", "关闭后仍会确认拉黑、清空和恢复等操作。")}
        ${setting("risk-notifications", "风控提醒", "关闭提醒不影响自动暂停和退避。")}
        ${setting("debug", "调试模式", "在控制台输出判定原因，在运行诊断中记录耗时。")}
      </section>`;
      const dependents = () => {
        q(host, "#bfb-invert-shift-rclick").disabled = !CONFIG.rightClickBlock;
        q(host, "#bfb-risk-notifications").disabled = !CONFIG.showNotifications;
        q(host, "#bfb-review").disabled = !CONFIG.enabled;
      };
      const rescan = { after: rescanAfterRuleChange };
      bindControl(host, "bfb-enabled", CONFIG, "enabled", { after: () => {
        dependents();
        updateBadge();
        rescanAfterRuleChange();
      } });
      bindControl(host, "bfb-review", CONFIG, "reviewMode", rescan);
      bindControl(host, "bfb-rclick", CONFIG, "rightClickBlock", { after: dependents });
      bindControl(host, "bfb-invert-shift-rclick", CONFIG, "invertShiftRightClick");
      bindControl(host, "bfb-hoverbtn", CONFIG, "cardHoverBtn", { after: hideHoverBtn });
      bindControl(host, "bfb-lock-badge", CONFIG, "lockBadgePosition", { after: updateBadge });
      bindControl(host, "bfb-collab", CONFIG, "blacklistCollab");
      bindControl(host, "bfb-fuzzy", CONFIG, "fuzzyMatch", rescan);
      bindControl(host, "bfb-trad", CONFIG, "tradNorm", rescan);
      bindControl(host, "bfb-debug", CONFIG, "debug", { after: () => {
        setTimingEnabled(CONFIG.debug);
        rescanAfterRuleChange();
      } });
      bindControl(host, "bfb-notifications", CONFIG, "showNotifications", { after: dependents });
      bindControl(host, "bfb-risk-notifications", CONFIG, "showRiskNotifications");
      bindControl(host, "bfb-ad", CONFIG, "hideAd", rescan);
      bindControl(host, "bfb-live", CONFIG, "hideLiveCard", rescan);
      bindControl(host, "bfb-hotsearch", CONFIG, "hideHotSearch", { after: applyHotSearchStyle });
      dependents();
    }
  };

  // src/ui/panel/sections/lists.ts
  var BLACK_FIELDS = [
    { key: "keywords", label: "关键词", placeholder: "例如 开箱 或 /一口气.*看完/", hint: "匹配标题、UP 主名和分区。点“语法”查看限定方式。" },
    { kind: "up", label: "UP 主", hint: "可粘贴多条，用逗号或换行分隔。" },
    { key: "bvids", label: "BV 号", placeholder: "如：BV1xx411c7XX", hint: "按视频 BV 号精确屏蔽单个视频。" },
    { key: "partitions", label: "视频分区", placeholder: "如：资讯 或 /综艺|娱乐/", hint: "按视频所属的分区名匹配。" }
  ];
  var API_CHIP_FIELDS = [
    { key: "tags", label: "视频标签", placeholder: "如：原神 或 /鬼畜|二创/", hint: "匹配视频的完整标签（tag），需开启上方「精确过滤」。普通词为包含匹配，以 /.../ 包裹为正则。" },
    { key: "dualTags", label: "组合标签", placeholder: "如：原神 鸣潮（空格分隔）", groupMode: true, hint: "同时含这一组里所有标签才屏蔽，专治对立引战内容；需开启「精确过滤」。" },
    { key: "upBio", label: "UP 简介关键词", placeholder: "如：商务合作", hint: "匹配 UP 主个人简介，需开启「精确过滤」。" }
  ];
  var ALLOW_FIELDS = [
    { scope: "allow", key: "keywords", label: "关键词", placeholder: "喜欢的题材", hint: "命中即永不隐藏（优先级最高）。作用于视频标题与 UP 主名；普通词为包含匹配，/.../ 为正则。" },
    { scope: "allow", key: "upNames", label: "UP 主名", placeholder: "喜欢的 UP 主名", hint: "该 UP 的视频永不隐藏（按名称精确匹配）。" },
    { scope: "allow", key: "uids", label: "UID", placeholder: "喜欢的 UP 的 UID（纯数字）", hint: "该 UP 的视频永不隐藏（按 UID 精确匹配，最可靠）。" }
  ];
  var blackListsSection = {
    tab: "black",
    render: (host) => renderFields(host, BLACK_FIELDS)
  };
  var apiListsSection = {
    tab: "api",
    render: (host) => renderFields(host, API_CHIP_FIELDS)
  };
  var allowListsSection = {
    tab: "allow",
    render: (host) => renderFields(host, ALLOW_FIELDS)
  };

  // src/ui/panel/sections/advanced.ts
  var advancedSection = {
    tab: "api",
    render(host) {
      const num = document.createElement("div");
      num.className = "sec";
      const row = (name, unit, min, max, step = 1) => `<tr><td>${name}${unit ? '<span class="u">（' + unit + "）</span>" : ""}</td>
       <td><input type="number" id="bfb-${min}" aria-label="${name}下限" min="0" step="${step}"></td>
       <td><input type="number" id="bfb-${max}" aria-label="${name}上限" min="0" step="${step}"></td></tr>`;
      num.innerHTML = `<h3>数值范围</h3>
      <p class="hint">任一指标超出范围即屏蔽。填 0 或留空可取消该限制。</p>
      <table class="numgrid">
        <tr><th>指标</th><th>低于则屏蔽</th><th>高于则屏蔽</th></tr>
        ${row("播放量", "万", "minviews", "maxviews", 0.1)}
        ${row("点赞数", "", "minlikes", "maxlikes")}
        ${row("时长", "秒", "dmin", "dmax")}
      </table>
      <div class="hint" id="bfb-range-notice" role="status"></div>`;
      host.appendChild(num);
      const validate = () => {
        const b = CONFIG.block;
        const invalid = [
          b.maxViews && b.minViews > b.maxViews && "播放量",
          b.maxLikes && b.minLikes > b.maxLikes && "点赞数",
          b.maxDuration && b.minDuration > b.maxDuration && "时长"
        ].filter(Boolean);
        q(num, "#bfb-range-notice").textContent = invalid.length ? invalid.join("、") + "的下限高于上限，所有带该数据的视频都会被屏蔽。" : "";
      };
      validate();
      const numOpts = { number: true, after: () => {
        validate();
        rescanAfterRuleChange();
      } };
      bindControl(num, "bfb-minviews", CONFIG.block, "minViews", numOpts);
      bindControl(num, "bfb-maxviews", CONFIG.block, "maxViews", numOpts);
      bindControl(num, "bfb-minlikes", CONFIG.block, "minLikes", { ...numOpts, int: true });
      bindControl(num, "bfb-maxlikes", CONFIG.block, "maxLikes", { ...numOpts, int: true });
      bindControl(num, "bfb-dmin", CONFIG.block, "minDuration", { ...numOpts, int: true });
      bindControl(num, "bfb-dmax", CONFIG.block, "maxDuration", { ...numOpts, int: true });
      const spam = document.createElement("div");
      spam.className = "sec";
      spam.innerHTML = `<h3>营销号识别</h3>
      <div class="pair">
        <label>点赞率低于（%）<input type="number" id="bfb-spamratio" min="0" max="100" step="0.1"></label>
        <label>播放量达到（万）<input type="number" id="bfb-spamviews" min="0" step="1"></label>
      </div>
      <div class="hint">同时满足两个条件才屏蔽。点赞率填 0 可关闭。</div>`;
      host.appendChild(spam);
      bindControl(spam, "bfb-spamratio", CONFIG.block, "spamLikeRatio", numOpts);
      bindControl(spam, "bfb-spamviews", CONFIG.block, "spamMinViews", { ...numOpts, int: true });
      const feed = document.createElement("div");
      feed.className = "sec";
      feed.innerHTML = setting("boost", "增大首页推荐每批加载数量", "只对未签名的请求生效，自动跳过带 WBI 签名的请求。");
      host.appendChild(feed);
      bindControl(feed, "bfb-boost", CONFIG, "boostFeedLoad");
      const api = document.createElement("div");
      api.className = "sec api";
      api.innerHTML = `
      ${setting("api", "精确过滤", "使用页面已有的标签、简介和详情。缺少数据时默认放行。")}
      <fieldset id="bfb-api-body">
        ${setting("charging", "屏蔽充电专属视频")}
        ${setting("metadata-network", "允许补充联网取数", "仅在缺少数据时请求 B 站，可能触发风控。默认关闭。")}
      </fieldset>
      <details class="help"><summary>缓存与请求限制</summary><div class="hint">
        简介缓存 1 天，其他数据最长 7 天。缓存不会随备份上传。<br>
        补充请求间隔至少 1 秒，每分钟最多 6 次，每 24 小时最多 60 次。超时或达到上限时放行。<br>
        导入或恢复配置不会开启此权限。手动拉黑时的账号解析单独处理。
      </div></details>`;
      host.appendChild(api);
      const apiBody = q(api, "#bfb-api-body");
      const syncApiBody = () => {
        apiBody.disabled = !CONFIG.apiFilters;
      };
      bindControl(api, "bfb-api", CONFIG, "apiFilters", {
        after: () => {
          syncApiBody();
          rescanAfterRuleChange();
        }
      });
      bindControl(api, "bfb-charging", CONFIG, "hideCharging", { after: rescanAfterRuleChange });
      bindControl(api, "bfb-metadata-network", CONFIG, "allowMetadataRequests", { after: rescanAfterRuleChange });
      syncApiBody();
    }
  };

  // src/ui/panel/sections/comment.ts
  var commentSection = {
    tab: "comment",
    render(host) {
      const cmt = document.createElement("div");
      cmt.innerHTML = `
      <div class="sec">${setting("cmt", "启用评论过滤", "关闭时保留以下设置和名单。")}</div>
      <fieldset id="bfb-cmt-body">
        <section class="sec">
          <h3>隐藏条件</h3>
          <label class="level-row">评论者等级低于<input type="number" id="bfb-cmt-level" min="0" max="6">级（0 表示不限）</label>
          ${setting("cmt-noface", "使用默认头像的非会员")}
          ${setting("cmt-bot", "AI 机器人发布的评论")}
          ${setting("cmt-callbot", "召唤 AI 的评论")}
          ${setting("cmt-reply-blocked", "回复已屏蔽用户的评论", "包括直接回复和楼中楼回复，按评论用户名黑名单判断。")}
          ${setting("cmt-ad", "带货或导流广告")}
          ${setting("cmt-callonly", "只含 @ 提及的评论")}
          ${setting("cmt-emoji", "纯表情评论")}
        </section>
        <section class="sec">
          <h3>显示方式与例外</h3>
          ${setting("cmt-collapse", "折叠命中评论", "开启后可点击展开，关闭后直接隐藏。")}
          ${setting("cmt-up", "保留 UP 主的评论")}
          ${setting("cmt-pin", "保留置顶评论")}
          ${setting("cmt-me", "保留本人发布和 @ 我的评论")}
        </section>
      </fieldset>`;
      host.appendChild(cmt);
      const cmtBody = q(cmt, "#bfb-cmt-body");
      const syncCmtBody = () => {
        cmtBody.disabled = !CONFIG.comment.enabled;
      };
      bindControl(cmt, "bfb-cmt", CONFIG.comment, "enabled", {
        after: () => {
          syncCmtBody();
          rescanAfterRuleChange();
        }
      });
      bindControl(cmt, "bfb-cmt-level", CONFIG.comment, "minLevel", { number: true, int: true, after: rescanAfterRuleChange });
      bindControl(cmt, "bfb-cmt-noface", CONFIG.comment, "hideNoFace", { after: rescanAfterRuleChange });
      bindControl(cmt, "bfb-cmt-bot", CONFIG.comment, "hideBot", { after: rescanAfterRuleChange });
      bindControl(cmt, "bfb-cmt-callbot", CONFIG.comment, "hideCallBot", { after: rescanAfterRuleChange });
      bindControl(cmt, "bfb-cmt-reply-blocked", CONFIG.comment, "hideRepliesToBlockedUsers", { after: rescanAfterRuleChange });
      bindControl(cmt, "bfb-cmt-ad", CONFIG.comment, "hideAd", { after: rescanAfterRuleChange });
      bindControl(cmt, "bfb-cmt-callonly", CONFIG.comment, "hideCallOnly", { after: rescanAfterRuleChange });
      bindControl(cmt, "bfb-cmt-emoji", CONFIG.comment, "hideEmojiOnly", { after: rescanAfterRuleChange });
      bindControl(cmt, "bfb-cmt-collapse", CONFIG.comment, "collapse", { after: rescanAfterRuleChange });
      bindControl(cmt, "bfb-cmt-up", CONFIG.comment, "allowUp", { after: rescanAfterRuleChange });
      bindControl(cmt, "bfb-cmt-pin", CONFIG.comment, "allowPin", { after: rescanAfterRuleChange });
      bindControl(cmt, "bfb-cmt-me", CONFIG.comment, "allowMe", { after: rescanAfterRuleChange });
      syncCmtBody();
      renderListField(host, {
        id: "cmt-keywords",
        label: "评论关键词",
        placeholder: "如：引战词 或 /.../",
        hint: "评论正文命中即隐藏。普通词为包含匹配，/.../ 为正则。与视频关键词相互独立。",
        model: chipModel(CONFIG.comment.keywords, false, "comment.keywords")
      });
      renderListField(host, {
        id: "cmt-users",
        label: "评论用户名",
        placeholder: "精确用户名",
        hint: "按评论者用户名精确隐藏其评论。可在评论区右键用户名快捷加入。",
        model: chipModel(CONFIG.comment.userNames, false, "comment.userNames")
      });
      renderListField(host, {
        id: "cmt-userkw",
        label: "用户名关键词",
        placeholder: "如：营销 或 /.../",
        hint: "按评论者昵称关键词隐藏。普通词为包含匹配，/.../ 为正则。",
        model: chipModel(CONFIG.comment.userNameKeywords, false, "comment.userNameKeywords")
      });
    }
  };

  // src/presets.ts
  var PRESET_LIBRARY = [
    { cat: "引战", name: "引战话术", desc: "挑动对立的话术片段（已收敛正则、防误伤）", rules: { keywords: ["/接触wuwa后|大脑发生的异变/"] } },
    { cat: "引战", name: "引战标签", desc: "抹黑 / 拉踩类标签（需开「精确过滤」才匹配标签）", rules: { tags: ["/米哈一儿|一哭|二抄|三自爆/"] } },
    { cat: "标题党 / 营销", name: "标题党", desc: "震惊体 + 一口气看完", rules: { keywords: ["/(一口气|一次性|一天|分钟|分半|小时)(看完|带你看完|直接看完)/", "/震惊|竟然|万万没想到/"] } },
    { cat: "标题党 / 营销", name: "营销号UP名", desc: "常见营销号账号名", rules: { keywords: ["今日话题", "话题酱", "今日知乎", "大型纪录片"] } },
    { cat: "标题党 / 营销", name: "软传销", desc: "日入月入 / 为自己打工", rules: { keywords: ["/(日入|日赚|月入|月赚)\\d+/", "/(小时|内耗).+为自己打工/"] } },
    { cat: "其它", name: "MBTI", rules: { keywords: ["/MBTI|[IE][SN][TF][JP]|I人|E人/"] } },
    { cat: "其它", name: "梗视频", rules: { keywords: ["科目三", "猫meme", "/是什么梗|梗百科|大型[纪记]录片/"] } }
  ];

  // src/ui/panel/sections/presets.ts
  var API_DIM_KEYS = ["tags", "dualTags", "upBio"];
  var presetsSection = {
    tab: "library",
    render(host, ctx) {
      const preset = document.createElement("div");
      preset.className = "sec";
      preset.innerHTML = '<h3>预置规则库</h3><div class="hint">点击添加整组规则，自动跳过已有项。</div><div id="bfb-presets"></div>';
      host.appendChild(preset);
      const presetBox = q(preset, "#bfb-presets");
      const applyPreset = (p2) => {
        let n = 0;
        for (const dim of Object.keys(p2.rules || {})) {
          const arr = CONFIG.block[dim];
          if (!Array.isArray(arr)) continue;
          n += pushUnique(arr, p2.rules[dim].map((v) => String(v).trim()).filter(Boolean));
        }
        if (n) {
          saveConfig();
          rescanAfterRuleChange();
        }
        toast(n ? `已加入「${p2.name}」${n} 条` : `「${p2.name}」已全部存在`);
        const needsApi = Object.keys(p2.rules || {}).some((d) => API_DIM_KEYS.includes(d));
        if (needsApi && !CONFIG.apiFilters) {
          confirmModal(`「${p2.name}」包含标签或简介规则，需要开启精确过滤。开启后默认只读取本地数据。是否开启？`, {
            title: "开启精确过滤",
            okText: "开启"
          }).then((ok) => {
            if (ok) {
              CONFIG.apiFilters = true;
              saveConfig();
              rescanAfterRuleChange();
            }
            ctx.rerender();
          });
        } else {
          ctx.rerender();
        }
      };
      const byCat = {};
      PRESET_LIBRARY.forEach((pp) => (byCat[pp.cat] = byCat[pp.cat] || []).push(pp));
      Object.keys(byCat).forEach((cat) => {
        const cl = document.createElement("div");
        cl.className = "preset-title";
        cl.textContent = cat;
        presetBox.appendChild(cl);
        const bar = document.createElement("div");
        bar.className = "toolbar";
        byCat[cat].forEach((pp) => {
          const btn = document.createElement("button");
          btn.className = "act ghost";
          btn.textContent = "+ " + pp.name;
          if (pp.desc) btn.title = pp.desc;
          btn.onclick = () => applyPreset(pp);
          bar.appendChild(btn);
        });
        presetBox.appendChild(bar);
      });
    }
  };

  // src/ui/panel/sections/regex-tester.ts
  var regexTesterSection = {
    tab: "library",
    render(host) {
      const retest = document.createElement("div");
      retest.className = "sec";
      retest.innerHTML = `<h3>正则测试器<small>不修改规则</small></h3>
      <div class="addrow"><input type="text" id="bfb-re-pat" placeholder="正则或普通词，如 /一口气.*看完/i"></div>
      <div class="addrow" style="margin-top:6px"><input type="text" id="bfb-re-txt" placeholder="样例文本（粘贴一个标题试试）"></div>
      <div class="hint" id="bfb-re-out" style="margin-top:6px">输入正则与样例文本，实时显示是否命中。/.../ 按正则，否则按普通词（包含即命中）。</div>`;
      host.appendChild(retest);
      const rePat = q(retest, "#bfb-re-pat");
      const reTxt = q(retest, "#bfb-re-txt");
      const reOut = q(retest, "#bfb-re-out");
      const runReTest = () => {
        const pat = (rePat.value || "").trim();
        const txt = reTxt.value || "";
        if (!pat) {
          reOut.textContent = "输入正则与样例文本，实时显示是否命中。";
          reOut.style.color = "";
          return;
        }
        let re;
        const m = pat.match(/^\/(.*)\/([a-z]*)$/);
        const reject = m && regexRejectReason(m[1]);
        if (reject) {
          reOut.textContent = `⚠ 这条正则会被规则引擎忽略（${reject}），加进名单也不会生效`;
          reOut.style.color = "var(--danger)";
          return;
        }
        try {
          re = m ? new RegExp(m[1], m[2].includes("i") ? m[2] : m[2] + "i") : new RegExp(escapeRe(pat), "i");
        } catch (e) {
          reOut.textContent = "⚠ 正则语法错误：" + e.message;
          reOut.style.color = "var(--danger)";
          return;
        }
        if (!txt) {
          reOut.textContent = `已就绪（${m ? "正则" : "普通词"}），输入样例文本看是否命中。`;
          reOut.style.color = "";
          return;
        }
        const hit = re.test(txt);
        reOut.textContent = hit ? "✅ 命中" : "✗ 未命中";
        reOut.style.color = hit ? "var(--success)" : "var(--sub)";
      };
      rePat.oninput = runReTest;
      reTxt.oninput = runReTest;
    }
  };

  // src/ui/panel/sections/io.ts
  var ioSection = {
    tab: "backup",
    render(host, ctx) {
      const io = document.createElement("div");
      io.className = "sec";
      io.innerHTML = `<h3>配置文件</h3>
      <div class="hint">导入时合并规则，使用文件中的过滤开关。导出不含凭据、统计和个人偏好。</div>
      <div class="toolbar"><button class="act" id="bfb-export">${icon("down")}导出配置</button><button class="act ghost" id="bfb-import">${icon("up")}导入配置</button></div>
      <div class="line-action"><div>分享黑名单<small>上传至公开网址后可供他人订阅。</small></div>
      <button class="act ghost" id="bfb-export-sub">${icon("share", 15)}导出订阅名单</button></div>`;
      host.appendChild(io);
      q(io, "#bfb-export").onclick = () => {
        const blob = new Blob([exportConfig()], { type: "application/json" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `${scriptName}-rules-${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2e3);
        toast("已导出规则配置文件");
      };
      q(io, "#bfb-export-sub").onclick = () => {
        promptModal("给这份名单起个标题（订阅者会看到）：", { title: "导出为订阅名单", placeholder: "如：抗黑潮公共名单", okText: "导出" }).then((input) => {
          const title = (input || "").trim();
          if (input === null) return;
          const blob = new Blob([exportSubscription(title)], { type: "application/json" });
          const a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = `${scriptName}-blocklist-${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}.json`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 2e3);
          toast("已导出订阅名单文件，传到公开 URL 后即可被订阅", "success");
        });
      };
      q(io, "#bfb-import").onclick = () => {
        const inp = document.createElement("input");
        inp.type = "file";
        inp.accept = "application/json,.json";
        inp.onchange = () => {
          const f = inp.files && inp.files[0];
          if (!f) return;
          const r = new FileReader();
          r.onload = () => {
            try {
              const parsed = JSON.parse(String(r.result || ""));
              const raw = parsed && parsed.config ? parsed.config : parsed;
              if (!raw || typeof raw !== "object") throw new Error("bad");
              const incoming = sanitizeConfigInput(migrateConfig(raw));
              NON_PORTABLE.forEach((k) => delete incoming[k]);
              delete incoming.schemaVersion;
              const draft = structuredClone(CONFIG);
              mergeImport(draft, incoming);
              const okObj = (o) => o && typeof o === "object" && !Array.isArray(o);
              if (!okObj(draft.block) || !okObj(draft.allow)) throw new Error("bad");
              Object.assign(CONFIG, draft);
              saveConfig();
              rescanAfterRuleChange();
              ctx.rerender();
              toast("已导入并合并规则配置");
            } catch (e) {
              toast("导入失败：文件不是有效的配置 JSON");
            }
          };
          r.readAsText(f);
        };
        inp.click();
      };
    }
  };

  // src/ui/panel/sections/backups.ts
  var REASON_TEXT = {
    upgrade: "脚本升级前",
    shrink: "规则骤减前",
    restore: "恢复操作前"
  };
  var backupsSection = {
    tab: "backup",
    render(host, ctx) {
      const sec = document.createElement("div");
      sec.className = "sec";
      sec.innerHTML = `<h3>自动备份<small>保留最近 5 份</small></h3>
      <div class="hint">升级、恢复或规则大幅减少前，脚本会自动保存当前配置。</div>
      <div id="bfb-bk-list" style="margin-top:6px"></div>`;
      host.appendChild(sec);
      const listEl = q(sec, "#bfb-bk-list");
      const render = () => {
        const list = loadBackups();
        listEl.innerHTML = "";
        if (!list.length) {
          const e = document.createElement("div");
          e.className = "empty";
          e.textContent = "暂无本地备份";
          listEl.appendChild(e);
          return;
        }
        list.forEach((b) => {
          const row = document.createElement("div");
          row.className = "line-action snapshot";
          const tx = document.createElement("span");
          const when = new Date(b.ts).toLocaleString("zh-CN", { hour12: false });
          tx.innerHTML = `<strong>${escapeHtml(when)}</strong><small>${escapeHtml(REASON_TEXT[b.reason] || b.reason)} · v${escapeHtml(b.version)} · ${Number(b.rules)} 条规则</small>`;
          tx.title = `备份于 ${when}，脚本版本 v${b.version}，含 ${b.rules} 条规则`;
          row.appendChild(tx);
          const btn = document.createElement("button");
          btn.className = "act ghost";
          btn.textContent = "恢复";
          btn.setAttribute("aria-label", "恢复 " + when + " 的备份");
          btn.title = "用这份备份覆盖当前配置（覆盖前会先把当前状态也备份一次）";
          btn.onclick = () => {
            confirmModal(
              `用这份备份覆盖当前配置？

备份时间：${when}
含规则：${b.rules} 条

当前配置会先被自动备份一次，所以这一步也是可撤销的。`,
              { title: "恢复配置备份", okText: "恢复", danger: true }
            ).then((ok) => {
              if (!ok) return;
              if (!restoreBackup(b)) return toast("恢复失败：这份备份的内容已损坏或被清理", "error");
              rescanAfterRuleChange();
              updateBadge();
              ctx.rerender();
              toast(`已恢复到 ${when} 的备份（${b.rules} 条规则）`, "success");
            });
          };
          row.appendChild(btn);
          listEl.appendChild(row);
        });
      };
      render();
    }
  };

  // src/json-span.ts
  function jsonPropertySpan(raw, path) {
    const space = (i) => {
      while (/\s/.test(raw[i] || "") && i < raw.length) i++;
      return i;
    };
    const stringEnd = (start) => {
      let i = start + 1;
      while (i < raw.length) {
        if (raw[i] === "\\") i += 2;
        else if (raw[i++] === '"') return i;
      }
      return raw.length;
    };
    const valueEnd = (start) => {
      if (raw[start] === '"') return stringEnd(start);
      let depth = 0;
      let i = start;
      if (raw[i] === "{" || raw[i] === "[") {
        do {
          const ch = raw[i];
          if (ch === '"') {
            i = stringEnd(i);
            continue;
          }
          if (ch === "{" || ch === "[") depth++;
          if (ch === "}" || ch === "]") depth--;
          i++;
        } while (i < raw.length && depth);
      } else while (i < raw.length && !/[\s,}\]]/.test(raw[i])) i++;
      return i;
    };
    const find = (start, level) => {
      if (raw[space(start)] !== "{") return null;
      let i = space(start) + 1;
      let result = null;
      while ((i = space(i)) < raw.length && raw[i] !== "}") {
        if (raw[i] !== '"') return null;
        const keyEnd = stringEnd(i);
        const key = JSON.parse(raw.slice(i, keyEnd));
        i = space(keyEnd);
        if (raw[i] !== ":") return null;
        const begin = space(i + 1);
        const end = valueEnd(begin);
        if (key === path[level]) result = level === path.length - 1 ? { start: begin, end } : find(begin, level + 1);
        i = space(end);
        if (raw[i] === ",") i++;
        else break;
      }
      return result;
    };
    return path.length ? find(0, 0) : null;
  }

  // src/webdav-directory.ts
  var DAV = "DAV:";
  function httpUrl(raw) {
    let url;
    try {
      url = new URL(raw.trim());
    } catch {
      throw new Error("WebDAV 地址格式不正确");
    }
    if (!["https:", "http:"].includes(url.protocol)) throw new Error("WebDAV 地址必须使用 http:// 或 https://");
    if (url.username || url.password) throw new Error("请把用户名和密钥填在独立输入框，不要写进 URL");
    if (url.search) throw new Error("请填写 WebDAV 目录地址，不要包含查询参数");
    url.hash = "";
    return url;
  }
  function normalizeWebDavRepositoryUrl(raw) {
    if (!raw.trim()) throw new Error("请填写 WebDAV 仓库地址");
    const url = httpUrl(raw);
    if (/\.json\/?$/i.test(url.pathname)) throw new Error("请填写仓库目录地址，不是 JSON 文件地址");
    if (!url.pathname.endsWith("/")) url.pathname += "/";
    return url.href;
  }
  function repositoryChildUrl(root, names, collection = false) {
    if (names.some((x) => !x || x === "." || x === ".." || /[/\\]/.test(x))) throw new Error("WebDAV 文件路径不正确");
    if (!names.length) return normalizeWebDavRepositoryUrl(root);
    return new URL(names.map(encodeURIComponent).join("/") + (collection ? "/" : ""), normalizeWebDavRepositoryUrl(root)).href;
  }
  function resolveWebDavFilePath(root, raw, defaultFile = "piliplus_settings_phone.json") {
    const path = raw.trim();
    if (!path || path.length > 4096) throw new Error("请填写 PiliPlus 配置文件或目录路径");
    if (/[\\\u0000-\u001f?#]/.test(path)) throw new Error("PiliPlus 路径不能包含查询参数、反斜杠或控制字符");
    const absolute = /^https?:\/\//i.test(path);
    const inputParts = (absolute ? path.replace(/^https?:\/\/[^/]+/i, "") : path).split("/").filter(Boolean);
    for (const part of inputParts) {
      let value;
      try {
        value = decodeURIComponent(part);
      } catch {
        throw new Error("PiliPlus 路径编码无效");
      }
      if (value === "." || value === ".." || /[/\\\u0000-\u001f]/.test(value)) throw new Error("PiliPlus 路径不能越出仓库或包含编码分隔符");
    }
    let parts;
    if (absolute) {
      const relative = repositoryRelativePath(root, path);
      if (!relative) throw new Error("PiliPlus 文件不在当前 WebDAV 仓库下；不同服务请开启独立登录");
      parts = relative;
    } else {
      if (/^[a-z][a-z\d+.-]*:/i.test(path) || path.startsWith("//")) throw new Error("PiliPlus 路径必须位于当前 WebDAV 仓库下");
      parts = inputParts.map(decodeURIComponent);
    }
    if (path.endsWith("/") || !/\.[^./]+$/.test(parts[parts.length - 1] || "")) parts.push(defaultFile);
    return repositoryChildUrl(root, parts);
  }
  function pathParts(url) {
    try {
      const parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
      return parts.some((x) => x === "." || x === ".." || /[/\\\u0000-\u001f]/.test(x)) ? null : parts;
    } catch {
      return null;
    }
  }
  function repositoryRelativePath(root, target) {
    try {
      const base = new URL(normalizeWebDavRepositoryUrl(root));
      const url = httpUrl(target);
      if (base.origin !== url.origin) return null;
      const a = pathParts(base);
      const b = pathParts(url);
      if (!a || !b || a.some((x, i) => b[i] !== x) || b.length < a.length) return null;
      return b.slice(a.length);
    } catch {
      return null;
    }
  }
  function children(el, localName) {
    return Array.from(el.childNodes).filter((x) => x.nodeType === 1 && x.namespaceURI === DAV && x.localName === localName);
  }
  function parseWebDavDirectory(raw, root, directory) {
    if (!raw || raw.length > 2 * 1024 * 1024 || /<!DOCTYPE|<!ENTITY/i.test(raw)) throw new Error("WebDAV 目录响应无效或超过 2MB");
    let doc;
    try {
      doc = new DOMParser().parseFromString(raw, "application/xml");
    } catch {
      throw new Error("服务器返回的不是有效 WebDAV XML");
    }
    if (doc.documentElement?.localName !== "multistatus" || doc.documentElement.namespaceURI !== DAV || doc.getElementsByTagName("parsererror").length) {
      throw new Error("服务器返回的不是 WebDAV 目录，请检查仓库地址");
    }
    const parentParts = repositoryRelativePath(root, directory);
    if (!parentParts) throw new Error("WebDAV 目录超出仓库范围");
    const found = /* @__PURE__ */ new Map();
    for (const response of Array.from(doc.getElementsByTagNameNS(DAV, "response"))) {
      const href = children(response, "href")[0]?.textContent?.trim();
      if (!href) continue;
      const ownStatus = children(response, "status")[0]?.textContent || "";
      if (ownStatus && !/\s2\d\d(?:\s|$)/.test(ownStatus)) continue;
      const props = children(response, "propstat").filter((p) => /\s2\d\d(?:\s|$)/.test(children(p, "status")[0]?.textContent || ""));
      if (!props.length) continue;
      let url;
      try {
        url = new URL(href, directory);
      } catch {
        continue;
      }
      const relative = repositoryRelativePath(root, url.href);
      if (!relative || relative.length < parentParts.length || relative.length > parentParts.length + 1 || parentParts.some((x, i) => relative[i] !== x)) continue;
      const collection = props.some((p) => p.getElementsByTagNameNS(DAV, "collection").length > 0);
      const canonical = repositoryChildUrl(root, relative, collection);
      found.set(canonical, { url: canonical, name: relative[relative.length - 1] || "", collection });
    }
    return [...found.values()];
  }

  // src/webdav.ts
  var EMPTY_PILIPLUS = { path: "", separate: false, url: "", username: "", password: "" };
  var EMPTY_SETTINGS = { url: "", username: "", password: "" };
  var BACKUP_DIRS = [scriptName, "biliHoyoFairy-MX703"];
  var WEBDAV_BACKUP_MAX = 2 * 1024 * 1024;
  var REQUEST_TIMEOUT = 3e4;
  function str(v, max) {
    return typeof v === "string" ? v.slice(0, max) : "";
  }
  function legacyRepository(parsed) {
    const backup = str(parsed.url, 4096);
    const pili = str(parsed.piliPlusUrl ?? parsed.piliNaraUrl, 4096);
    if (pili) {
      const url = new URL(pili);
      const at = url.pathname.lastIndexOf("/", url.pathname.lastIndexOf("/") - 1);
      if (at >= 0) {
        url.pathname = url.pathname.slice(0, at + 1);
        url.hash = "";
        const root = normalizeWebDavRepositoryUrl(url.href);
        if (!backup || repositoryRelativePath(root, backup)) return root;
      }
    }
    return backup ? normalizeWebDavRepositoryUrl(/\.json(?:[#?]|$)/i.test(backup) ? new URL(".", backup).href : backup) : "";
  }
  function loadWebDavSettings() {
    try {
      const raw = GM_getValue(WEBDAV_SETTINGS_KEY, null);
      const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
      if (!parsed || typeof parsed !== "object") return { ...EMPTY_SETTINGS };
      const current2 = parsed.schemaVersion >= 2;
      const url = current2 ? parsed.url ? normalizeWebDavRepositoryUrl(str(parsed.url, 4096)) : "" : legacyRepository(parsed);
      const oldFile = str(current2 ? parsed.legacyBackupUrl : parsed.url, 4096);
      const oldPili = str(parsed.piliPlusUrl ?? parsed.piliNaraUrl, 4096);
      const options = parsed.piliPlus && typeof parsed.piliPlus === "object" ? parsed.piliPlus : null;
      const migratedPath = oldPili && repositoryRelativePath(url, oldPili)?.map(encodeURIComponent).join("/");
      return {
        url,
        ...oldFile && /\.json(?:[#?]|$)/i.test(oldFile) && repositoryRelativePath(url, oldFile) ? { legacyBackupUrl: oldFile } : {},
        username: str(parsed.username, 512),
        password: str(parsed.password, 1024),
        ...options || migratedPath ? { piliPlus: {
          path: str(options?.path, 4096) || migratedPath || "",
          separate: options?.separate === true,
          url: str(options?.url, 4096),
          username: str(options?.username, 512),
          password: str(options?.password, 1024)
        } } : {}
      };
    } catch {
      return { ...EMPTY_SETTINGS };
    }
  }
  function saveWebDavSettings(input) {
    const settings = {
      url: input.url.trim() ? normalizeWebDavRepositoryUrl(input.url) : "",
      username: str(input.username, 512),
      password: str(input.password, 1024)
    };
    const oldFile = input.legacyBackupUrl || loadWebDavSettings().legacyBackupUrl;
    const p = input.piliPlus ?? loadWebDavSettings().piliPlus;
    const piliPlus = p && { path: str(p.path, 4096).trim(), separate: p.separate === true, url: str(p.url, 4096).trim(), username: str(p.username, 512), password: str(p.password, 1024) };
    if (piliPlus?.separate) piliPlus.url = normalizeWebDavRepositoryUrl(piliPlus.url);
    const saved = { ...settings, ...piliPlus ? { piliPlus } : {}, ...oldFile && repositoryRelativePath(settings.url, oldFile) ? { legacyBackupUrl: oldFile } : {} };
    if (piliPlus?.path && (piliPlus.separate || settings.url)) resolveWebDavFilePath(piliPlus.separate ? piliPlus.url : settings.url, piliPlus.path);
    GM_setValue(WEBDAV_SETTINGS_KEY, JSON.stringify({ schemaVersion: 3, ...saved }));
    return saved;
  }
  function basicAuth(username, password) {
    const bytes = new TextEncoder().encode(`${username}:${password}`);
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return "Basic " + btoa(binary);
  }
  function connectionError(url, detail = "") {
    const host = new URL(url).hostname;
    if (/@connect/i.test(detail)) return new Error(`脚本管理器未允许访问 ${host}，请检查脚本的 @connect 域名权限。`);
    if (/blocked by the user|refused to connect|permission denied/i.test(detail)) {
      return new Error(`脚本管理器未允许访问 ${host}。请在油猴中解除拒绝，再选择「总是允许此域名」。`);
    }
    return new Error(`无法连接 ${host}，请检查网络、证书和 WebDAV 服务状态。`);
  }
  function webDavRequest(settings, url, method, data, acceptedStatuses = [], extraHeaders = {}) {
    return new Promise((resolve, reject) => {
      if (!repositoryRelativePath(settings.url, url)) return reject(new Error("WebDAV 目标超出仓库范围"));
      const headers = { Accept: "application/json", ...extraHeaders };
      if (method === "PUT") headers["Content-Type"] = "application/json; charset=utf-8";
      if (method === "PROPFIND") headers["Content-Type"] = "application/xml; charset=utf-8";
      if (settings.username || settings.password) headers.Authorization = basicAuth(settings.username, settings.password);
      const sent = gmRequest({
        method,
        url,
        headers,
        data,
        timeout: REQUEST_TIMEOUT,
        anonymous: true,
        redirect: "error",
        // 不向仓库重定向出的未知地址发送凭据。
        onload: (r) => {
          if ((r.responseText || "").length > WEBDAV_BACKUP_MAX) return reject(new Error("WebDAV 响应超过 2MB，已拒绝读取"));
          if (r.status >= 200 && r.status < 300 || acceptedStatuses.includes(r.status)) {
            resolve({ status: r.status, body: r.responseText || "", responseHeaders: r.responseHeaders || "" });
          } else reject(new Error(webDavStatusText(r.status)));
        },
        onerror: (r) => reject(connectionError(url, r?.error)),
        onabort: () => reject(new Error("WebDAV 请求已取消")),
        ontimeout: () => reject(new Error("连接超时，请稍后重试"))
      });
      if (!sent) reject(new Error("当前脚本管理器不支持 WebDAV 网络请求"));
    });
  }
  function webDavStatusText(status) {
    if (status === 401) return "认证失败，请检查用户名或密钥";
    if (status === 403) return "服务器拒绝访问，请检查文件权限";
    if (status === 404) return "远端备份文件不存在";
    if (status === 405) return "服务器不支持所需 WebDAV 操作，请检查仓库地址和目录权限";
    if (status === 409) return "仓库父目录不存在，请检查 WebDAV 仓库地址";
    if (status === 413) return "备份文件超过服务器允许的大小";
    if (status === 412) return "远端文件刚被其他设备修改，请重新读取后再同步";
    if (status === 507) return "WebDAV 存储空间不足";
    return `WebDAV 请求失败（HTTP ${status || "未知"}）`;
  }
  async function uploadWebDavBackup(settings) {
    const body = exportConfig();
    if (body.length > WEBDAV_BACKUP_MAX) throw new Error("备份内容过大（超过 2MB）");
    const directory = webDavBackupDirectory(settings);
    const created = await webDavRequest(settings, directory, "MKCOL", void 0, [405]);
    if (created.status === 405) {
      const existing = await listWebDavDirectory(settings, directory, "0");
      if (!existing.some((x) => x.url === directory && x.collection)) throw new Error("无法创建备份目录，或同名路径不是文件夹");
    }
    await webDavRequest(settings, webDavBackupUrl(settings), "PUT", body);
  }
  async function downloadWebDavBackup(settings) {
    const urls = new Set(BACKUP_DIRS.map((dir) => webDavBackupUrl(settings, dir)));
    if (settings.legacyBackupUrl) urls.add(settings.legacyBackupUrl);
    for (const url of urls) {
      const response = await webDavRequest(settings, url, "GET", void 0, [404]);
      if (response.status !== 404) return response.body;
    }
    throw new Error("远端尚无配置备份，请先点击“立即备份”");
  }
  function webDavBackupDirectory(settings, dir = scriptName) {
    return repositoryChildUrl(settings.url, [dir], true);
  }
  function webDavBackupUrl(settings, dir = scriptName) {
    return repositoryChildUrl(settings.url, [dir, "config.json"]);
  }
  var PROPFIND_BODY = '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/></d:prop></d:propfind>';
  async function listWebDavDirectory(settings, directory, depth = "1") {
    const response = await webDavRequest(settings, directory, "PROPFIND", PROPFIND_BODY, [], { Depth: depth });
    return parseWebDavDirectory(response.body, settings.url, directory);
  }
  function piliPlusConnection(settings) {
    const p = settings.piliPlus;
    if (!p?.separate) return { url: normalizeWebDavRepositoryUrl(settings.url), username: settings.username, password: settings.password };
    return { url: normalizeWebDavRepositoryUrl(p.url), username: p.username, password: p.password };
  }
  async function piliPlusFilesIn(settings, entries3) {
    const folders = entries3.filter((x) => x.collection && x.name.toLowerCase() === "piliplus" && repositoryRelativePath(settings.url, x.url)?.length === 1);
    const lists = await Promise.all(folders.map((x) => listWebDavDirectory(settings, x.url)));
    return lists.flat().filter((x) => !x.collection && /^piliplus_settings_(phone|pad|desktop)\.json$/i.test(x.name)).map((x) => ({ url: x.url, name: x.name, device: x.name.match(/_(phone|pad|desktop)\.json$/i)[1].toLowerCase() })).sort((a, b) => a.name.localeCompare(b.name));
  }
  async function discoverPiliPlusFiles(settings) {
    const connection = piliPlusConnection(settings);
    if (settings.piliPlus?.path.trim()) {
      const url = resolveWebDavFilePath(connection.url, settings.piliPlus.path);
      const parts = repositoryRelativePath(connection.url, url);
      const name = parts[parts.length - 1];
      return [{ url, name, device: name.match(/_(phone|pad|desktop)\.json$/i)?.[1].toLowerCase() || "custom" }];
    }
    return piliPlusFilesIn(connection, await listWebDavDirectory(connection, connection.url));
  }
  async function requestWebDavAccess(settings) {
    const root = normalizeWebDavRepositoryUrl(settings.url);
    await webDavRequest({ url: root, username: "", password: "" }, root, "PROPFIND", PROPFIND_BODY, [401, 403], { Depth: "0" });
  }
  async function testWebDavConnection(settings) {
    const root = normalizeWebDavRepositoryUrl(settings.url);
    await requestWebDavAccess(settings);
    const entries3 = await listWebDavDirectory(settings, root);
    for (const dir of BACKUP_DIRS) {
      const folder = webDavBackupDirectory(settings, dir);
      if (!entries3.some((x) => x.url === folder && x.collection)) continue;
      const file = webDavBackupUrl(settings, dir);
      if ((await listWebDavDirectory(settings, folder)).some((x) => x.url === file && !x.collection)) {
        return { backupExists: true, legacy: dir !== scriptName, piliPlusFiles: [] };
      }
    }
    return { backupExists: false, piliPlusFiles: [] };
  }
  async function testPiliPlusConnection(settings, chosen) {
    const connection = piliPlusConnection(settings);
    await requestWebDavAccess(connection);
    const file = await piliPlusTarget(settings, chosen);
    const response = await webDavRequest(connection, file, "GET");
    return { file, remoteCount: Object.keys(parsePiliPlusBlockedUsers(response.body)).length };
  }
  function parseWebDavBackup(raw) {
    if (!raw || raw.length > WEBDAV_BACKUP_MAX) throw new Error("备份文件为空或超过 2MB");
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error("远端文件不是有效的 JSON");
    }
    if (!parsed || ![...BACKUP_DIRS, "biliHoyoFairy"].includes(parsed.app) || !parsed.config || typeof parsed.config !== "object") {
      throw new Error(`远端文件不是 ${scriptName} 配置备份`);
    }
    const incoming = sanitizeConfigInput(migrateConfig(structuredClone(parsed.config)));
    NON_PORTABLE.forEach((k) => delete incoming[k]);
    delete incoming.schemaVersion;
    if (!incoming.block || !incoming.allow) throw new Error("远端配置缺少必要的规则结构");
    return incoming;
  }
  function restoreWebDavBackup(raw) {
    const incoming = parseWebDavBackup(raw);
    deepMerge(CONFIG, incoming);
    saveConfig();
  }
  function isJsonRecord(v) {
    return !!v && typeof v === "object" && !Array.isArray(v);
  }
  function normalizeUid(v) {
    const s = typeof v === "number" && Number.isSafeInteger(v) ? String(v) : typeof v === "string" ? v.trim() : "";
    return /^[1-9]\d{0,19}$/.test(s) ? s : "";
  }
  function parsePiliPlusDocument(raw) {
    if (!raw || raw.length > WEBDAV_BACKUP_MAX) throw new Error("PiliPlus 配置文件为空或超过 2MB");
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error("PiliPlus 配置文件不是有效的 JSON");
    }
    if (!isJsonRecord(parsed) || !isJsonRecord(parsed.setting) || !isJsonRecord(parsed.video)) {
      throw new Error("文件不符合 PiliPlus WebDAV 设置备份结构");
    }
    if (!isJsonRecord(parsed[cacheKeyOf(parsed)])) throw new Error("PiliPlus 备份未包含有效的 localcache 屏蔽数据，请在支持导出屏蔽名单的客户端中重新备份");
    return parsed;
  }
  function cacheKeyOf(doc) {
    return Object.prototype.hasOwnProperty.call(doc, "localcache") ? "localcache" : "localCache";
  }
  function blockedUsersOf(doc) {
    const raw = doc[cacheKeyOf(doc)].recommendBlockedMids;
    const out = /* @__PURE__ */ Object.create(null);
    if (Array.isArray(raw)) {
      for (const value of raw) {
        const uid = normalizeUid(value);
        if (uid) out[uid] = `UID:${uid}`;
      }
    } else if (isJsonRecord(raw)) {
      for (const [key, value] of Object.entries(raw)) {
        const uid = normalizeUid(key);
        if (!uid) continue;
        const name = typeof value === "string" ? value.trim().slice(0, 200) : "";
        out[uid] = name || `UID:${uid}`;
      }
    } else if (raw != null) {
      throw new Error("PiliPlus 的 recommendBlockedMids 字段格式不受支持");
    }
    return out;
  }
  function parsePiliPlusBlockedUsers(raw) {
    return blockedUsersOf(parsePiliPlusDocument(raw));
  }
  function importPiliPlusBlockedUsers(raw) {
    const remote = parsePiliPlusBlockedUsers(raw);
    const seen = new Set(CONFIG.block.uids.map(String));
    let added = 0;
    let namesChanged = false;
    for (const [uid, name] of Object.entries(remote)) {
      if (!seen.has(uid)) {
        seen.add(uid);
        CONFIG.block.uids.push(uid);
        added++;
      }
      if (name && CONFIG.uidNames[uid] !== name) {
        setUidName(uid, name);
        namesChanged = true;
      }
    }
    if (added || namesChanged) saveConfig();
    return { remoteCount: Object.keys(remote).length, added, localCount: CONFIG.block.uids.length };
  }
  function appendPiliPlusUsers(raw, doc, entries3, originalMap = "") {
    const cacheKey = cacheKeyOf(doc);
    const span = jsonPropertySpan(raw, [cacheKey, "recommendBlockedMids"]);
    const cacheSpan = jsonPropertySpan(raw, [cacheKey]);
    if (!cacheSpan) throw new Error("无法定位 PiliPlus 屏蔽名单");
    const at = span?.start ?? cacheSpan.start;
    const lineStart = raw.lastIndexOf("\n", at) + 1;
    const indent = (raw.slice(lineStart).match(/^\s*/) || [""])[0] + (span ? "" : "    ");
    const childIndent = indent + "    ";
    const addedJson = entries3.map(([uid, name]) => `${childIndent}${JSON.stringify(uid)}: ${JSON.stringify(name)}`).join(",\n");
    const mapJson = originalMap ? originalMap.slice(0, -1).trimEnd() + (Object.keys(JSON.parse(originalMap)).length ? "," : "") + `
${addedJson}
${indent}}` : entries3.length ? `{
${addedJson}
${indent}}` : "{}";
    if (span) return raw.slice(0, span.start) + mapJson + raw.slice(span.end);
    const cache = raw.slice(cacheSpan.start, cacheSpan.end);
    const updated = cache.slice(0, -1).trimEnd() + (Object.keys(doc[cacheKey]).length ? "," : "") + `
${indent}"recommendBlockedMids": ${mapJson}
${indent.slice(0, -4)}}`;
    return raw.slice(0, cacheSpan.start) + updated + raw.slice(cacheSpan.end);
  }
  function buildPiliPlusBackupWithMergedBlockedUsers(raw) {
    const doc = parsePiliPlusDocument(raw);
    const oldUsers = blockedUsersOf(doc);
    const cacheKey = cacheKeyOf(doc);
    const original = doc[cacheKey].recommendBlockedMids;
    const span = isJsonRecord(original) ? jsonPropertySpan(raw, [cacheKey, "recommendBlockedMids"]) : null;
    const originalMap = span ? raw.slice(span.start, span.end) : "";
    const next = /* @__PURE__ */ Object.create(null);
    const orderedEntries = originalMap ? [] : Object.entries(oldUsers);
    for (const [uid, name] of Object.entries(oldUsers)) next[uid] = name;
    let added = 0;
    let skippedInvalidUids = 0;
    for (const value of CONFIG.block.uids) {
      const uid = normalizeUid(value);
      if (!uid) {
        skippedInvalidUids++;
        continue;
      }
      if (Object.prototype.hasOwnProperty.call(next, uid)) continue;
      next[uid] = CONFIG.uidNames[uid] || `UID:${uid}`;
      orderedEntries.push([uid, next[uid]]);
      added++;
    }
    return {
      body: added ? appendPiliPlusUsers(raw, doc, orderedEntries, originalMap) : raw,
      result: { written: (isJsonRecord(original) ? Object.keys(original).length : Object.keys(oldUsers).length) + added, added, skippedInvalidUids }
    };
  }
  async function piliPlusTarget(settings, chosen) {
    const connection = piliPlusConnection(settings);
    if (chosen) {
      const relative = repositoryRelativePath(connection.url, chosen);
      const explicit = settings.piliPlus?.path.trim();
      if (!relative?.length || chosen.endsWith("/") || (explicit ? chosen !== resolveWebDavFilePath(connection.url, explicit) : relative.length !== 2 || relative[0].toLowerCase() !== "piliplus" || !/^piliplus_settings_(phone|pad|desktop)\.json$/i.test(relative[1]))) throw new Error("PiliPlus 文件不在当前仓库或与配置路径不一致");
      return chosen;
    }
    const files = await discoverPiliPlusFiles(settings);
    if (!files.length) throw new Error("未找到 PiliPlus 配置，请确认仓库下有 PiliPlus 文件夹，并先在 PiliPlus 中备份设置");
    if (files.length > 1) throw new Error("发现多个 PiliPlus 设备备份，请先测试连接并选择要合并的设备");
    return files[0].url;
  }
  function responseHeader(raw, name) {
    const wanted = name.toLowerCase();
    for (const line of raw.split(/\r?\n/)) {
      const i = line.indexOf(":");
      if (i > 0 && line.slice(0, i).trim().toLowerCase() === wanted) return line.slice(i + 1).trim();
    }
    return "";
  }
  async function readPiliPlusBlockedUsers(settings, chosen) {
    const response = await webDavRequest(piliPlusConnection(settings), await piliPlusTarget(settings, chosen), "GET");
    return importPiliPlusBlockedUsers(response.body);
  }
  async function writePiliPlusBlockedUsers(settings, chosen) {
    const target = await piliPlusTarget(settings, chosen);
    const connection = piliPlusConnection(settings);
    const response = await webDavRequest(connection, target, "GET");
    const updated = buildPiliPlusBackupWithMergedBlockedUsers(response.body);
    if (updated.body.length > WEBDAV_BACKUP_MAX) throw new Error("更新后的 PiliPlus 配置超过 2MB，已拒绝写入");
    const etag = responseHeader(response.responseHeaders, "etag");
    if (updated.result.added) await webDavRequest(connection, target, "PUT", updated.body, [], etag ? { "If-Match": etag } : {});
    return updated.result;
  }

  // src/ui/panel/sections/webdav.ts
  var webdavSection = {
    tab: "cloud",
    render(host, ctx) {
      let saved = loadWebDavSettings();
      const sec = document.createElement("div");
      const fields = (prefix) => `
      <div class="bfb-webdav-fields">
        <label>WebDAV 仓库地址<input type="url" id="${prefix}url" placeholder="https://dav.example.com/dav/" autocomplete="off"></label>
        <div class="pair">
          <label>用户名<input type="text" id="${prefix}user" placeholder="WebDAV 用户名" autocomplete="off"></label>
          <label>应用密码或密钥<input type="password" id="${prefix}pass" autocomplete="new-password"></label>
        </div>
      </div>`;
      sec.innerHTML = `
      <section class="sec">
        <h3>WebDAV 备份<small>规则与过滤开关</small></h3>
        ${fields("bfb-wd-")}
        <div class="toolbar">
          <button class="act" id="bfb-wd-upload">立即备份</button><button class="act ghost" id="bfb-wd-restore">从云端恢复</button>
          <button class="act ghost" id="bfb-wd-test">测试连接</button>
        </div>
        <div class="stat" id="bfb-wd-status" role="status"></div>
        <details class="help"><summary>备份位置与权限</summary>
          <div class="hint" id="bfb-wd-path"></div>
          <div class="hint">测试只读。首次连接时请核对域名，选择「总是允许此域名」。首次备份自动建目录，恢复时兼容旧目录。备份不含登录凭据、统计和个人状态。请使用 HTTPS。</div>
        </details>
      </section>
      <section class="sec">
        <h3>PiliPlus 名单<small>双向去重</small></h3>
        <p class="hint">仅追加缺少的 UID，不同步视频或其他设置。</p>
        <div class="bfb-webdav-fields">
          <label>仓库内的文件或目录<input type="text" id="bfb-wd-piliplus-path" placeholder="留空自动查找 PiliPlus/" autocomplete="off"></label>
        </div>
        <div class="hint">目录下默认读取 <code>piliplus_settings_phone.json</code></div>
        <label class="switch"><span>使用独立 WebDAV 登录<small id="bfb-wd-account-mode"></small></span>
          <input id="bfb-wd-piliplus-separate" type="checkbox" role="switch" aria-label="使用独立 WebDAV 登录" aria-controls="bfb-wd-piliplus-fields"></label>
        <div id="bfb-wd-piliplus-fields" hidden>${fields("bfb-wd-piliplus-")}</div>
        <label id="bfb-wd-devices" hidden>设备备份<select id="bfb-wd-device" aria-label="PiliPlus 设备备份"></select></label>
        <div class="hint" id="bfb-wd-found"></div>
        <div class="toolbar">
          <button class="act ghost" id="bfb-wd-piliplus-read">合并到本地</button><button class="act ghost" id="bfb-wd-piliplus-write">合并到 PiliPlus</button>
          <button class="act ghost" id="bfb-wd-piliplus-test">测试文件</button>
        </div>
        <div class="stat" id="bfb-wd-piliplus-status" role="status"></div>
        <details class="help"><summary>目标文件与同步范围</summary>
          <div class="hint" id="bfb-wd-piliplus-target"></div>
          <div class="hint">只修改 <code>localcache.recommendBlockedMids</code>，兼容 <code>localCache</code>。检测到多个备份时请先选择设备。测试文件不会写入云端。</div>
        </details>
      </section>
      <div class="cloud-save"><span id="bfb-wd-save-state" role="status">设置仅保存在本机。测试或同步时自动保存。</span>
        <button class="act ghost" id="bfb-wd-save">保存设置</button>
      </div>`;
      host.appendChild(sec);
      const url = q(sec, "#bfb-wd-url");
      const username = q(sec, "#bfb-wd-user");
      const password = q(sec, "#bfb-wd-pass");
      let status = q(sec, "#bfb-wd-status");
      const saveState = q(sec, "#bfb-wd-save-state");
      const device = q(sec, "#bfb-wd-device");
      const devices = q(sec, "#bfb-wd-devices");
      const found = q(sec, "#bfb-wd-found");
      const path = q(sec, "#bfb-wd-path");
      const piliPath = q(sec, "#bfb-wd-piliplus-path");
      const piliTarget = q(sec, "#bfb-wd-piliplus-target");
      const piliUrl = q(sec, "#bfb-wd-piliplus-url");
      const piliUser = q(sec, "#bfb-wd-piliplus-user");
      const piliPass = q(sec, "#bfb-wd-piliplus-pass");
      const piliFields = q(sec, "#bfb-wd-piliplus-fields");
      const separateButton = q(sec, "#bfb-wd-piliplus-separate");
      const controls = sec.querySelectorAll("button,input,select");
      url.value = saved.url;
      username.value = saved.username;
      const p = saved.piliPlus || EMPTY_PILIPLUS;
      separateButton.checked = p.separate;
      piliPath.value = p.path;
      piliUrl.value = p.url;
      piliUser.value = p.username;
      let files = [];
      let discoveryKey = "";
      const sameAccount = (input, user, old) => input.value.trim().replace(/\/+$/, "") === old.url.replace(/\/+$/, "") && user.value === old.username;
      const secret = (input, user, field, old) => {
        const reusable = sameAccount(input, user, old);
        field.placeholder = reusable && old.password ? "已保存，留空保持不变" : "输入应用密码或密钥";
        return field.value || (reusable ? old.password : "");
      };
      const values = () => ({
        url: url.value,
        username: username.value,
        password: secret(url, username, password, saved),
        piliPlus: {
          path: piliPath.value,
          separate: separateButton.checked,
          url: piliUrl.value,
          username: piliUser.value,
          password: secret(piliUrl, piliUser, piliPass, saved.piliPlus || EMPTY_PILIPLUS)
        }
      });
      const key = (s) => JSON.stringify([piliPlusConnection(s), s.piliPlus?.path || ""]);
      const showSeparate = () => {
        piliFields.hidden = !separateButton.checked;
        q(sec, "#bfb-wd-account-mode").textContent = separateButton.checked ? "仅用于 PiliPlus，不影响脚本备份。" : "当前使用上方的 WebDAV 账号。";
      };
      const showPath = (s) => {
        try {
          path.textContent = s.url.trim() ? `本插件备份：${webDavBackupUrl(s)}` : `本插件备份：仓库/${scriptName}/config.json`;
        } catch {
          path.textContent = "请填写有效的本插件 WebDAV 仓库地址";
        }
        try {
          const connection = piliPlusConnection(s);
          piliTarget.textContent = `${s.piliPlus?.separate ? "独立服务" : "共用本插件服务"} · PiliPlus：${s.piliPlus?.path.trim() ? resolveWebDavFilePath(connection.url, s.piliPlus.path) : connection.url + "PiliPlus/（自动识别）"}`;
        } catch {
          piliTarget.textContent = separateButton.checked ? "请填写独立 WebDAV 地址与配置路径" : "PiliPlus 默认共用本插件的 WebDAV 地址与凭据";
        }
      };
      showSeparate();
      showPath(values());
      const readAndSave = () => {
        const s = saveWebDavSettings(values());
        saved = s;
        url.value = s.url;
        if (s.piliPlus?.separate) piliUrl.value = s.piliPlus.url;
        password.value = piliPass.value = "";
        showPath(values());
        saveState.textContent = "设置已保存到本机";
        saveState.dataset.state = "success";
        sec.removeAttribute("data-pending");
        return s;
      };
      const setBusy = (busy, pili = false) => {
        if (busy) {
          status = q(sec, pili ? "#bfb-wd-piliplus-status" : "#bfb-wd-status");
          status.textContent = "";
        }
        controls.forEach((b) => b.disabled = busy);
        sec.setAttribute("aria-busy", String(busy));
        status.dataset.state = busy ? "pending" : status.dataset.state === "error" ? "error" : "success";
      };
      const fail = (e) => {
        const msg = e instanceof Error ? e.message : String(e);
        status.dataset.state = "error";
        status.textContent = msg;
        toast(`WebDAV：${msg}`, "error");
      };
      const setFiles = (s, next) => {
        const previous = discoveryKey === key(s) ? device.value : "";
        files = next;
        discoveryKey = key(s);
        device.replaceChildren();
        if (files.length > 1) device.add(new Option("请选择要合并的设备", ""));
        for (const f of files) device.add(new Option(`${{ phone: "手机", pad: "平板", desktop: "桌面", custom: "自定义" }[f.device]} · ${f.name}`, f.url));
        if (previous && files.some((f) => f.url === previous)) device.value = previous;
        devices.hidden = files.length <= 1;
        found.textContent = files.length === 1 ? `已选择 ${files[0].name}` : files.length ? `已识别 ${files.length} 个 PiliPlus 设备备份，请选择后测试或合并。` : "尚未识别 PiliPlus 备份。请填写实际路径，或先在 PiliPlus 中备份设置。";
      };
      const invalidate = () => {
        sec.dataset.pending = "true";
        saveState.dataset.state = "pending";
        saveState.textContent = "尚未保存。测试或同步时自动保存。";
        files = [];
        discoveryKey = "";
        device.replaceChildren();
        devices.hidden = true;
        found.textContent = "";
        sec.querySelectorAll(".stat").forEach((el) => {
          el.textContent = "";
        });
        showPath(values());
      };
      for (const field of [url, username, password, piliPath, piliUrl, piliUser, piliPass]) field.addEventListener("input", invalidate);
      separateButton.onchange = () => {
        showSeparate();
        invalidate();
      };
      const chosenFile = async (s) => {
        if (discoveryKey !== key(s)) setFiles(s, await discoverPiliPlusFiles(s));
        if (!files.length) throw new Error("未找到 PiliPlus 配置，请先在 PiliPlus 中备份设置，并确认仓库目录正确");
        if (files.length > 1 && !device.value) throw new Error("请先选择要合并的 PiliPlus 设备备份");
        return files.length === 1 ? files[0].url : device.value;
      };
      q(sec, "#bfb-wd-save").onclick = () => {
        try {
          readAndSave();
        } catch (e) {
          status = saveState;
          fail(e);
        }
      };
      q(sec, "#bfb-wd-test").onclick = async () => {
        setBusy(true);
        status.textContent = "正在验证仓库。油猴询问时请选择「总是允许此域名」。";
        try {
          const result = await testWebDavConnection(readAndSave());
          status.textContent = result.legacy ? "连接成功，已找到旧版备份，可直接恢复。" : result.backupExists ? "连接成功，已找到脚本备份。" : "连接成功，点击“立即备份”创建备份。";
          toast("WebDAV 连接成功", "success");
        } catch (e) {
          fail(e);
        } finally {
          setBusy(false);
        }
      };
      q(sec, "#bfb-wd-piliplus-test").onclick = async () => {
        setBusy(true, true);
        status.textContent = "正在只读校验文件。油猴询问时请选择「总是允许此域名」。";
        try {
          const s = readAndSave();
          const selected = discoveryKey === key(s) && device.value ? device.value : void 0;
          try {
            const result = await testPiliPlusConnection(s, selected);
            if (discoveryKey !== key(s)) setFiles(s, await discoverPiliPlusFiles(s));
            status.textContent = `PiliPlus 文件可读，格式有效，共 ${result.remoteCount} 个屏蔽用户；未修改云端文件`;
            toast("PiliPlus 文件连接成功", "success");
          } catch (e) {
            if (e instanceof Error && e.message.startsWith("发现多个 PiliPlus")) setFiles(s, await discoverPiliPlusFiles(s));
            throw e;
          }
        } catch (e) {
          fail(e);
        } finally {
          setBusy(false);
        }
      };
      q(sec, "#bfb-wd-upload").onclick = async () => {
        setBusy(true);
        status.textContent = "正在创建备份目录并上传配置…";
        try {
          await uploadWebDavBackup(readAndSave());
          status.textContent = `最近备份成功：${(/* @__PURE__ */ new Date()).toLocaleString()}`;
          toast("配置已备份到 WebDAV", "success");
        } catch (e) {
          fail(e);
        } finally {
          setBusy(false);
        }
      };
      q(sec, "#bfb-wd-restore").onclick = async () => {
        setBusy(true);
        try {
          const s = readAndSave();
          if (!await confirmModal("从 WebDAV 恢复规则与过滤开关？\n\n对应配置以云端备份为准；凭据、统计与个人状态不变。", { title: "从 WebDAV 恢复", okText: "恢复", danger: true })) return;
          status.textContent = "正在下载并校验配置备份…";
          restoreWebDavBackup(await downloadWebDavBackup(s));
          status.textContent = "已从 WebDAV 恢复配置";
          rescanAfterRuleChange();
          updateBadge();
          toast("已从 WebDAV 恢复配置", "success");
          ctx.rerender();
        } catch (e) {
          fail(e);
        } finally {
          setBusy(false);
        }
      };
      q(sec, "#bfb-wd-piliplus-read").onclick = async () => {
        setBusy(true, true);
        status.textContent = "正在识别并读取 PiliPlus 屏蔽用户…";
        try {
          const s = readAndSave();
          const result = await readPiliPlusBlockedUsers(s, await chosenFile(s));
          rescanAfterRuleChange();
          updateBadge();
          status.textContent = `已读取 ${result.remoteCount} 个用户，新增 ${result.added} 个；本地现有 ${result.localCount} 个 UID`;
          toast(`已从 PiliPlus 合并 ${result.added} 个屏蔽用户`, "success");
          ctx.invalidateLists();
        } catch (e) {
          fail(e);
        } finally {
          setBusy(false);
        }
      };
      q(sec, "#bfb-wd-piliplus-write").onclick = async () => {
        setBusy(true, true);
        try {
          const s = readAndSave();
          const chosen = await chosenFile(s);
          if (!await confirmModal(`向 ${files.find((f) => f.url === chosen)?.name} 合并 UID 黑名单？

仅在末尾追加不重复的 UID。已有用户与其他设置保持不变。`, { title: "合并 PiliPlus 屏蔽名单", okText: "合并" })) return;
          status.textContent = "正在校验并更新 PiliPlus 配置…";
          const result = await writePiliPlusBlockedUsers(s, chosen);
          status.textContent = `已向 PiliPlus 新增 ${result.added} 个用户，远端共 ${result.written} 个${result.skippedInvalidUids ? `，跳过 ${result.skippedInvalidUids} 个非数字 UID` : ""}`;
          toast(`已向 PiliPlus 合并 ${result.added} 个屏蔽用户`, "success");
        } catch (e) {
          fail(e);
        } finally {
          setBusy(false);
        }
      };
    }
  };

  // src/batch.ts
  function parseNameList(raw) {
    const uids = [];
    const names = [];
    const seen = /* @__PURE__ */ new Set();
    const addUid = (u) => {
      if (!seen.has(u)) {
        seen.add(u);
        uids.push(u);
      }
    };
    String(raw || "").split(/[\s,，;；、]+/).forEach((tok) => {
      const t = (tok || "").trim();
      if (!t || t[0] === "!" || t[0] === "#") return;
      let m;
      if (m = t.match(/^uid:\s*(\d+)$/i)) addUid(m[1]);
      else if (m = t.match(/^up:\s*(.+)$/i)) {
        const nm = m[1].trim();
        if (nm) names.push(nm);
      } else if (/^\d{3,}$/.test(t)) addUid(t);
      else names.push(t);
    });
    return { uids, names };
  }

  // src/ui/panel/sections/name-list.ts
  var nameListSection = {
    tab: "batch",
    render(host, ctx) {
      const listSec = document.createElement("div");
      listSec.className = "sec";
      listSec.innerHTML = `<h3>批量添加 UP 主</h3>
      <div class="hint">用空格、逗号、换行或分号分隔。3 位及以上纯数字按 UID 识别，也可用 uid: 或 up: 指定类型。</div>
      <fieldset data-batch-actions>
      <textarea id="bfb-list-input" class="bfb-listta" rows="4" aria-label="批量添加 UP 主" placeholder="粘贴 UID 或 UP 主名"></textarea>
      <div class="stat" id="bfb-list-preview" role="status"></div>
      <div class="toolbar" style="margin-top:6px">
        <button class="act ghost" id="bfb-list-file">从文件载入</button>
        <button class="act ghost" id="bfb-list-url">从 URL 载入</button>
        <button class="act ghost" id="bfb-list-account">从账号黑名单导回</button>
      </div>
      <div class="toolbar" style="margin-top:6px">
        <button class="act" id="bfb-list-hide">仅本地屏蔽</button>
        <button class="act danger" id="bfb-list-block">加入账号黑名单</button>
      </div>
      </fieldset>
      <button class="act ghost" id="bfb-list-stop" style="display:none">停止</button>
      <div class="hint">仅有名称时只在本地屏蔽。导回会把已拉黑的用户直接加入本地名单。</div>
      <div id="bfb-list-status" class="stat" role="status"></div>`;
      host.appendChild(listSec);
      const listTa = q(listSec, "#bfb-list-input");
      const listStatus = q(listSec, "#bfb-list-status");
      const parseList = () => parseNameList(listTa.value);
      const summary = q(listSec, "#bfb-list-preview");
      const localBtn = q(listSec, "#bfb-list-hide");
      const blockBtn = q(listSec, "#bfb-list-block");
      const preview = () => {
        const { uids, names } = parseList();
        localBtn.disabled = !uids.length && !names.length;
        blockBtn.disabled = !uids.length;
        summary.textContent = listTa.value.trim() ? `识别到 ${uids.length} 个 UID、${new Set(names).size} 个名称${names.length && !uids.length ? "，仅可本地屏蔽" : ""}` : "";
      };
      listTa.oninput = preview;
      preview();
      const addLocalMany = (uids, names) => {
        const n = pushUnique(CONFIG.block.uids, uids) + pushUnique(CONFIG.block.upNames, names);
        if (n) {
          saveConfig();
          rescanAfterRuleChange();
        }
        return n;
      };
      q(listSec, "#bfb-list-file").onclick = () => {
        const inp = document.createElement("input");
        inp.type = "file";
        inp.accept = ".txt,.csv,.json,text/plain,application/json";
        inp.onchange = () => {
          const f = inp.files && inp.files[0];
          if (!f) return;
          const r = new FileReader();
          r.onload = () => {
            listTa.value = (listTa.value ? listTa.value + "\n" : "") + String(r.result || "");
            preview();
            listStatus.textContent = "已载入文件，请核对后选择操作。";
          };
          r.readAsText(f);
        };
        inp.click();
      };
      q(listSec, "#bfb-list-url").onclick = () => {
        promptModal("输入名单 URL（纯文本：每行一个 UID 或 UP 名）：", { title: "从 URL 载入", placeholder: "https://…", okText: "载入" }).then((input) => {
          const url = (input || "").trim();
          if (!url) return;
          if (!/^https?:\/\//i.test(url)) return toast("请输入有效的 http(s) URL", "warn");
          toast("载入中…");
          const sent = gmRequest({
            method: "GET",
            url,
            timeout: 15e3,
            onload: (r) => {
              if (r.status >= 200 && r.status < 300 && r.responseText) {
                listTa.value = (listTa.value ? listTa.value + "\n" : "") + r.responseText;
                preview();
                listStatus.textContent = "已载入网址中的名单，请核对后选择操作。";
              } else toast("载入失败：HTTP " + r.status, "error");
            },
            onerror: () => toast("网络错误，载入失败", "error"),
            ontimeout: () => toast("载入超时", "error")
          });
          if (!sent) toast("当前环境不支持联网载入", "warn");
        });
      };
      q(listSec, "#bfb-list-account").onclick = () => {
        setBatchBusy(host, true);
        listStatus.textContent = "正在读取账号黑名单…";
        importAccountBlacklist(
          (r) => {
            setBatchBusy(host, false);
            if (!r) {
              listStatus.textContent = "❌ 读取失败：可能未登录、网络异常或触发了风控，稍后再试。你的账号黑名单本身不受影响。";
              toast("读取账号黑名单失败（未登录 / 网络 / 风控）", "error");
              return;
            }
            const dup = r.fetched - r.added;
            listStatus.textContent = `✅ 账号黑名单共 ${r.total} 人，本次读到 ${r.fetched} 条，本地新增 ${r.added} 条` + (dup > 0 ? `（${dup} 条本地已有）` : "") + (r.truncated ? " ⚠ 达到单次读取上限，可能未读完，请再点一次继续" : "");
            toast(r.added ? `已从账号黑名单导回 ${r.added} 条` : "本地名单已与账号黑名单一致", r.truncated ? "warn" : "success");
            ctx.rerender();
          },
          (done, total, paused) => {
            listStatus.textContent = paused ? `⚠ 触发风控，已暂停约 ${Math.ceil(riskGuard.remaining() / 1e3)}s 后自动继续 · 已读 ${done}${total ? "/" + total : ""}` : `读取中 ${done}${total ? "/" + total : ""}…`;
          }
        );
      };
      localBtn.onclick = () => {
        const { uids, names } = parseList();
        if (!uids.length && !names.length) return toast("没解析到有效的 UID / 名称");
        const n = addLocalMany(uids, names);
        listTa.value = "";
        preview();
        listStatus.textContent = `本地新增 ${n} 条，跳过 ${uids.length + names.length - n} 条重复项。`;
        toast(`已本地屏蔽：新增 ${n} 条（解析到 UID ${uids.length} / 名称 ${names.length}）`);
        ctx.rerender();
      };
      blockBtn.onclick = () => {
        const { uids, names } = parseList();
        if (!uids.length) return;
        const est = Math.ceil(uids.length * 1.3);
        const nameTip = names.length ? `
另有 ${names.length} 个只有名称（无 UID）→ 仅本地屏蔽，不写账号` : "";
        const limitTip = uids.length > 200 ? "\n数量较多：账号黑名单有总量上限，且单日大批量操作更易触发风控，建议分批进行。" : "";
        const run = () => {
          const nLocal = addLocalMany([], names);
          setBatchBusy(host, true);
          listStatus.textContent = `准备拉黑 ${uids.length} 个…`;
          const stopBtn = q(listSec, "#bfb-list-stop");
          stopBtn.style.display = "";
          const resetButtons = () => {
            ctx.invalidateLists();
            stopBtn.style.display = "none";
            stopBtn.disabled = false;
            stopBtn.textContent = "停止";
            setBatchBusy(host, false);
          };
          const ctl = doBlacklistMany(
            uids.map((u) => ({ uid: u, name: "" })),
            (r) => {
              resetButtons();
              const failUids = r.failed.map((f) => f.uid);
              const byCode = {};
              r.failed.forEach((f) => {
                const k = f.code == null ? "网络错误" : String(f.code);
                byCode[k] = (byCode[k] || 0) + 1;
              });
              const failBreak = Object.entries(byCode).map(([c, n]) => `${REL_ERR[c] || (c === "网络错误" ? c : "code " + c)}×${n}`).join("、");
              const head = r.cancelled ? `已停止（已处理 ${r.done}/${r.total}） · ` : `已完成 ${r.total} 条 · `;
              listStatus.innerHTML = `${head}<b>新拉黑 ${r.added}</b>` + (r.already ? ` · 此前已在黑名单 ${r.already}` : "") + (failUids.length ? ` · <b style="color:var(--danger)">失败 ${failUids.length}</b>（${escapeHtml(failBreak)}）` : "") + (nLocal ? ` · 另本地屏蔽 ${nLocal} 个名称` : "");
              const remain = r.cancelled ? uids.slice(r.done) : [];
              const refill = failUids.concat(remain);
              listTa.value = refill.length ? refill.join("\n") : "";
              preview();
              if (refill.length) listStatus.append("。已将失败或未处理的 UID 放回输入框。");
              toast(`${r.cancelled ? "已停止" : "完成"}：新拉黑 ${r.added}，已在黑名单 ${r.already}，失败 ${failUids.length}`);
              ctx.refreshStats();
            },
            (pg) => {
              listStatus.textContent = pg.paused ? `⚠ 触发风控，已暂停约 ${pg.wait}s 后自动继续 · 进度 ${pg.done}/${pg.total}（新拉黑 ${pg.added}，已在 ${pg.already}，失败 ${pg.fail}）` : `拉黑中 ${pg.done}/${pg.total} · 新拉黑 ${pg.added}${pg.already ? `，已在 ${pg.already}` : ""}${pg.fail ? `，失败 ${pg.fail}` : ""}…`;
              ctx.refreshStats();
            }
          );
          stopBtn.onclick = () => {
            stopBtn.disabled = true;
            stopBtn.textContent = "停止中…";
            listStatus.textContent = "停止中：等当前这一个完成后收尾…";
            ctl.cancel();
          };
        };
        confirmModal(
          `将把 ${uids.length} 个 UID 写入账号黑名单，无法一键撤销。${nameTip}${limitTip}

预计至少 ${est} 秒，触发风控会暂停。请保持页面打开，随时可点“停止”。`,
          { title: "批量拉黑确认", okText: `拉黑 ${uids.length} 个`, danger: true }
        ).then((ok) => {
          if (ok) run();
        });
      };
    }
  };

  // src/ui/panel/sections/subscriptions.ts
  var subscriptionsSection = {
    tab: "library",
    render(host) {
      const subSec = document.createElement("div");
      subSec.className = "sec";
      subSec.innerHTML = `<h3>规则订阅<button class="act ghost" id="bfb-sub-refresh">全部刷新</button></h3>
      <div class="addrow"><input type="text" id="bfb-sub-url" placeholder="订阅 URL（JSON 或文本，如 GitHub raw）"></div>
      <div class="addrow" style="margin-top:6px"><input type="text" id="bfb-sub-name" placeholder="备注名（可选）"><button id="bfb-sub-add">添加</button></div>
      <div class="hint">按订阅周期自动更新黑名单。白名单和开关不变。可在「本地备份」导出订阅名单。</div>
      <div id="bfb-sub-list" style="margin-top:8px"></div>`;
      host.appendChild(subSec);
      const subListEl = q(subSec, "#bfb-sub-list");
      const fmtSubTime = (t) => t ? new Date(t).toLocaleString() : "从未";
      const renderSubList = () => {
        subListEl.innerHTML = "";
        const store = loadSubStore();
        const subs = CONFIG.subscriptions || [];
        q(subSec, "#bfb-sub-refresh").disabled = !subs.length;
        if (!subs.length) {
          const e = document.createElement("div");
          e.className = "empty";
          e.textContent = "暂无订阅";
          subListEl.appendChild(e);
          return;
        }
        const findSub = (url) => (CONFIG.subscriptions || []).find((s) => s.url === url);
        subs.forEach((sub) => {
          const e = store[sub.url] || {};
          const status = e.ok ? `✅ ${e.count || 0} 条 · ${fmtSubTime(e.lastSync)}` : e.error ? `⚠ ${e.error}` : "未同步";
          const row = document.createElement("div");
          row.className = "bfb-sub-row";
          row.innerHTML = `
          <label class="switch" style="margin:0"><input type="checkbox" class="sub-en" ${sub.enabled ? "checked" : ""}> <b>${escapeHtml(sub.name || metaGet(e.meta, "title") || "订阅")}</b></label>
          <div class="bfb-sub-url">${escapeHtml(sub.url)}</div>
          <div class="bfb-sub-status">${escapeHtml(status)}</div>
          <div class="chip-bar"><button class="chip-act sub-refresh">刷新</button><button class="chip-act sub-del">删除</button></div>`;
          q(row, ".sub-en").onchange = (ev) => {
            const cur = findSub(sub.url);
            if (!cur) return renderSubList();
            cur.enabled = ev.target.checked;
            saveConfig();
            rescanAfterRuleChange();
          };
          q(row, ".sub-refresh").onclick = () => {
            toast("刷新中…");
            syncSubscription(sub.url, (ok) => {
              rescanAfterRuleChange();
              renderSubList();
              toast(ok ? "已刷新" : "刷新失败");
            });
          };
          q(row, ".sub-del").onclick = () => {
            confirmModal("删除该订阅？其规则将立即移除。", { title: "删除订阅", okText: "删除", danger: true }).then((ok) => {
              if (!ok) return;
              const i = (CONFIG.subscriptions || []).findIndex((s) => s.url === sub.url);
              if (i >= 0) CONFIG.subscriptions.splice(i, 1);
              const st = loadSubStore();
              delete st[sub.url];
              saveSubStore(st);
              saveConfig();
              rescanAfterRuleChange();
              renderSubList();
            });
          };
          subListEl.appendChild(row);
        });
      };
      renderSubList();
      q(subSec, "#bfb-sub-add").onclick = () => {
        const urlEl = q(subSec, "#bfb-sub-url");
        const nameEl = q(subSec, "#bfb-sub-name");
        const url = (urlEl.value || "").trim();
        const name = (nameEl.value || "").trim();
        if (!/^https?:\/\//i.test(url)) return toast("请输入有效的 http(s) URL");
        if ((CONFIG.subscriptions || []).some((s) => s.url === url)) return toast("该订阅已存在");
        CONFIG.subscriptions = CONFIG.subscriptions || [];
        CONFIG.subscriptions.push({ url, name, enabled: true });
        saveConfig();
        urlEl.value = "";
        nameEl.value = "";
        renderSubList();
        toast("已添加，正在拉取…");
        syncSubscription(url, (ok) => {
          rescanAfterRuleChange();
          renderSubList();
          toast(ok ? "订阅已同步" : "拉取失败，请检查 URL");
        });
      };
      q(subSec, "#bfb-sub-refresh").onclick = () => {
        toast("刷新全部订阅…");
        refreshSubscriptions(true, (n) => {
          renderSubList();
          toast(`已刷新（${n} 条有更新）`);
        });
      };
    }
  };

  // src/ui/panel/sections/batch-block.ts
  var batchBlockSection = {
    tab: "batch",
    render(host) {
      const batch = document.createElement("div");
      batch.className = "sec";
      batch.innerHTML = `<h3>当前页面</h3>
      <div class="hint">将本页已屏蔽卡片的 UP 主加入账号黑名单。缺少 UID 时会联网解析，无法一键撤销。</div>
      <div class="toolbar">
        <fieldset data-batch-actions><button class="act danger" id="bfb-batch-block">批量拉黑本页已屏蔽的 UP 主</button></fieldset>
        <button class="act ghost" id="bfb-batch-stop" hidden>停止</button>
      </div>
      <div class="stat" id="bfb-batch-status" role="status"></div>`;
      host.appendChild(batch);
      const status = q(batch, "#bfb-batch-status");
      const stop = q(batch, "#bfb-batch-stop");
      const finish = (text2) => {
        status.textContent = text2;
        setBatchBusy(host, false);
        stop.hidden = true;
        stop.onclick = null;
      };
      q(batch, "#bfb-batch-block").onclick = async () => {
        const blocked2 = document.querySelectorAll("[" + ATTR_BLOCKED + "]");
        const users = /* @__PURE__ */ new Map();
        const missing = /* @__PURE__ */ new Map();
        let skipped = 0;
        for (const card of blocked2) {
          const i = extractCardInfo(card);
          const uid = i.uid || i.bvid && cachedUid(i.bvid);
          if (uid) users.set(String(uid), i.up || "");
          else if (i.bvid) missing.set(i.bvid, i.up || "");
          else skipped++;
        }
        if (!users.size && !missing.size) {
          status.textContent = blocked2.length ? "已屏蔽的卡片中没有可识别的 UID 或 BV 号。" : "当前页还没有被屏蔽的卡片。";
          return;
        }
        const lookup = missing.size ? `另有 ${missing.size} 个视频需联网查询 UID。${CONFIG.blacklistCollab ? "解析时会包括联合作者。" : ""}` : "";
        const skip = skipped ? `已跳过 ${skipped} 张缺少 UID 和 BV 号的卡片。` : "";
        if (!await confirmModal(`已识别 ${users.size} 位 UP 主。${lookup}${skip}

确认后将去重并写入账号黑名单。停止只会取消后续操作，已拉黑的用户需手动解除。`, {
          title: "批量拉黑确认",
          okText: "确认拉黑",
          danger: true
        })) return;
        setBatchBusy(host, true);
        stop.hidden = false;
        stop.disabled = false;
        let cancelled = false;
        let cancel = () => {
          cancelled = true;
        };
        stop.onclick = () => {
          stop.disabled = true;
          status.textContent = "正在停止，等待当前请求完成…";
          cancel();
        };
        let done = 0;
        for (const [bvid, name] of missing) {
          status.textContent = `正在解析 UID · ${++done}/${missing.size}`;
          await new Promise((resolve) => fetchView(bvid, (d) => {
            if (d?.owner?.mid) users.set(String(d.owner.mid), d.owner.name || name);
            else skipped++;
            if (CONFIG.blacklistCollab && Array.isArray(d?.staff)) {
              for (const s of d.staff) if (s?.mid) users.set(String(s.mid), s.name || "");
            }
            resolve();
          }, void 0, true));
          if (cancelled) return finish("已停止解析，未写入账号黑名单。");
        }
        if (!users.size) return finish("没有解析到 UID，未写入账号黑名单。");
        status.textContent = `准备拉黑 ${users.size} 位 UP 主…`;
        const task = doBlacklistMany(
          Array.from(users, ([uid, name]) => ({ uid, name })),
          (r) => {
            const msg = `${r.cancelled ? "已停止" : "批量拉黑完成"} · 已处理 ${r.done}/${r.total}，新增 ${r.added}，已在名单 ${r.already}，失败 ${r.failed.length}` + (skipped ? `，未识别 ${skipped} 项` : "");
            finish(msg);
            toast(msg, r.failed.length ? "warn" : "success");
            refreshPanelIfOpen();
          },
          (pg) => {
            status.textContent = `${pg.paused ? "风控暂停 " + pg.wait + "s" : "拉黑中"} · ${pg.done}/${pg.total}`;
          }
        );
        cancel = () => task.cancel();
      };
    }
  };

  // src/ui/panel/sections/reset.ts
  var resetSection = {
    tab: "health",
    render(host, ctx) {
      const tool = document.createElement("details");
      tool.className = "sec maintenance";
      tool.innerHTML = `<summary>清理与重置</summary>
      <div class="line-action"><div>清空拦截记录<small>清除累计计数与本次记录，保留所有规则。</small></div><button class="act ghost" id="bfb-clearcount">清空记录</button></div>
      <div class="line-action"><div>恢复默认设置<small>清空规则、订阅和统计，重置开关。</small></div><button class="act danger" id="bfb-reset">恢复默认</button></div>`;
      host.appendChild(tool);
      q(tool, "#bfb-clearcount").onclick = async () => {
        if (!await confirmModal("清空累计拦截次数和本次屏蔽记录？规则与规则体检数据会保留。", {
          title: "清空拦截记录",
          okText: "清空记录",
          danger: true
        })) return;
        CONFIG.blockedCount = 0;
        setSessionBlocked(0);
        blockedLog.length = 0;
        saveConfig();
        updateBadge();
        ctx.rerender();
        toast("已清空计数与本次记录");
      };
      q(tool, "#bfb-reset").onclick = () => {
        confirmModal("确定恢复默认配置？现有规则将全部清空，不可撤销。", { title: "恢复默认", okText: "恢复默认", danger: true }).then((ok) => {
          if (!ok) return;
          Object.assign(CONFIG, structuredClone(DEFAULT_CONFIG));
          saveConfig();
          updateBadge();
          rescanAfterRuleChange();
          ctx.rerender();
        });
      };
    }
  };

  // src/ui/panel/sections/health.ts
  function homeTools() {
    if (!isBilibiliHome()) return "";
    const tools = [];
    if (typeof unsafeWindow !== "undefined" && "bilibiliEvolved" in unsafeWindow || document.body?.matches(".remove-promotions-hide-container,.hideHomeCarousel-switch-full,.simplifyHome-switch-carousel")) {
      tools.push("Bilibili Evolved");
    }
    if (document.querySelector("style#defHome,.gz_shielding_button,.gz_def_shielding_button")) tools.push("哔哩哔哩屏蔽增强器");
    if (document.querySelector("#sponsorblock-document-script,#sponsorBlockPopupContainer,#sbCategoryColorStyle,.sbSegmentOverlay,.sbChatNotice,.sponsorBlockCategoryPill")) tools.push("空降助手");
    if (document.querySelector('style.stylus,style[id^="stylus-"]')) tools.push("Stylus");
    return tools.length ? "页面标记 · " + tools.join("、") + "。仅对本脚本命中且无法显示的卡片做隔离恢复。" : "";
  }
  var healthSection = {
    tab: "health",
    render(host) {
      const sec = document.createElement("div");
      sec.className = "sec";
      sec.innerHTML = `<h3>运行自检<button class="act ghost" id="bfb-health-refresh">刷新</button></h3>
      <div class="metrics"></div><div class="hint" id="bfb-review-summary"></div>
      <div class="hint" id="bfb-home-tools"></div><div id="bfb-health-warn" role="status"></div>
      <details class="help"><summary>接口与耗时详情</summary>
        <div class="stat" id="bfb-health-sum"></div>
        <div id="bfb-health-timing"></div>
      </details>`;
      host.appendChild(sec);
      const sumEl = q(sec, "#bfb-health-sum");
      const warnEl = q(sec, "#bfb-health-warn");
      const timeEl = q(sec, "#bfb-health-timing");
      const refresh = () => {
        q(sec, ".metrics").innerHTML = `<div>识别卡片<b>${health.cardsSeen}</b></div><div>首屏项目<b>${health.initialItems}</b></div><div>推荐请求<b>${health.feedMatched}</b></div>`;
        sumEl.textContent = healthSummary();
        for (const [id, text2] of [["#bfb-review-summary", homeReviewSummary()], ["#bfb-home-tools", homeTools()]]) {
          const el = q(sec, id);
          el.hidden = !text2;
          el.textContent = text2;
        }
        const t = timingReport();
        timeEl.innerHTML = t.length ? "<h4>耗时采样</h4>" + t.map((x) => `<div class="stat">${escapeHtml(x)}</div>`).join("") + '<div class="hint">「共」是累计，「峰」是单次最慢——卡顿看峰值，写放大看次数。关闭调试模式即清零。</div>' : "";
        const b = CONFIG.block;
        const likeWarn = likesDataWarning(b.minLikes > 0 || b.maxLikes > 0 || b.spamLikeRatio > 0);
        if (!CONFIG.enabled) {
          warnEl.textContent = "拦截已暂停";
          return;
        }
        const w = healthReport().concat(likeWarn && !CONFIG.apiFilters ? [likeWarn] : []);
        if (w.length) {
          warnEl.innerHTML = w.map((x) => `<div class="hint" data-state="error">${escapeHtml(x.replaceAll("**", ""))}</div>`).join("");
          return;
        }
        const notes = healthNotes();
        warnEl.innerHTML = notes.length ? notes.map((x) => `<div class="hint">${escapeHtml(x)}</div>`).join("") : '<div class="hint" data-state="success">当前未检测到过滤异常</div>';
      };
      q(sec, "#bfb-health-refresh").onclick = refresh;
      sec.addEventListener("bfb-show", refresh);
    }
  };

  // src/rulehealth.ts
  var OBSERVE_DAYS = 7;
  var DAY = 864e5;
  function ruleHealth() {
    const refs = enumerateRules();
    const stats = CONFIG.ruleStats || {};
    const byKey = new Map(refs.map((r) => [r.key, r]));
    const since = CONFIG.ruleStatsSince || 0;
    const days = since ? Math.floor((Date.now() - since) / DAY) : 0;
    const ready2 = !!since && days >= OBSERVE_DAYS;
    const hot = Object.keys(stats).map((key) => ({ key, n: stats[key], ref: byKey.get(key) || null })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
    const dead = [];
    const inactive = [];
    const disabled = [];
    for (const r of refs) {
      if (!r.own || stats[r.key]) continue;
      if (r.disabled) disabled.push(r);
      else if (!r.active) inactive.push(r);
      else if (ready2) dead.push(r);
    }
    return { days, ready: ready2, hot, dead, inactive, disabled };
  }
  function pruneRuleStats() {
    const stats = CONFIG.ruleStats;
    if (!stats) return 0;
    const live = new Set(enumerateRules().map((r) => r.key));
    let n = 0;
    for (const k of Object.keys(stats)) {
      if (!live.has(k)) {
        delete stats[k];
        n++;
      }
    }
    if (n) scheduleStatsSave();
    return n;
  }

  // src/ui/panel/sections/rule-health.ts
  var HOT_N = 5;
  var ruleHealthSection = {
    tab: "health",
    render(host, ctx) {
      const sec = document.createElement("div");
      sec.className = "sec";
      sec.innerHTML = `<h3>规则体检<button class="act ghost" id="bfb-rh-refresh">刷新</button></h3>
      <div class="stat" id="bfb-rh-since"></div>
      <div id="bfb-rh-hot"></div>
      <div id="bfb-rh-dead"></div>
      <div class="rh-list">
        <input type="search" placeholder="在未命中规则中搜索" aria-label="搜索未命中规则">
        <div class="rh-pages"></div><div class="rh-items"></div>
      </div>`;
      host.appendChild(sec);
      const sinceEl = q(sec, "#bfb-rh-since");
      const hotEl = q(sec, "#bfb-rh-hot");
      const deadEl = q(sec, "#bfb-rh-dead");
      const input = q(sec, "input");
      const list = q(sec, ".rh-items");
      const pages = pager(q(sec, ".rh-pages"), 8, () => drawRows());
      let dead = [];
      const render = () => {
        pruneRuleStats();
        const h = ruleHealth();
        sinceEl.textContent = h.days ? `已观察 ${h.days} 天，共 ${Object.keys(CONFIG.ruleStats || {}).length} 条规则有过命中` : "尚未积累命中数据（拦到第一个视频后开始统计）";
        const top = h.hot.slice(0, HOT_N);
        hotEl.innerHTML = top.length ? "<h4>命中最多的规则</h4>" + top.map((x) => `<div class="rh-bar"><span title="${escapeHtml(x.key)}">${escapeHtml(x.key)}</span><i><b style="width:${100 * x.n / top[0].n}%"></b></i><strong>${x.n.toLocaleString()}</strong></div>`).join("") : "";
        dead = h.dead;
        q(sec, ".rh-list").hidden = !h.ready || !dead.length;
        deadEl.innerHTML = "";
        if (h.disabled.length) {
          const n = document.createElement("div");
          n.className = "hint";
          n.textContent = `已停用 ${h.disabled.length} 条，可在对应名单中重新启用。`;
          deadEl.appendChild(n);
        }
        if (h.inactive.length) {
          const n = document.createElement("div");
          n.className = "hint";
          n.textContent = `精确过滤已关闭，${h.inactive.length} 条标签或简介规则不计入统计。`;
          deadEl.appendChild(n);
        }
        if (!h.ready) {
          const n = document.createElement("div");
          n.className = "hint";
          n.textContent = h.days ? `再观察 ${OBSERVE_DAYS - h.days} 天后可查看未命中规则。` : `观察满 ${OBSERVE_DAYS} 天后可查看未命中规则。`;
          deadEl.appendChild(n);
          return;
        }
        if (!h.dead.length) {
          const n = document.createElement("div");
          n.className = "hint";
          n.dataset.state = "success";
          n.textContent = "观察期间，已启用的规则都曾命中过。";
          deadEl.appendChild(n);
          return;
        }
        const title = document.createElement("h4");
        title.textContent = `未命中规则 · ${dead.length} 条`;
        deadEl.appendChild(title);
        drawRows();
      };
      const drawRows = () => {
        const kw = input.value.trim().toLowerCase();
        const filtered = kw ? dead.filter((r) => (r.dim + " " + r.line).toLowerCase().includes(kw)) : dead;
        list.replaceChildren();
        if (!filtered.length) list.textContent = "没有匹配的规则";
        pages.slice(filtered).forEach((r) => {
          const row = document.createElement("div");
          row.className = "log-row";
          const tx = document.createElement("span");
          tx.className = "log-tx";
          tx.innerHTML = `<span class="log-rs">[${escapeHtml(r.dim)}]</span> ${escapeHtml(r.line)}`;
          tx.title = r.line;
          row.appendChild(tx);
          const off = document.createElement("button");
          off.className = "log-pass";
          off.textContent = "停用";
          off.title = "暂时停用这条规则（保留在名单里，随时可在对应名单里重新启用）";
          off.onclick = () => {
            toggleRuleDisabled("block." + r.field, r.line);
            ctx.invalidateLists();
            toast(`已停用规则：${r.line}（在「${r.dim}」名单里可重新启用）`);
            render();
          };
          row.appendChild(off);
          const del = document.createElement("button");
          del.className = "log-blk";
          del.textContent = "删除";
          del.title = "从名单中删除这条规则";
          del.onclick = () => {
            confirmModal(`将从「${r.dim}」名单中删除这条规则：
${r.line}`, {
              title: "删除规则",
              okText: "删除",
              danger: true
            }).then((ok) => {
              if (!ok) return;
              const arr = CONFIG.block[r.field];
              const at = arr.indexOf(r.line);
              removeFromList(arr, r.line);
              ctx.invalidateLists();
              toast(`已删除规则：${r.line}`, "info", {
                label: "撤销",
                onClick: () => {
                  restoreToList(arr, r.line, at);
                  ctx.invalidateLists();
                  render();
                }
              });
              render();
            });
          };
          row.appendChild(del);
          list.appendChild(row);
        });
      };
      input.oninput = () => {
        pages.reset();
        drawRows();
      };
      q(sec, "#bfb-rh-refresh").onclick = render;
      sec.addEventListener("bfb-show", render);
    }
  };

  // src/ui/panel/sections/log.ts
  var logSection = {
    tab: "log",
    render(host, ctx) {
      const logSec = document.createElement("div");
      logSec.className = "sec";
      logSec.innerHTML = `
      <div class="metrics">
        <div>本次拦截<b id="bfb-foot-session"></b></div>
        <div>累计拦截<b id="bfb-foot-total"></b></div>
        <div>保留记录<b id="bfb-log-count"></b></div>
      </div>
      <div class="stat" id="bfb-log-tally"></div>
      <a class="manage" id="bfb-manage" href="${BLACKLIST_MANAGE_URL}" target="_blank" rel="noopener noreferrer">管理 B 站账号黑名单 ↗</a>`;
      host.appendChild(logSec);
      const rows = document.createElement("div");
      rows.className = "sec";
      rows.innerHTML = `<h3>最近记录</h3>
      <input id="bfb-log-search" type="search" aria-label="搜索屏蔽记录" placeholder="搜索标题、UP 主、UID、BV 号或命中原因">
      <div class="log-pages"></div><div id="bfb-log-list"></div>`;
      host.appendChild(rows);
      const logList = q(rows, "#bfb-log-list");
      const search = q(rows, "#bfb-log-search");
      const pages = pager(q(rows, ".log-pages"), 10, () => refreshLog());
      const logCount = q(logSec, "#bfb-log-count");
      const logTally = q(logSec, "#bfb-log-tally");
      const footTotal = q(logSec, "#bfb-foot-total");
      const footSession = q(logSec, "#bfb-foot-session");
      const refreshLog = () => {
        logCount.textContent = String(blockedLog.length);
        const tally = tallyLog();
        logTally.innerHTML = Object.entries(tally).sort((a, b) => b[1] - a[1]).map(([name, n]) => `<span>${escapeHtml(name)} <b>${n}</b></span>`).join("");
        footTotal.textContent = CONFIG.blockedCount.toLocaleString();
        footSession.textContent = sessionBlocked.toLocaleString();
        const query = search.value.trim().toLowerCase();
        const filtered = query ? blockedLog.filter((b) => [b.title, b.up, b.uid, b.bvid, b.reason].some((x) => String(x).toLowerCase().includes(query))) : blockedLog;
        logList.replaceChildren();
        const entries3 = pages.slice(filtered);
        if (!entries3.length) {
          logList.innerHTML = query ? '<div class="empty">没有匹配的记录</div>' : '<div class="empty">本页暂无屏蔽记录</div>';
          return;
        }
        const blacklisted = new Set(ruleLines(CONFIG.block.uids));
        entries3.forEach((b) => {
          const row = document.createElement("div");
          row.className = "log-row";
          const tx = document.createElement("span");
          tx.className = "log-tx";
          const desc = b.title || (b.link ? b.link.replace(/^https?:\/\//, "").slice(0, 48) : "") || b.bvid || (b.uid ? "UID " + b.uid : "") || "(无可辨识信息)";
          const srcTag = b.src === "BL" ? "拉黑" : b.src === "NET" ? "数据过滤" : b.src === "CMT" ? "评论" : "页面过滤";
          const safeHttp = (u) => u && /^https?:\/\//i.test(u) ? u : "";
          const upHref = b.uid ? "https://space.bilibili.com/" + encodeURIComponent(b.uid) : "";
          const vidHref = b.bvid ? "https://www.bilibili.com/video/" + encodeURIComponent(b.bvid) : safeHttp(b.link);
          const A = (href, inner) => `<a class="log-link" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${inner}</a>`;
          const upHtml = b.up ? (upHref ? A(upHref, "<b>" + escapeHtml(b.up) + "</b>") : "<b>" + escapeHtml(b.up) + "</b>") + " · " : "";
          const descHtml = vidHref ? A(vidHref, escapeHtml(desc)) : escapeHtml(desc);
          tx.innerHTML = `<div>${upHtml}${descHtml}</div><small><span class="log-src">${srcTag}</span> ${escapeHtml(b.reason)}</small>`;
          tx.title = (b.up ? b.up + " · " : "") + (b.title || desc) + (b.bvid ? "  ·  " + b.bvid : "") + (b.uid ? "  ·  UID " + b.uid : "") + (b.link ? "\n" + b.link : "");
          row.appendChild(tx);
          const actions = document.createElement("div");
          actions.className = "row-actions";
          row.appendChild(actions);
          if (b.src !== "CMT" && (b.up || b.uid)) {
            const pass = document.createElement("button");
            pass.className = "log-pass";
            pass.textContent = "放行";
            pass.title = "误伤了？把该 UP 加入白名单（永不屏蔽）。DOM 隐藏的会立即恢复，网络拦截删除的刷新后恢复。";
            pass.onclick = () => {
              if (b.uid) addToList(CONFIG.allow.uids, b.uid);
              else addToList(CONFIG.allow.upNames, b.up);
              toast(`已放行并加入白名单：${b.up || "UID " + b.uid}`);
              ctx.invalidateLists();
              refreshLog();
            };
            actions.appendChild(pass);
          }
          const isBlacklisted = b.uid && blacklisted.has(String(b.uid));
          const loc = b.src === "BL" && isBlacklisted ? null : locateRule(b.reason);
          if (loc) {
            const del = document.createElement("button");
            del.className = "log-pass";
            del.textContent = "删规则";
            del.title = `这条是被规则「${loc.line}」拦下的。删掉它（刷新后此类视频恢复推荐）。`;
            del.onclick = () => {
              confirmModal(`删除规则「${loc.line}」？此后它不再屏蔽任何视频。`, { title: "删除规则", okText: "删除", danger: true }).then((ok) => {
                if (!ok) return;
                const arr = CONFIG.block[loc.field];
                const at = arr.indexOf(loc.line);
                removeFromList(arr, loc.line);
                toast(`已删除规则：${loc.line}`, "info", {
                  label: "撤销",
                  onClick: () => {
                    restoreToList(arr, loc.line, at);
                    ctx.invalidateLists();
                    refreshLog();
                  }
                });
                ctx.invalidateLists();
                refreshLog();
              });
            };
            actions.appendChild(del);
          } else if (b.reason.indexOf(":") > 0 && REASON_RULE_FIELD[b.reason.slice(0, b.reason.indexOf(":"))]) {
            const hint = document.createElement("span");
            hint.className = "log-src";
            hint.textContent = "订阅";
            hint.title = "这条规则来自已启用的订阅，不在你自己的名单里。要停用它请到「规则与订阅」。";
            actions.appendChild(hint);
          }
          if (b.src === "BL" && isBlacklisted) {
            const undo = document.createElement("button");
            undo.className = "log-undo";
            undo.textContent = "撤销拉黑";
            undo.title = "撤销拉黑：账号侧移出黑名单 + 本地恢复（刷新后该 UP 恢复推荐）";
            undo.onclick = () => {
              confirmModal(`撤销拉黑「${b.up || "UID " + b.uid}」？将移出账号黑名单，刷新后恢复推荐。`, { title: "撤销拉黑", okText: "撤销" }).then((ok) => {
                if (!ok) return;
                undo.disabled = true;
                undo.textContent = "…";
                unblockUp(String(b.uid), b.up, () => {
                  ctx.invalidateLists();
                  refreshLog();
                });
              });
            };
            actions.appendChild(undo);
          } else if (b.src !== "CMT" && (b.up || b.uid || b.bvid)) {
            const blk = document.createElement("button");
            blk.className = "log-blk";
            blk.textContent = "拉黑";
            blk.title = "拉黑该 UP（同步账号黑名单）";
            blk.onclick = () => {
              confirmModal(`确定拉黑「${b.up || (b.uid ? "UID " + b.uid : b.bvid)}」并写入账号黑名单？
刷新后不再推荐、不可一键撤销（可在此处「撤销」恢复）。`, {
                title: "拉黑确认",
                okText: "拉黑",
                danger: true
              }).then((ok) => {
                if (!ok) return;
                blk.disabled = true;
                blk.textContent = "…";
                blacklistUp({ up: b.up, uid: b.uid, bvid: b.bvid }, () => {
                  ctx.invalidateLists();
                  refreshLog();
                });
              });
            };
            actions.appendChild(blk);
          }
          logList.appendChild(row);
        });
      };
      search.oninput = () => {
        pages.reset();
        refreshLog();
      };
      ctx.setStatsRefresh(refreshLog);
    }
  };

  // src/ui/panel/update.ts
  function remoteVersion(text2) {
    const head = /^\s*\/\/ ==UserScript==\r?\n([\s\S]*?)\r?\n\/\/ ==\/UserScript==(?:\r?\n|$)/.exec(text2.slice(0, 8192))?.[1];
    const version2 = head?.match(/^\/\/\s+@version[ \t]+(\d+(?:\.\d+){1,3})[ \t]*\r?$/m)?.[1];
    if (!version2 || head?.match(/^\/\/\s+@name[ \t]+(\S+)/m)?.[1] !== scriptName || head?.match(/^\/\/\s+@namespace[ \t]+(\S+)/m)?.[1] !== "https://github.com/MX703DR/biliHF-fork") {
      throw new Error("未读到本脚本的有效版本信息");
    }
    return version2;
  }
  var pending2;
  function checkForUpdate() {
    if (pending2) return pending2;
    pending2 = new Promise((resolve, reject) => {
      const fail = () => reject(new Error("无法访问 GitHub，请检查网络或油猴域名权限"));
      const sent = gmRequest({
        method: "GET",
        url: updateURL,
        headers: { Range: "bytes=0-8191" },
        timeout: 12e3,
        anonymous: true,
        nocache: true,
        onload: (r) => {
          if (r.status !== 200 && r.status !== 206) return reject(new Error(`更新源返回 HTTP ${r.status}`));
          try {
            resolve(remoteVersion(r.responseText));
          } catch (e) {
            reject(e);
          }
        },
        ontimeout: () => reject(new Error("检查超时，请稍后重试")),
        onerror: fail,
        onabort: fail
      });
      if (!sent) fail();
    }).finally(() => {
      pending2 = void 0;
    });
    return pending2;
  }
  function bindUpdate(button) {
    let available = false;
    const show = (state, label, title) => {
      button.dataset.state = state;
      button.textContent = label;
      button.title = title;
    };
    button.onclick = async () => {
      if (button.disabled) return;
      if (available) {
        const link = document.createElement("a");
        link.href = updateURL;
        link.target = "_self";
        link.rel = "noreferrer";
        link.click();
        return;
      }
      button.disabled = true;
      show("pending", "检查中…", "正在读取版本信息");
      try {
        const latest = await checkForUpdate();
        available = cmpVer(latest, VERSION) > 0;
        if (available) show("available", `更新 v${latest}`, `在油猴中确认更新到 v${latest}`);
        else show("success", "已是最新", `更新源 v${latest}，点击重新检查`);
      } catch (e) {
        show("error", "重新检查", e instanceof Error ? e.message : "检查失败，请稍后重试");
      } finally {
        button.disabled = false;
      }
    };
  }

  // src/ui/panel/navigation.ts
  var FILTER_PAGES = [
    { id: "base", name: "常规设置", label: "常规" },
    { id: "black", name: "视频黑名单", label: "黑名单", tip: "命中任一规则即屏蔽，支持关键词和 /正则表达式/。" },
    { id: "allow", name: "视频白名单", label: "白名单", tip: "白名单优先于视频屏蔽规则。" },
    { id: "api", name: "进阶过滤", label: "进阶", tip: "默认只使用页面数据和本地缓存。" },
    { id: "comment", name: "评论过滤", label: "评论", tip: "视频和动态下的评论使用独立名单。" }
  ];
  var TOOL_PAGES = [
    { id: "backup", name: "本地备份", label: "备份" },
    { id: "cloud", name: "云端同步", label: "云同步" },
    { id: "library", name: "规则与订阅", label: "规则库" },
    { id: "batch", name: "批量处理", label: "批量", tip: "本地屏蔽仅影响脚本。拉黑会修改 B 站账号黑名单。" },
    { id: "log", name: "屏蔽记录", label: "记录" },
    { id: "health", name: "运行诊断", label: "诊断" }
  ];
  var PAGES = [...FILTER_PAGES, ...TOOL_PAGES];
  var index = {
    base: [
      ["enabled", "启用拦截", "开关 暂停"],
      ["review", "审查模式", "标记 恢复视频"],
      ["ad", "广告与推广卡片"],
      ["live", "直播推荐"],
      ["hotsearch", "搜索框热搜词"],
      ["rclick", "右键菜单"],
      ["invert-shift-rclick", "反转 Shift + 右键", "原生菜单"],
      ["hoverbtn", "悬停快捷按钮"],
      ["lock-badge", "锁定悬浮按钮", "拖动 右下角"],
      ["collab", "联合投稿拉黑合作者"],
      ["fuzzy", "模糊匹配"],
      ["trad", "简繁归一", "繁体"],
      ["notifications", "页面通知", "消息 弹窗"],
      ["risk-notifications", "风控提醒"],
      ["debug", "调试模式", "耗时 控制台"]
    ],
    black: [["block-keywords", "视频关键词", "标题 正则"], ["block-up", "UP 主", "昵称 名字 UID"], ["block-bvids", "视频 BV 号"], ["block-partitions", "视频分区"]],
    allow: [["allow-keywords", "关键词"], ["allow-upNames", "UP 主名"], ["allow-uids", "UID"]],
    api: [
      ["minviews", "播放量范围", "数值阈值"],
      ["minlikes", "点赞数范围"],
      ["dmin", "时长范围", "秒"],
      ["spamratio", "营销号识别", "点赞率"],
      ["boost", "首页推荐数量", "信息流加载"],
      ["api", "精确过滤", "缓存"],
      ["charging", "充电专属"],
      ["metadata-network", "联网补充数据", "取数 请求"],
      ["block-tags", "视频标签"],
      ["block-dualTags", "组合标签"],
      ["block-upBio", "UP 简介关键词"]
    ],
    comment: [
      ["cmt", "启用评论过滤"],
      ["cmt-level", "评论等级"],
      ["cmt-noface", "默认头像与会员"],
      ["cmt-bot", "AI 机器人及召唤"],
      ["cmt-reply-blocked", "回复已屏蔽用户", "楼中楼"],
      ["cmt-ad", "带货及导流广告"],
      ["cmt-callonly", "只含 @ 的评论"],
      ["cmt-emoji", "纯表情评论"],
      ["cmt-collapse", "折叠评论"],
      ["cmt-up", "评论白名单", "置顶 UP 主 自己 @我"],
      ["cmt-keywords", "评论关键词"],
      ["cmt-users", "评论用户名黑名单"],
      ["cmt-userkw", "用户名关键词"]
    ],
    library: [["presets", "预置规则库", "预设"], ["sub-url", "规则订阅", "URL 自动更新"], ["re-pat", "正则测试器"]],
    batch: [["list-input", "批量导入名单", "UID UP 主 文件 URL"], ["list-account", "从账号黑名单导回"], ["batch-block", "批量拉黑当前页 UP 主"]],
    backup: [["export", "配置导入与导出", "JSON 文件 迁移 分享 订阅名单"], ["bk-list", "自动备份与恢复", "回滚 历史 快照"]],
    cloud: [["wd-url", "WebDAV 备份与恢复", "仓库 连接 地址 用户名 密钥 密码 坚果云"], ["wd-piliplus-path", "PiliPlus 屏蔽名单", "合并 UID 路径 同步 设备 独立登录 WebDAV"]],
    log: [["log-search", "查找屏蔽记录", "日志 误伤 放行 撤销"], ["manage", "B 站账号黑名单", "官方 取消拉黑"]],
    health: [["health-refresh", "运行自检", "诊断 接口 耗时"], ["rh-refresh", "规则体检", "未命中 停用"], ["clearcount", "清空计数与记录"], ["reset", "恢复默认设置", "重置 清空规则"]]
  };
  function normalize(s) {
    return s.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
  }
  function findSettings(query) {
    const words = query.trim().split(/\s+/).map(normalize);
    if (!words[0]) return [];
    return PAGES.flatMap((page) => {
      const hits = index[page.id].filter(([, title, aliases]) => {
        const value = normalize(page.name + page.label + title + (aliases || ""));
        return words.every((w) => value.includes(w));
      });
      return hits.map(([target, title]) => ({ page: page.id, target: "bfb-" + target, title }));
    });
  }

  // src/ui/panel/index.ts
  var SECTIONS = [
    baseSection,
    blackListsSection,
    advancedSection,
    apiListsSection,
    commentSection,
    allowListsSection,
    presetsSection,
    subscriptionsSection,
    regexTesterSection,
    nameListSection,
    batchBlockSection,
    ioSection,
    backupsSection,
    webdavSection,
    logSection,
    healthSection,
    ruleHealthSection,
    resetSection
  ];
  var activeTab = "base";
  var lastFocus = null;
  var panel;
  var navigate;
  var reload;
  function buildPanel() {
    const p = document.createElement("div");
    p.id = "bfb-panel";
    p.tabIndex = -1;
    p.setAttribute("role", "dialog");
    p.setAttribute("aria-label", scriptName + " 设置");
    p.innerHTML = `
    <div class="bfb-header">
      <div class="bfb-heading">
        <span class="brand-icon">${icon("shield", 21)}</span>
        <div class="brand">${scriptName}<small><span class="version"></span><span class="page-context"></span></small></div>
        <button class="icon-btn search-toggle" title="搜索设置 (Ctrl+F)" aria-label="搜索设置" aria-controls="bfb-search">${icon("search", 18)}</button>
        <button id="bfb-check-update" type="button" aria-live="polite">检查更新</button>
      </div>
      <div class="bfb-finder" id="bfb-search" hidden>
        <label>${icon("search", 16)}<input type="search" placeholder="搜索设置，如右键、WebDAV" aria-label="搜索设置" autocomplete="off"></label>
        <button class="cancel-search">取消</button>
      </div>
      <button class="icon-btn x" aria-label="关闭设置面板" title="关闭 (Esc)">${icon("close", 20)}</button>
    </div>
    <nav class="tabs" aria-label="设置分类"></nav>
    <nav class="tool-tabs" id="bfb-tools" aria-label="工具分类" hidden></nav>
    <div class="bfb-content" tabindex="-1">
      <p class="page-tip" role="status"></p>
      <div class="bfb-results" hidden></div>
    </div>`;
    q(p, ".version").textContent = "v" + VERSION;
    bindUpdate(q(p, "#bfb-check-update"));
    q(p, ".x").onclick = closePanel;
    const tabs = q(p, ".tabs");
    const tools = q(p, ".tool-tabs");
    const heading = q(p, ".bfb-heading");
    const finder = q(p, ".bfb-finder");
    const toggle = q(p, ".search-toggle");
    const input = q(finder, "input");
    const cancel = q(finder, "button");
    const content = q(p, ".bfb-content");
    const results = q(p, ".bfb-results");
    const tip = q(content, ".page-tip");
    const context = q(heading, ".page-context");
    const groups = {};
    const scroll = /* @__PURE__ */ new Map();
    const ctx = {
      panel: p,
      groups,
      rerender: () => reload(),
      invalidateLists: () => {
        for (const id of ["black", "allow", "api", "comment"]) {
          if (activeTab !== id) groups[id].replaceChildren();
        }
      },
      refreshStats: runStatsRefresh,
      setStatsRefresh
    };
    let lastTool = TOOL_PAGES[0].id;
    function addTab(row, label, title, onClick) {
      const button = document.createElement("button");
      button.className = "tab";
      button.textContent = label;
      button.title = title;
      button.setAttribute("aria-label", title);
      button.onclick = onClick;
      row.appendChild(button);
      return button;
    }
    for (const page of PAGES) {
      const row = FILTER_PAGES.some((t) => t.id === page.id) ? tabs : tools;
      const button = addTab(row, page.label, page.name, () => navigate(page.id));
      button.dataset.page = page.id;
      const group = document.createElement("div");
      group.className = "bfb-group";
      group.setAttribute("aria-label", page.name);
      group.setAttribute("role", "region");
      group.dataset.page = page.id;
      groups[page.id] = group;
      content.appendChild(group);
    }
    const toolsTab = addTab(tabs, "工具", "工具", () => navigate(lastTool));
    toolsTab.setAttribute("aria-controls", tools.id);
    const pageTabs = p.querySelectorAll(".tab[data-page]");
    for (const row of [tabs, tools]) {
      const buttons = Array.from(row.querySelectorAll("button"));
      row.onkeydown = (e) => {
        const i = buttons.indexOf(e.target);
        if (i < 0 || !["ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key)) return;
        e.preventDefault();
        const next = e.key === "Home" ? 0 : e.key === "End" ? buttons.length - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + buttons.length) % buttons.length;
        buttons[next].focus({ preventScroll: true });
        buttons[next].click();
      };
    }
    function rememberScroll() {
      if (results.hidden && groups[activeTab].classList.contains("active")) scroll.set(activeTab, content.scrollTop);
    }
    navigate = (id, target) => {
      rememberScroll();
      activeTab = id;
      const page = PAGES.find((item) => item.id === id);
      const group = groups[id];
      if (!group.childElementCount) {
        for (const section of SECTIONS) if (section.tab === id) section.render(group, ctx);
      }
      const inTools = TOOL_PAGES.some((item) => item.id === id);
      if (inTools) lastTool = id;
      tabs.hidden = false;
      tools.hidden = !inTools;
      toolsTab.classList.toggle("active", inTools);
      toolsTab.setAttribute("aria-expanded", String(inTools));
      for (const tab of pageTabs) {
        const current2 = tab.dataset.page === id;
        tab.classList.toggle("active", current2);
        if (current2) tab.setAttribute("aria-current", "page");
        else tab.removeAttribute("aria-current");
      }
      context.textContent = pageType();
      tip.textContent = "tip" in page ? page.tip : "";
      input.value = "";
      heading.hidden = false;
      finder.hidden = results.hidden = true;
      results.replaceChildren();
      for (const g of Object.values(groups)) g.classList.toggle("active", g === group);
      if (id === "log") runStatsRefresh();
      if (id === "health") for (const child of group.children) child.dispatchEvent(new Event("bfb-show"));
      content.scrollTop = scroll.get(id) || 0;
      if (target) {
        const el = group.querySelector("#" + target);
        if (!el) return;
        const card = el.closest(".sec") || el;
        const head = card.querySelector('.field-head[aria-expanded="false"]');
        head?.click();
        for (let node = el.parentElement; node && node !== group; node = node.parentElement) {
          if (node instanceof HTMLDetailsElement) node.open = true;
        }
        const focusable = el.matches("input,select,textarea") ? el : el.querySelector("input,textarea");
        (focusable?.matches(":enabled") ? focusable : content).focus({ preventScroll: true });
        const anchor = el.closest(".switch") || el;
        const rect = anchor.getBoundingClientRect();
        content.scrollTop += rect.top - content.getBoundingClientRect().top - Math.max(14, (content.clientHeight - rect.height) / 2);
        anchor.classList.add("found");
        setTimeout(() => anchor.classList.remove("found"), 1500);
      }
    };
    function openSearch() {
      heading.hidden = true;
      finder.hidden = false;
      input.focus({ preventScroll: true });
      input.select();
    }
    function search() {
      if (!input.value.trim()) {
        if (!groups[activeTab].classList.contains("active")) {
          navigate(activeTab);
          openSearch();
        }
        return;
      }
      rememberScroll();
      const matches = findSettings(input.value);
      tabs.hidden = tools.hidden = true;
      groups[activeTab].classList.remove("active");
      results.hidden = !matches.length;
      tip.textContent = matches.length ? `找到 ${matches.length} 项设置` : "没有找到设置。试试“右键”、“备份”或“关键词”。";
      results.replaceChildren();
      for (const hit of matches) {
        const button = document.createElement("button");
        button.innerHTML = `${icon(hit.page)}<span></span><small></small>${icon("chevron", 15)}`;
        q(button, "span").textContent = hit.title;
        q(button, "small").textContent = PAGES.find((t) => t.id === hit.page).name;
        button.onclick = () => navigate(hit.page, hit.target);
        results.appendChild(button);
      }
      content.scrollTop = 0;
    }
    toggle.onclick = openSearch;
    cancel.onclick = () => {
      navigate(activeTab);
      toggle.focus({ preventScroll: true });
    };
    input.oninput = search;
    input.onkeydown = (e) => {
      if (e.isComposing) return;
      const first = results.querySelector("button");
      if (e.key === "Enter") {
        e.preventDefault();
        first?.click();
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        first?.focus();
      }
    };
    reload = () => {
      rememberScroll();
      setStatsRefresh(null);
      for (const [id, group] of Object.entries(groups)) {
        group.classList.remove("active");
        if (id === "batch" || id === "cloud" && group.querySelector('[data-pending],[aria-busy="true"]')) continue;
        group.replaceChildren();
      }
      if (input.value.trim()) search();
      else navigate(activeTab);
    };
    for (const ev of ["keydown", "keypress", "keyup", "input"]) p.addEventListener(ev, (e) => e.stopPropagation());
    document.addEventListener("keydown", (e) => {
      if (!p.classList.contains("open") || document.querySelector(".bfb-modal-back") || e.isComposing) return;
      if (e.key === "Escape" && !e.defaultPrevented) {
        e.stopPropagation();
        if (!finder.hidden) {
          e.preventDefault();
          cancel.click();
        } else closePanel();
      } else if (p.contains(document.activeElement) && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        openSearch();
      }
    }, true);
    document.body.appendChild(p);
    return p;
  }
  function openPanel2(page) {
    const p = panel ||= buildPanel();
    if (!p.classList.contains("open")) {
      lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      if (page && typeof page === "string") activeTab = page;
      reload();
      p.classList.add("open");
      p.focus({ preventScroll: true });
    } else if (page && typeof page === "string") navigate(page);
  }
  function closePanel() {
    const search = panel?.querySelector(".bfb-finder input");
    if (search) search.value = "";
    for (const password of panel?.querySelectorAll("input[type=password]") || []) {
      if (password.value) {
        password.value = "";
        password.dispatchEvent(new Event("input"));
      }
    }
    panel?.classList.remove("open");
    lastFocus?.focus({ preventScroll: true });
    lastFocus = null;
  }
  function refreshPanelIfOpen2() {
    if (panel?.classList.contains("open")) reload();
  }
  function refreshStatsIfOpen() {
    if (activeTab === "log" && hasStatsRefresh() && panel?.classList.contains("open")) runStatsRefresh();
  }

  // src/main.ts
  (function() {
    "use strict";
    configureCardDetect(() => ({ detectAd: CONFIG.hideAd }));
    setTimingEnabled(CONFIG.debug);
    setPanelHooks({
      refreshPanelIfOpen: () => refreshPanelIfOpen2(),
      openPanel: openPanel2
    });
    setStatsListener(() => {
      if (document.body) updateBadge();
      refreshStatsIfOpen();
    });
    setRulesChangedHandler(() => rescanAfterRuleChange());
    setConfigNotifier((msg) => {
      logErr("配置告警", msg);
      if (document.body) toast(msg, "warn", void 0, 12e3);
    });
    installConfigSync(() => {
      rescanAfterRuleChange();
      if (document.body) updateBadge();
      const ae = document.activeElement;
      const typing = !!(ae && ae.closest("#bfb-panel") && ae.matches("input, textarea, select"));
      if (!typing) refreshPanelIfOpen2();
      toast("⚙ 配置已在另一个标签页更新，本页已同步");
    });
    function installShadowHook() {
      const orig = Element.prototype.attachShadow;
      if (orig.__bfb) return;
      const wrapped = function(init) {
        const root = orig.call(this, init);
        try {
          addShadowRoot(root);
          if (isCommentTag(this.tagName)) scheduleCommentScan();
        } catch (e) {
          logErr("attachShadow.hook", e);
        }
        return root;
      };
      wrapped.__bfb = true;
      try {
        Element.prototype.attachShadow = wrapped;
      } catch (e) {
        logErr("installShadowHook", e);
      }
    }
    function start() {
      console.log(
        `%c[${scriptName}]%c v${VERSION} 已启动 | 页面:${pageType()} | 拦截:${CONFIG.enabled ? "开" : "关"}${CONFIG.debug ? " | 调试" : ""}`,
        BADGE + ";font-weight:bold",
        "color:#fb7299"
      );
      if (configRescue.corrupted) {
        logErr("配置存档损坏", `已回落到默认配置；原始内容存于 GM 存储键 ${configRescue.backupKey}，原文见下一行`);
        logErr("配置存档损坏（原始内容）", configRescue.raw);
        toast("⚠ 配置存档损坏，设置已回到默认值。原内容已备份（详见控制台），请勿急着重设规则", "error");
      }
      updateBadge();
      if (CONFIG.enabled && CONFIG.rightClickBlock) getOverlayRoot();
      applyHotSearchStyle();
      harvestShadowRoots(document);
      scanAll();
      scanComments();
      refreshSubscriptions(false);
      document.addEventListener("contextmenu", safe("onContextMenu", onContextMenu), true);
      document.addEventListener("selectionchange", safe("onMenuSelectionChange", onMenuSelectionChange));
      document.addEventListener("mouseover", safe("onCardHover", onCardHover), true);
      document.addEventListener("scroll", safe("hideHoverBtn", hideHoverBtn), true);
      document.addEventListener("click", safe("closeCtxMenu", closeCtxMenu), true);
      document.addEventListener("scroll", safe("closeCtxMenu", (e) => {
        if (!(e.target instanceof Element && e.target.closest("#bfb-ctxmenu"))) closeCtxMenu();
      }), true);
      document.addEventListener("keydown", safe("onMenuKeyDown", onMenuKeyDown), true);
      setTimeout(() => {
        markHealthReady();
        updateBadge();
        if (!CONFIG.enabled) return;
        for (const w of healthReport()) logErr("运行自检", w);
        if (sessionBlocked <= 0) return;
        const top = Object.entries(tallyLog()).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k}×${v}`).join("、");
        toast(`🛡 本次加载已拦截 ${sessionBlocked} 个：${top}（点右下角🛡看明细 / 放行）`);
      }, STARTUP_SUMMARY_MS);
      if (!CONFIG.onboarded) {
        CONFIG.onboarded = true;
        saveConfig();
        toast("已启用拦截，可从预置规则库添加规则。", "success", { label: "去挑选", onClick: () => openPanel2("library") }, 15e3);
      }
      GM_registerMenuCommand("打开设置面板", () => openPanel2());
      GM_registerMenuCommand("暂停/启用拦截", () => {
        CONFIG.enabled = !CONFIG.enabled;
        saveConfig();
        updateBadge();
        rescanAfterRuleChange();
      });
      GM_registerMenuCommand("打开官方黑名单管理页", () => window.open(BLACKLIST_MANAGE_URL, "_blank"));
    }
    installHomeGrid();
    installInitialStateHooks(scanAll);
    installNetworkHooks();
    installHomeRefresh();
    installShadowHook();
    startScanner();
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", start);
    } else {
      start();
    }
  })();
})();
