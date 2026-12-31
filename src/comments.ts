// 评论区过滤（读评论 Web Component 的 .__data，DOM 层隐藏/折叠）。
// B 站新版评论是 Web Component（bili-comment-thread-renderer=一级 / bili-comment-reply-renderer=二级），
// 数据挂在宿主元素的 .__data 上；靠 attachShadow 钩子把这些组件的 shadowRoot 收进 shadowRoots，再读 __data 判定。
// 全部字段访问走可选链，缺字段=不命中，绝不抛错。
import { CONFIG } from './config';
import { COMMENT_BOTS, COMMENT_AD_RE } from './constants';
import { lc, textHit } from './match/normalize';
import { M, ruleVersion } from './match/engine';
import { commentRoots, shadowRoots } from './shadow';
import { hideEl, showEl } from './hide';
import { recordBlock } from './stats';
import { log, safe } from './logging';
import { COMMENT_TAGS, isCommentTag } from './selectors';

// —— B 站挂在宿主上的数据（.__data）——
// 只声明我们真正读的字段，全部可选：这是别人家的结构，会随改版变，缺字段必须等价于「不命中」而不是抛错。
// 写出来的好处是「我们依赖了对方哪些字段」有一份可查的清单，改版排查时不用再翻实现。
interface CmtMember {
  mid?: string | number;
  uname?: string;
  avatar?: string;
  level_info?: { current_level?: number };
  vip?: { vipStatus?: number };
}
interface CmtContent {
  message?: string;
  members?: CmtMember[]; // 评论里 @ 到的人（用于「召唤 AI」判定）
}
export interface CmtData {
  rpid_str?: string;
  parent_str?: string;
  rpid?: string | number;
  parent?: string | number;
  mid?: string | number;
  member?: CmtMember;
  content?: CmtContent;
  reply_control?: { is_up_top?: boolean };
}

// 评论宿主元素上的附加字段，两类来源，集中声明在此，避免每个访问点各写一次 as any：
//   1) B 站组件挂的：__data / __upMid / __user（只读）
//   2) 本脚本挂的：__bfbCmt*（折叠占位条、已评估的规则版本、命中标记、用户手动展开标记）
export interface CommentHost extends HTMLElement {
  __data?: CmtData;
  __upMid?: string | number; // 视频 UP 的 mid（可能缺）
  __user?: { uname?: string }; // 当前登录用户（可能缺）
  __bfbCmtPh?: HTMLElement | null;
  __bfbCmtMk?: HTMLElement | null; // 审查模式的标记条
  __bfbCmtHit?: boolean;
  __bfbCmtExpanded?: boolean;
}

// Element → CommentHost 的收窄只发生在这两处（DOM 给我们的静态类型只到 Element/EventTarget）：
//   hostOf：shadowRoot.host，标签名随后由调用方查表确认
//   asCommentHost：标签名对得上就当评论宿主 —— 右键菜单等外部调用点用这个，不必自己拼断言
function hostOf(root: ShadowRoot): CommentHost {
  return root.host as CommentHost;
}
export function asCommentHost(el: Element | null | undefined): CommentHost | null {
  return el && el.tagName && isCommentTag(el.tagName) ? (el as CommentHost) : null;
}

// readCmt 的产物：从别人家的松散结构里抽出来的、本模块内部约定好的规整形状。
export interface CmtInfo {
  uname: string;
  mid: string | number | undefined;
  rpid: string | number | undefined;
  parentId: string | number | undefined;
  replyToUname: string;
  level: number | null;
  noface: boolean;
  message: string;
  members: CmtMember[];
  isUpTop: boolean;
  upMid: string | number | undefined;
  me: string | undefined;
}

// B 站楼中楼回复另一条楼中楼时，原始正文格式为“回复 @用户名 :正文”。
// 用户名允许包含空格，所以不能再用“不含空白”的旧正则；只取第一个中英文冒号前的最短内容。
function replyTargetFromMessage(message: unknown): string {
  const m = String(message || '').match(/^回复\s*@(.+?)\s*[:：]/u);
  return m ? m[1].trim() : '';
}

// 归一评论正文：去掉开头“回复 @x:”、去 @提及、去 [表情] 占位，便于关键词/空洞判定。
function cmtCleanMsg(msg: unknown, isSub: boolean): string {
  let s = (msg || '').toString();
  if (isSub) s = s.replace(/^回复\s*@.+?\s*[:：]/u, '');
  return s.replace(/@[^@\s]+/g, ' ').replace(/(\[[^[\]]+\])+/g, ' ').trim();
}
// 去表情后是否为空（纯表情/纯 @）
// 这里就是要按**码点**逐个剔除表情的组成部分（ZWJ、肤色/变体选择符、keycap），
// 组合出来的整串（如 👨‍👩‍👦）被拆成零件删掉正是想要的效果，故定点豁免该规则。
// eslint-disable-next-line no-misleading-character-class
const EMOJI_RE = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE00}-\u{FE0F}\u{1F1E6}-\u{1F1FF}\u200d\u{20E3}]/gu;

export function readCmt(host: CommentHost | null | undefined): CmtInfo {
  const d: CmtData = (host && host.__data) || {};
  return readCmtData(d, { upMid: host?.__upMid, me: host?.__user?.uname });
}

export function readCmtData(d: CmtData, context: { upMid?: string | number; me?: string } = {}): CmtInfo {
  const member: CmtMember = d.member || {};
  const content: CmtContent = d.content || {};
  const lv = member.level_info && member.level_info.current_level;
  const vipStatus = member.vip && member.vip.vipStatus;
  return {
    uname: ((member.uname || '') + '').trim(),
    mid: d.mid ?? member.mid,
    rpid: d.rpid_str || d.rpid,
    parentId: d.parent_str || d.parent,
    replyToUname: replyTargetFromMessage(content.message),
    level: typeof lv === 'number' ? lv : null,
    noface: (member.avatar || '').endsWith('noface.jpg') && (vipStatus === 0 || vipStatus == null),
    message: (content.message || '') + '',
    members: Array.isArray(content.members) ? content.members : [],
    isUpTop: !!(d.reply_control && d.reply_control.is_up_top),
    upMid: context.upMid,
    me: context.me,
  };
}

// 用结构化 parent rpid 补全直接回复的目标；父评论尚未加载时保留正文前缀解析出的后备值。
// 独立成纯函数，既让扫描热路径只做一次 Map 查询，也能锁住 B 站“直接回复无前缀”的关键行为。
export function resolveReplyTarget(c: CmtInfo, authors: ReadonlyMap<string, string> | null): string {
  const parentKey = c.parentId == null || String(c.parentId) === '0' ? '' : String(c.parentId);
  return (parentKey && authors && authors.get(parentKey)) || c.replyToUname;
}

// 返回命中原因或 null。白名单优先（UP/置顶/自己）。
// 导出的是本模块「判定」的那一半（纯函数，只依赖 CONFIG 与编译好的匹配器）——DOM 那一半没法在
// 无 jsdom 的测试环境里跑，判定这半必须能单独测，否则十几条评论规则等于没有回归保护。
export function matchComment(c: CmtInfo, isSub: boolean): string | null {
  const cc = CONFIG.comment;
  // —— 白名单 ——
  if (cc.allowUp && c.upMid != null && c.mid != null && String(c.mid) === String(c.upMid)) return null;
  if (cc.allowPin && !isSub && c.isUpTop) return null;
  if (cc.allowMe && c.me && (c.uname === c.me || c.message.includes('@' + c.me))) return null;
  // —— 黑名单 ——
  if (c.uname && M.cmtUserSet.has(lc(c.uname))) return '评论用户:' + c.uname;
  if (cc.hideRepliesToBlockedUsers && isSub && c.replyToUname && M.cmtUserSet.has(lc(c.replyToUname))) {
    return '回复已屏蔽用户:' + c.replyToUname;
  }
  if (c.uname && textHit(c.uname, M.cmtUserKw)) return '评论昵称词';
  const clean = cmtCleanMsg(c.message, isSub);
  if (textHit(clean, M.cmtKw)) return '评论关键词';
  if (cc.minLevel > 0 && c.level != null && c.level < cc.minLevel) return `评论等级<${cc.minLevel}`;
  if (cc.hideNoFace && c.noface) return '默认头像非会员';
  if (cc.hideBot && c.uname && COMMENT_BOTS.has(c.uname)) return 'AI机器人';
  if (cc.hideCallBot && c.members.some((m) => !!(m && m.uname && COMMENT_BOTS.has(m.uname)))) return '召唤AI';
  if (cc.hideAd && COMMENT_AD_RE.test(c.message)) return '带货评论';
  if (cc.hideCallOnly && c.message.replace(/@[^@\s]+/g, ' ').trim() === '') return '纯@评论';
  if (cc.hideEmojiOnly && clean.replace(EMOJI_RE, '').trim() === '') return '纯表情评论';
  return null;
}

// 折叠：把命中评论收成一行灰条，而非直接隐藏。占位条插在宿主前，宿主 display:none。
// 占位条处于评论组件的 shadowRoot 内，文档级 CSS 够不着，样式必须全内联。
//
// 灰条是**可来回切换**的：点开看一眼、觉得确实是垃圾、再点一下收回去，这是最自然的用法。
// 曾经的实现点一下就把灰条 remove 掉，于是展开之后页面上再没有可点的东西——只能刷新。
// 现在展开只改状态与文案，灰条始终在；__bfbCmtExpanded 只用来挡**自动**重扫（规则没变就别
// 把用户特意展开的东西又折回去），不再兼任「永久展开」的开关。
function renderPlaceholder(ph: HTMLElement, host: CommentHost, reason: string) {
  const expanded = !!host.__bfbCmtExpanded;
  const txt = ph.querySelector('.bfb-ph-txt');
  const act = ph.querySelector('.bfb-ph-act');
  if (txt) txt.textContent = (expanded ? '已展开 · 命中：' : '已折叠 · 命中：') + reason;
  if (act) act.textContent = expanded ? '点击收起 ▴' : '点击展开 ▾';
  ph.style.opacity = expanded ? '.6' : '';
  if (expanded) showEl(host);
  else hideEl(host);
}

function collapseComment(host: CommentHost, reason: string) {
  if (host.__bfbCmtPh && host.__bfbCmtPh.isConnected) {
    renderPlaceholder(host.__bfbCmtPh, host, reason); // 已有灰条：只更新文案/状态
    return;
  }
  const parent = host.parentNode;
  if (!parent) {
    hideEl(host);
    return;
  }
  const ph = document.createElement('div');
  ph.className = 'bfb-cmt-ph';
  ph.style.cssText =
    'display:flex;align-items:center;gap:8px;margin:4px 0;padding:6px 10px;border-radius:8px;' +
    'background:rgba(251,114,153,.08);border:1px dashed rgba(251,114,153,.45);' +
    'font-size:12px;color:#9499a0;cursor:pointer;user-select:none;line-height:1.5';
  ph.innerHTML =
    '<span class="bfb-ph-txt" style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></span>' +
    '<span class="bfb-ph-act" style="color:#fb7299;flex:none"></span>';
  ph.addEventListener('click', function () {
    host.__bfbCmtExpanded = !host.__bfbCmtExpanded;
    renderPlaceholder(ph, host, evaluated.get(host)?.reason || reason);
  });
  parent.insertBefore(ph, host);
  host.__bfbCmtPh = ph;
  renderPlaceholder(ph, host, reason);
}
// 审查模式的标记条：与视频卡对齐——不隐藏，但要**看得见**地说明「这条命中了什么」。
// 此前只画一条 outline，而评论宿主是 display:inline 的自定义元素，那条边基本看不出来，
// 于是审查模式下的评论毫无反馈，反倒不如非审查模式的折叠灰条清楚。
function markComment(host: CommentHost, reason: string) {
  let mk = host.__bfbCmtMk;
  if (mk && mk.isConnected) {
    const t = mk.querySelector('.tx');
    if (t) t.textContent = '🔍 审查模式 · 命中：' + reason + '（未隐藏，仅标记）';
    return;
  }
  const parent = host.parentNode;
  if (!parent) return;
  mk = document.createElement('div');
  mk.className = 'bfb-cmt-mk';
  mk.style.cssText =
    'display:flex;align-items:center;gap:8px;margin:4px 0;padding:5px 10px;border-radius:8px;' +
    'background:rgba(251,114,153,.14);border:1px solid rgba(251,114,153,.55);' +
    'font-size:12px;color:#c2185b;line-height:1.5';
  const tx = document.createElement('span');
  tx.className = 'tx';
  tx.style.cssText = 'flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
  tx.textContent = '🔍 审查模式 · 命中：' + reason + '（未隐藏，仅标记）';
  mk.appendChild(tx);
  parent.insertBefore(mk, host);
  host.__bfbCmtMk = mk;
}

function removeCmtMark(host: CommentHost) {
  if (host.__bfbCmtMk) {
    try {
      host.__bfbCmtMk.remove();
    } catch (e) {
      /* 已被 B 站重渲染摘走 */
    }
    host.__bfbCmtMk = null;
  }
}

function removeCmtPlaceholder(host: CommentHost) {
  if (host.__bfbCmtPh) {
    try {
      host.__bfbCmtPh.remove();
    } catch (e) {
      /* 占位条已被 B 站的重渲染摘走：引用置空即可，下次命中会重新插一个 */
    }
    host.__bfbCmtPh = null;
  }
}

// 组件会换绑评论，也会原地补齐作者、置顶、父评论等字段。只比较影响命中的值。
type CommentAuthorMap = Map<string, string>;
const evaluated = new WeakMap<CommentHost, { version: number; info: CmtInfo; callsBot: boolean; reason: string | null }>();

function clearComment(host: CommentHost): void {
  removeCmtPlaceholder(host);
  removeCmtMark(host);
  showEl(host);
  host.__bfbCmtHit = false;
  host.__bfbCmtExpanded = false;
  evaluated.delete(host);
}

const processComment = safe('processComment', function (host: CommentHost, isSub: boolean, authors: CommentAuthorMap | null) {
  const prev = evaluated.get(host);
  const c = readCmt(host);
  if (!c.uname && !c.message) {
    if (prev) clearComment(host);
    return;
  }
  if (authors && isSub) c.replyToUname = resolveReplyTarget(c, authors);
  const callsBot = CONFIG.comment.hideCallBot && c.members.some(m => COMMENT_BOTS.has(m?.uname || ''));
  if (prev) {
    const p = prev.info;
    const same = p.rpid === c.rpid && p.mid === c.mid && p.uname === c.uname && p.message === c.message;
    if (!same) clearComment(host);
    else if (prev.version === ruleVersion && prev.callsBot === callsBot && p.replyToUname === c.replyToUname &&
      p.me === c.me && p.upMid === c.upMid && p.isUpTop === c.isUpTop && p.level === c.level && p.noface === c.noface &&
      (!host.__bfbCmtPh || host.__bfbCmtPh.isConnected) && (!host.__bfbCmtMk || host.__bfbCmtMk.isConnected)) return;
  }
  const reason = matchComment(c, isSub);
  if (reason) {
    if (CONFIG.reviewMode) {
      removeCmtPlaceholder(host);
      showEl(host);
      markComment(host, reason); // 与视频卡一致：看得见的标签 + 原因，而不是一条看不见的描边
    } else if (CONFIG.comment.collapse) {
      removeCmtMark(host);
      // 折叠模式：收起态和用户手动展开态都交给它渲染。展开态也**必须留着**那条灰条，
      // 否则用户就再没有可点的东西把它收回去了。它内部会照 __bfbCmtExpanded 决定显隐。
      collapseComment(host, reason);
    } else if (host.__bfbCmtExpanded) {
      // 非折叠模式下用户展开过：保持可见，不再隐藏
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
      recordBlock(reason, { up: c.uname, title: cmtCleanMsg(c.message, isSub).slice(0, 40) }, 'CMT');
    }
  } else if (host.__bfbCmtHit) clearComment(host);
  evaluated.set(host, { version: ruleVersion, info: c, callsBot, reason });
});

// 还原所有被评论过滤隐藏/标记的评论（关闭过滤时调用）。
function revertComments() {
  for (const root of commentRoots) {
    const host = hostOf(root);
    if (host?.__bfbCmtHit) clearComment(host);
    else evaluated.delete(host);
  }
}
let lastCmtDiag = '';
export function scanComments(): void {
  if (!CONFIG.enabled || !CONFIG.comment.enabled) {
    revertComments(); // 关闭时恢复曾隐藏的评论
    return;
  }
  let cmtHosts = 0;
  let authors: CommentAuthorMap | null = null;
  // 该规则要覆盖“直接回复一级评论”：这类正文不带被回复者，只能先做一次轻量索引再判定。
  if (CONFIG.comment.hideRepliesToBlockedUsers && M.cmtUserSet.size > 0) {
    authors = new Map<string, string>();
    for (const root of commentRoots) {
      const host = hostOf(root);
      if (!host || !host.isConnected) continue;
      const d = host.__data;
      const rpid = d?.rpid_str || d?.rpid;
      const uname = d && d.member && String(d.member.uname || '').trim();
      if (rpid != null && String(rpid) !== '0' && uname) authors.set(String(rpid), uname);
    }
  }
  // 只遍历评论 root（注册时已分流），不再每轮扫全部 root 再按标签名过滤。
  // 失效的 root 跳过即可，回收由 shadow.pruneShadowRoots 的定时器统一负责。
  for (const root of commentRoots) {
    const host = hostOf(root);
    if (!host?.isConnected) {
      if (host?.__bfbCmtHit) clearComment(host);
      continue;
    }
    const isSub = COMMENT_TAGS[host.tagName];
    if (isSub === undefined) continue;
    cmtHosts++;
    processComment(host, isSub, authors);
  }
  // 诊断：调试模式下，输出当前捕获到的全部 shadow 宿主标签 + 评论宿主数（标签集变化才打，避免刷屏）
  if (CONFIG.debug) {
    const tags: Record<string, number> = {};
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
// Web Component 的同步规则必须在同一帧绘制前生效；微任务合批，不再等 300ms 后才折叠。
let cmtQueued = false;
export function scheduleCommentScan(): void {
  if (!CONFIG.comment.enabled) return;
  if (cmtQueued) return;
  cmtQueued = true;
  queueMicrotask(() => {
    cmtQueued = false;
    scanComments();
  });
}
