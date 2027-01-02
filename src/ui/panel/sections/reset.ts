// 清空计数 / 记录、恢复默认配置。
import { CONFIG, DEFAULT_CONFIG, saveConfig } from '../../../config';
import { blockedLog, setSessionBlocked } from '../../../stats';
import { rescanAfterRuleChange } from '../../../dom';
import { toast, updateBadge } from '../../toast';
import { confirmModal } from '../../confirm';
import { q } from '../ctx';
import type { PanelSection } from '../ctx';

export const resetSection: PanelSection = {
  tab: 'health',
  render(host, ctx) {
    const tool = document.createElement('details');
    tool.className = 'sec maintenance';
    tool.innerHTML = `<summary>清理与重置</summary>
      <div class="line-action"><div>清空拦截记录<small>清除累计计数与本次记录，保留所有规则。</small></div><button class="act ghost" id="bfb-clearcount">清空记录</button></div>
      <div class="line-action"><div>恢复默认设置<small>清空规则、订阅和统计，重置开关。</small></div><button class="act danger" id="bfb-reset">恢复默认</button></div>`;
    host.appendChild(tool);

    q(tool, '#bfb-clearcount').onclick = async () => {
      if (!await confirmModal('清空累计拦截次数和本次屏蔽记录？规则与规则体检数据会保留。', {
        title: '清空拦截记录', okText: '清空记录', danger: true,
      })) return;
      CONFIG.blockedCount = 0;
      setSessionBlocked(0);
      blockedLog.length = 0;
      saveConfig();
      updateBadge();
      ctx.rerender();
      toast('已清空计数与本次记录');
    };
    q(tool, '#bfb-reset').onclick = () => {
      confirmModal('确定恢复默认配置？现有规则将全部清空，不可撤销。', { title: '恢复默认', okText: '恢复默认', danger: true }).then((ok) => {
        if (!ok) return;
        Object.assign(CONFIG, structuredClone(DEFAULT_CONFIG));
        saveConfig();
        updateBadge();
        rescanAfterRuleChange();
        ctx.rerender();
      });
    };
  },
};
