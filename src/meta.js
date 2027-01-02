// UserScript 元数据（构建产物的头部）。版本号单一来源在此处维护。
// scripts/build.mjs 会把 banner 原样 prepend 到打包产物 biliHoyoFairy.user.js。
export const version = '1.5.0';
export const scriptName = 'biliHF-fork';
// 已安装的脚本使用这个更新地址，改显示名时保留入口文件名。
export const updateURL = 'https://raw.githubusercontent.com/MX703DR/biliHF-fork/main/biliHoyoFairy.user.js';

// 固定服务逐项声明。用户自选的 WebDAV / 订阅域名需要 @connect * 才能由油猴逐域询问。
// 运行时代码也引用名称和版本。构建时只在文件开头写一份脚本头，移除未使用的模板。
export const banner = /* @__PURE__ */ makeBanner();
function makeBanner() {
  return `// ==UserScript==
// @name         ${scriptName}
// @name:zh-CN   ${scriptName}
// @name:en      ${scriptName}
// @namespace    https://github.com/MX703DR/biliHF-fork
// @version      ${version}
// @description  B站(bilibili/哔哩哔哩)推荐流净化与屏蔽脚本：屏蔽黑流量、引战视频、商业广告与不想看的 UP 主。支持按 标签/UP主/UID/关键词(可正则)/分区/时长/播放量/BV 精准过滤；覆盖首页/热门/排行榜/搜索/播放页/动态/评论区；白名单优先防误伤；右键一键屏蔽/拉黑(同步账号黑名单)；内置预置关键词库与规则订阅。
// @description:en  Clean up & block the bilibili recommendation feed: hide clickbait, flame-bait, ads and unwanted UP owners. Filter by tag/UP/UID/keyword(regex)/category/duration/views/BV across home, popular, ranking, search, video, dynamic pages and comments; whitelist priority; one-click block synced to the account blacklist; preset keyword library and rule subscriptions.
// @author       gendu-amd
// @match        https://www.bilibili.com/*
// @match        https://search.bilibili.com/*
// @match        https://t.bilibili.com/*
// @match        https://space.bilibili.com/*
// @updateURL    ${updateURL}
// @downloadURL  ${updateURL}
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
`;
}
