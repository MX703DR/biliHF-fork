import { CONFIG } from '../../../config';
import { rescanAfterRuleChange } from '../../../dom';
import { applyHotSearchStyle } from '../../../hotsearch';
import { bindControl } from '../../field';
import { hideHoverBtn } from '../../menu';
import { updateBadge } from '../../toast';
import { setTimingEnabled } from '../../../health';
import { q, setting } from '../ctx';
import type { PanelSection } from '../ctx';

export const baseSection: PanelSection = {
  tab: 'base',
  render(host) {
    host.innerHTML = `
      <section class="sec">
        <h3>拦截方式<small>修改自动保存</small></h3>
        ${setting('enabled', '启用拦截', '暂停后保留所有规则。')}
        ${setting('review', '审查模式', '在首页原位显示本脚本拦截的视频和命中原因。其他页面请刷新。')}
      </section>
      <section class="sec">
        <h3>内容过滤</h3>
        ${setting('ad', '屏蔽广告与推广卡片')}
        ${setting('live', '屏蔽直播推荐')}
        ${setting('hotsearch', '隐藏搜索框热搜词')}
      </section>
      <section class="sec">
        <h3>快捷操作</h3>
        ${setting('rclick', '启用右键菜单', '在卡片上快速屏蔽、拉黑或放行。')}
        ${setting('invert-shift-rclick', '反转 Shift + 右键', '开启后，按住 Shift 右键才显示脚本菜单。')}
        ${setting('hoverbtn', '悬停时显示快捷按钮', '显示「拉黑」和「不看这个」。')}
        ${setting('lock-badge', '锁定悬浮按钮', '固定在窗口右下角，文字保持单行。')}
        ${setting('collab', '拉黑联合投稿的所有合作者', '拉黑 UP 主时同时写入账号黑名单。')}
      </section>
      <section class="sec">
        <h3>文字匹配</h3>
        ${setting('fuzzy', '模糊匹配', '忽略夹在文字中的空格和符号，例如“原 神”和“原.神”。')}
        ${setting('trad', '简繁归一', '把繁体内容转成简体再匹配。')}
      </section>
      <section class="sec">
        <h3>通知与调试</h3>
        ${setting('notifications', '显示页面通知', '关闭后仍会确认拉黑、清空和恢复等操作。')}
        ${setting('risk-notifications', '风控提醒', '关闭提醒不影响自动暂停和退避。')}
        ${setting('debug', '调试模式', '在控制台输出判定原因，在运行诊断中记录耗时。')}
      </section>`;
    const dependents = () => {
      q<HTMLInputElement>(host, '#bfb-invert-shift-rclick').disabled = !CONFIG.rightClickBlock;
      q<HTMLInputElement>(host, '#bfb-risk-notifications').disabled = !CONFIG.showNotifications;
      q<HTMLInputElement>(host, '#bfb-review').disabled = !CONFIG.enabled;
    };
    const rescan = { after: rescanAfterRuleChange };
    bindControl(host, 'bfb-enabled', CONFIG, 'enabled', { after: () => { dependents(); updateBadge(); rescanAfterRuleChange(); } });
    bindControl(host, 'bfb-review', CONFIG, 'reviewMode', rescan);
    bindControl(host, 'bfb-rclick', CONFIG, 'rightClickBlock', { after: dependents });
    bindControl(host, 'bfb-invert-shift-rclick', CONFIG, 'invertShiftRightClick');
    bindControl(host, 'bfb-hoverbtn', CONFIG, 'cardHoverBtn', { after: hideHoverBtn });
    bindControl(host, 'bfb-lock-badge', CONFIG, 'lockBadgePosition', { after: updateBadge });
    bindControl(host, 'bfb-collab', CONFIG, 'blacklistCollab');
    bindControl(host, 'bfb-fuzzy', CONFIG, 'fuzzyMatch', rescan);
    bindControl(host, 'bfb-trad', CONFIG, 'tradNorm', rescan);
    bindControl(host, 'bfb-debug', CONFIG, 'debug', { after: () => { setTimingEnabled(CONFIG.debug); rescanAfterRuleChange(); } });
    bindControl(host, 'bfb-notifications', CONFIG, 'showNotifications', { after: dependents });
    bindControl(host, 'bfb-risk-notifications', CONFIG, 'showRiskNotifications');
    bindControl(host, 'bfb-ad', CONFIG, 'hideAd', rescan);
    bindControl(host, 'bfb-live', CONFIG, 'hideLiveCard', rescan);
    bindControl(host, 'bfb-hotsearch', CONFIG, 'hideHotSearch', { after: applyHotSearchStyle });
    dependents();
  },
};
