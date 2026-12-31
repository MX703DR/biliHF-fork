import { REQUEST_BUDGET_KEY } from './constants';

/** 只有主动开启的补充取数受此预算约束；用户主动拉黑所必需的解析独立限速。 */
export function takeMetadataRequest(): boolean {
  const now = Date.now();
  let times: number[];
  try {
    const raw = GM_getValue(REQUEST_BUDGET_KEY, '[]');
    if (typeof raw !== 'string' || raw.length >= 5000) return false;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || !parsed.every(Number.isFinite)) return false;
    times = parsed.filter((x) => now - x < 86400000).slice(-60);
  } catch { return false; } // 读不到计数时暂停补充请求，不能按零次覆盖。
  if (times.length >= 60 || times.filter((x) => now - x < 60000).length >= 6) return false;
  try { GM_setValue(REQUEST_BUDGET_KEY, JSON.stringify([...times, now])); } catch { return false; }
  return true;
}
