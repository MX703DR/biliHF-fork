// 评论区分组：总开关 + 各项判定开关 + 三个关键词列表。与视频规则完全独立。
import { CONFIG } from '../../../config';
import { rescanAfterRuleChange } from '../../../dom';
import { bindControl, chipModel, renderListField } from '../../field';
import { q, setting } from '../ctx';
import type { PanelSection } from '../ctx';

export const commentSection: PanelSection = {
  tab: 'comment',
  render(host) {
    const cmt = document.createElement('div');
    cmt.innerHTML = `
      <div class="sec">${setting('cmt', '启用评论过滤', '关闭时保留以下设置和名单。')}</div>
      <fieldset id="bfb-cmt-body">
        <section class="sec">
          <h3>隐藏条件</h3>
          <label class="level-row">评论者等级低于<input type="number" id="bfb-cmt-level" min="0" max="6">级（0 表示不限）</label>
          ${setting('cmt-noface', '使用默认头像的非会员')}
          ${setting('cmt-bot', 'AI 机器人发布的评论')}
          ${setting('cmt-callbot', '召唤 AI 的评论')}
          ${setting('cmt-reply-blocked', '回复已屏蔽用户的评论', '包括直接回复和楼中楼回复，按评论用户名黑名单判断。')}
          ${setting('cmt-ad', '带货或导流广告')}
          ${setting('cmt-callonly', '只含 @ 提及的评论')}
          ${setting('cmt-emoji', '纯表情评论')}
        </section>
        <section class="sec">
          <h3>显示方式与例外</h3>
          ${setting('cmt-collapse', '折叠命中评论', '开启后可点击展开，关闭后直接隐藏。')}
          ${setting('cmt-up', '保留 UP 主的评论')}
          ${setting('cmt-pin', '保留置顶评论')}
          ${setting('cmt-me', '保留本人发布和 @ 我的评论')}
        </section>
      </fieldset>`;
    host.appendChild(cmt);
    const cmtBody = q<HTMLFieldSetElement>(cmt, '#bfb-cmt-body');
    const syncCmtBody = () => { cmtBody.disabled = !CONFIG.comment.enabled; };
    bindControl(cmt, 'bfb-cmt', CONFIG.comment, 'enabled', {
      after: () => {
        syncCmtBody();
        rescanAfterRuleChange();
      },
    });
    bindControl(cmt, 'bfb-cmt-level', CONFIG.comment, 'minLevel', { number: true, int: true, after: rescanAfterRuleChange });
    bindControl(cmt, 'bfb-cmt-noface', CONFIG.comment, 'hideNoFace', { after: rescanAfterRuleChange });
    bindControl(cmt, 'bfb-cmt-bot', CONFIG.comment, 'hideBot', { after: rescanAfterRuleChange });
    bindControl(cmt, 'bfb-cmt-callbot', CONFIG.comment, 'hideCallBot', { after: rescanAfterRuleChange });
    bindControl(cmt, 'bfb-cmt-reply-blocked', CONFIG.comment, 'hideRepliesToBlockedUsers', { after: rescanAfterRuleChange });
    bindControl(cmt, 'bfb-cmt-ad', CONFIG.comment, 'hideAd', { after: rescanAfterRuleChange });
    bindControl(cmt, 'bfb-cmt-callonly', CONFIG.comment, 'hideCallOnly', { after: rescanAfterRuleChange });
    bindControl(cmt, 'bfb-cmt-emoji', CONFIG.comment, 'hideEmojiOnly', { after: rescanAfterRuleChange });
    bindControl(cmt, 'bfb-cmt-collapse', CONFIG.comment, 'collapse', { after: rescanAfterRuleChange });
    bindControl(cmt, 'bfb-cmt-up', CONFIG.comment, 'allowUp', { after: rescanAfterRuleChange });
    bindControl(cmt, 'bfb-cmt-pin', CONFIG.comment, 'allowPin', { after: rescanAfterRuleChange });
    bindControl(cmt, 'bfb-cmt-me', CONFIG.comment, 'allowMe', { after: rescanAfterRuleChange });
    syncCmtBody();

    renderListField(host, {
      id: 'cmt-keywords', label: '评论关键词',
      placeholder: '如：引战词 或 /.../',
      hint: '评论正文命中即隐藏。普通词为包含匹配，/.../ 为正则。与视频关键词相互独立。',
      model: chipModel(CONFIG.comment.keywords, false, 'comment.keywords'),
    });
    renderListField(host, {
      id: 'cmt-users', label: '评论用户名',
      placeholder: '精确用户名',
      hint: '按评论者用户名精确隐藏其评论。可在评论区右键用户名快捷加入。',
      model: chipModel(CONFIG.comment.userNames, false, 'comment.userNames'),
    });
    renderListField(host, {
      id: 'cmt-userkw', label: '用户名关键词',
      placeholder: '如：营销 或 /.../',
      hint: '按评论者昵称关键词隐藏。普通词为包含匹配，/.../ 为正则。',
      model: chipModel(CONFIG.comment.userNameKeywords, false, 'comment.userNameKeywords'),
    });
  },
};
