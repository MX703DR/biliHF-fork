// 进阶分组：数值阈值（播放量/时长/营销号）、信息流加载、精确过滤总开关。
import { CONFIG } from '../../../config';
import { rescanAfterRuleChange } from '../../../dom';
import { bindControl } from '../../field';
import { q, setting } from '../ctx';
import type { PanelSection } from '../ctx';

export const advancedSection: PanelSection = {
  tab: 'api',
  render(host) {
    const num = document.createElement('div');
    num.className = 'sec';
    // 三项各自独立、互不依赖：任一命中即屏蔽，不是「同时满足」。
    // 每行两端都可以只填一边（单向阈值），也可以两边都填（区间外屏蔽）。
    const row = (name: string, unit: string, min: string, max: string, step = 1) =>
      `<tr><td>${name}${unit ? '<span class="u">（' + unit + '）</span>' : ''}</td>
       <td><input type="number" id="bfb-${min}" aria-label="${name}下限" min="0" step="${step}"></td>
       <td><input type="number" id="bfb-${max}" aria-label="${name}上限" min="0" step="${step}"></td></tr>`;
    num.innerHTML = `<h3>数值范围</h3>
      <p class="hint">任一指标超出范围即屏蔽。填 0 或留空可取消该限制。</p>
      <table class="numgrid">
        <tr><th>指标</th><th>低于则屏蔽</th><th>高于则屏蔽</th></tr>
        ${row('播放量', '万', 'minviews', 'maxviews', .1)}
        ${row('点赞数', '', 'minlikes', 'maxlikes')}
        ${row('时长', '秒', 'dmin', 'dmax')}
      </table>
      <div class="hint" id="bfb-range-notice" role="status"></div>`;
    host.appendChild(num);
    const validate = () => {
      const b = CONFIG.block;
      const invalid = [b.maxViews && b.minViews > b.maxViews && '播放量', b.maxLikes && b.minLikes > b.maxLikes && '点赞数',
        b.maxDuration && b.minDuration > b.maxDuration && '时长'].filter(Boolean);
      q(num, '#bfb-range-notice').textContent = invalid.length ? invalid.join('、') + '的下限高于上限，所有带该数据的视频都会被屏蔽。' : '';
    };
    validate();
    const numOpts = { number: true, after: () => { validate(); rescanAfterRuleChange(); } };
    bindControl(num, 'bfb-minviews', CONFIG.block, 'minViews', numOpts);
    bindControl(num, 'bfb-maxviews', CONFIG.block, 'maxViews', numOpts);
    bindControl(num, 'bfb-minlikes', CONFIG.block, 'minLikes', { ...numOpts, int: true });
    bindControl(num, 'bfb-maxlikes', CONFIG.block, 'maxLikes', { ...numOpts, int: true });
    bindControl(num, 'bfb-dmin', CONFIG.block, 'minDuration', { ...numOpts, int: true });
    bindControl(num, 'bfb-dmax', CONFIG.block, 'maxDuration', { ...numOpts, int: true });

    const spam = document.createElement('div');
    spam.className = 'sec';
    // 营销号是**复合**条件（低赞率 + 高播放同时成立），跟上面那张表的「各自独立」语义不同，
    // 混在一起会让人以为那些行之间也是「且」。单独一块，语义自明。
    spam.innerHTML = `<h3>营销号识别</h3>
      <div class="pair">
        <label>点赞率低于（%）<input type="number" id="bfb-spamratio" min="0" max="100" step="0.1"></label>
        <label>播放量达到（万）<input type="number" id="bfb-spamviews" min="0" step="1"></label>
      </div>
      <div class="hint">同时满足两个条件才屏蔽。点赞率填 0 可关闭。</div>`;
    host.appendChild(spam);
    bindControl(spam, 'bfb-spamratio', CONFIG.block, 'spamLikeRatio', numOpts);
    bindControl(spam, 'bfb-spamviews', CONFIG.block, 'spamMinViews', { ...numOpts, int: true });

    const feed = document.createElement('div');
    feed.className = 'sec';
    feed.innerHTML = setting('boost', '增大首页推荐每批加载数量', '只对未签名的请求生效，自动跳过带 WBI 签名的请求。');
    host.appendChild(feed);
    bindControl(feed, 'bfb-boost', CONFIG, 'boostFeedLoad');

    const api = document.createElement('div');
    api.className = 'sec api';
    api.innerHTML = `
      ${setting('api', '精确过滤', '使用页面已有的标签、简介和详情。缺少数据时默认放行。')}
      <fieldset id="bfb-api-body">
        ${setting('charging', '屏蔽充电专属视频')}
        ${setting('metadata-network', '允许补充联网取数', '仅在缺少数据时请求 B 站，可能触发风控。默认关闭。')}
      </fieldset>
      <details class="help"><summary>缓存与请求限制</summary><div class="hint">
        简介缓存 1 天，其他数据最长 7 天。缓存不会随备份上传。<br>
        补充请求间隔至少 1 秒，每分钟最多 6 次，每 24 小时最多 60 次。超时或达到上限时放行。<br>
        导入或恢复配置不会开启此权限。手动拉黑时的账号解析单独处理。
      </div></details>`;
    host.appendChild(api);
    const apiBody = q<HTMLFieldSetElement>(api, '#bfb-api-body');
    const syncApiBody = () => { apiBody.disabled = !CONFIG.apiFilters; };
    bindControl(api, 'bfb-api', CONFIG, 'apiFilters', {
      after: () => {
        syncApiBody();
        rescanAfterRuleChange();
      },
    });
    bindControl(api, 'bfb-charging', CONFIG, 'hideCharging', { after: rescanAfterRuleChange });
    bindControl(api, 'bfb-metadata-network', CONFIG, 'allowMetadataRequests', { after: rescanAfterRuleChange });
    syncApiBody();
  },
};
