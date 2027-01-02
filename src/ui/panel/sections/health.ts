// 运行自检：把 health 计数器摊开给用户看。
// 存在的意义是「失败可见」——B 站换接口/换类名时脚本会静默失效，用户在这里能一眼看出
// 是拦截层没命中、还是 DOM 层没识别到卡，从而知道该更新脚本而不是以为自己规则写错了。
import { health, healthNotes, healthReport, healthSummary, likesDataWarning, timingReport } from '../../../health';
import { CONFIG } from '../../../config';
import { homeReviewSummary } from '../../../home-review';
import { isBilibiliHome } from '../../../page';
import { escapeHtml } from '../../../util';
import { q } from '../ctx';
import type { PanelSection } from '../ctx';

// 只读当前页公开标记，不能据此推断其它脚本具体删除了哪张卡。
function homeTools(): string {
  if (!isBilibiliHome()) return '';
  const tools = [];
  if ((typeof unsafeWindow !== 'undefined' && 'bilibiliEvolved' in unsafeWindow) ||
      document.body?.matches('.remove-promotions-hide-container,.hideHomeCarousel-switch-full,.simplifyHome-switch-carousel')) {
    tools.push('Bilibili Evolved');
  }
  if (document.querySelector('style#defHome,.gz_shielding_button,.gz_def_shielding_button')) tools.push('哔哩哔哩屏蔽增强器');
  if (document.querySelector('#sponsorblock-document-script,#sponsorBlockPopupContainer,#sbCategoryColorStyle,.sbSegmentOverlay,.sbChatNotice,.sponsorBlockCategoryPill')) tools.push('空降助手');
  if (document.querySelector('style.stylus,style[id^="stylus-"]')) tools.push('Stylus');
  return tools.length ? '页面标记 · ' + tools.join('、') + '。仅对本脚本命中且无法显示的卡片做隔离恢复。' : '';
}

export const healthSection: PanelSection = {
  tab: 'health',
  render(host) {
    const sec = document.createElement('div');
    sec.className = 'sec';
    sec.innerHTML = `<h3>运行自检<button class="act ghost" id="bfb-health-refresh">刷新</button></h3>
      <div class="metrics"></div><div class="hint" id="bfb-review-summary"></div>
      <div class="hint" id="bfb-home-tools"></div><div id="bfb-health-warn" role="status"></div>
      <details class="help"><summary>接口与耗时详情</summary>
        <div class="stat" id="bfb-health-sum"></div>
        <div id="bfb-health-timing"></div>
      </details>`;
    host.appendChild(sec);
    const sumEl = q(sec, '#bfb-health-sum');
    const warnEl = q(sec, '#bfb-health-warn');
    const timeEl = q(sec, '#bfb-health-timing');
    const refresh = () => {
      q(sec, '.metrics').innerHTML = `<div>识别卡片<b>${health.cardsSeen}</b></div><div>首屏项目<b>${health.initialItems}</b></div><div>推荐请求<b>${health.feedMatched}</b></div>`;
      sumEl.textContent = healthSummary();
      for (const [id, text] of [['#bfb-review-summary', homeReviewSummary()], ['#bfb-home-tools', homeTools()]]) {
        const el = q(sec, id);
        el.hidden = !text;
        el.textContent = text;
      }
      // 耗时采样只在调试模式下记账（见 health.timed）。不开时整块不显示，免得占地方。
      const t = timingReport();
      timeEl.innerHTML = t.length
        ? '<h4>耗时采样</h4>' +
          t.map((x) => `<div class="stat">${escapeHtml(x)}</div>`).join('') +
          '<div class="hint">「共」是累计，「峰」是单次最慢——卡顿看峰值，写放大看次数。关闭调试模式即清零。</div>'
        : '';
      const b = CONFIG.block;
      const likeWarn = likesDataWarning(b.minLikes > 0 || b.maxLikes > 0 || b.spamLikeRatio > 0);
      if (!CONFIG.enabled) { warnEl.textContent = '拦截已暂停'; return; }
      const w = healthReport().concat(likeWarn && !CONFIG.apiFilters ? [likeWarn] : []);
      if (w.length) {
        warnEl.innerHTML = w.map((x) => `<div class="hint" data-state="error">${escapeHtml(x.replaceAll('**', ''))}</div>`).join('');
        return;
      }
      // 没有警告 ≠ 一切都在跑：拦截层可能只是还没轮到它（首屏 SSR）。这种情况说明原因而不是报绿，
      // 否则「显示正常但我看到空洞」会让人更困惑。
      const notes = healthNotes();
      warnEl.innerHTML = notes.length
        ? notes.map((x) => `<div class="hint">${escapeHtml(x)}</div>`).join('')
        : '<div class="hint" data-state="success">当前未检测到过滤异常</div>';
    };
    q(sec, '#bfb-health-refresh').onclick = refresh;
    sec.addEventListener('bfb-show', refresh);
  },
};
