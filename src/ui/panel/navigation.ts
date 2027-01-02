// 顶栏用短标签，搜索结果及辅助阅读使用完整名称。第二排只在“工具”中显示。
export const FILTER_PAGES = [
  { id: 'base', name: '常规设置', label: '常规' },
  { id: 'black', name: '视频黑名单', label: '黑名单', tip: '命中任一规则即屏蔽，支持关键词和 /正则表达式/。' },
  { id: 'allow', name: '视频白名单', label: '白名单', tip: '白名单优先于视频屏蔽规则。' },
  { id: 'api', name: '进阶过滤', label: '进阶', tip: '默认只使用页面数据和本地缓存。' },
  { id: 'comment', name: '评论过滤', label: '评论', tip: '视频和动态下的评论使用独立名单。' },
] as const;
export const TOOL_PAGES = [
  { id: 'backup', name: '本地备份', label: '备份' },
  { id: 'cloud', name: '云端同步', label: '云同步' },
  { id: 'library', name: '规则与订阅', label: '规则库' },
  { id: 'batch', name: '批量处理', label: '批量', tip: '本地屏蔽仅影响脚本。拉黑会修改 B 站账号黑名单。' },
  { id: 'log', name: '屏蔽记录', label: '记录' },
  { id: 'health', name: '运行诊断', label: '诊断' },
] as const;

export const PAGES = [...FILTER_PAGES, ...TOOL_PAGES] as const;
export type PageId = typeof PAGES[number]['id'];
type Entry = [target: string, title: string, aliases?: string];
const index: Record<PageId, Entry[]> = {
  base: [
    ['enabled', '启用拦截', '开关 暂停'], ['review', '审查模式', '标记 恢复视频'],
    ['ad', '广告与推广卡片'], ['live', '直播推荐'], ['hotsearch', '搜索框热搜词'],
    ['rclick', '右键菜单'], ['invert-shift-rclick', '反转 Shift + 右键', '原生菜单'],
    ['hoverbtn', '悬停快捷按钮'], ['lock-badge', '锁定悬浮按钮', '拖动 右下角'],
    ['collab', '联合投稿拉黑合作者'], ['fuzzy', '模糊匹配'], ['trad', '简繁归一', '繁体'],
    ['notifications', '页面通知', '消息 弹窗'], ['risk-notifications', '风控提醒'], ['debug', '调试模式', '耗时 控制台'],
  ],
  black: [['block-keywords', '视频关键词', '标题 正则'], ['block-up', 'UP 主', '昵称 名字 UID'], ['block-bvids', '视频 BV 号'], ['block-partitions', '视频分区']],
  allow: [['allow-keywords', '关键词'], ['allow-upNames', 'UP 主名'], ['allow-uids', 'UID']],
  api: [
    ['minviews', '播放量范围', '数值阈值'], ['minlikes', '点赞数范围'], ['dmin', '时长范围', '秒'],
    ['spamratio', '营销号识别', '点赞率'], ['boost', '首页推荐数量', '信息流加载'],
    ['api', '精确过滤', '缓存'], ['charging', '充电专属'], ['metadata-network', '联网补充数据', '取数 请求'],
    ['block-tags', '视频标签'], ['block-dualTags', '组合标签'], ['block-upBio', 'UP 简介关键词'],
  ],
  comment: [
    ['cmt', '启用评论过滤'], ['cmt-level', '评论等级'], ['cmt-noface', '默认头像与会员'],
    ['cmt-bot', 'AI 机器人及召唤'], ['cmt-reply-blocked', '回复已屏蔽用户', '楼中楼'],
    ['cmt-ad', '带货及导流广告'], ['cmt-callonly', '只含 @ 的评论'], ['cmt-emoji', '纯表情评论'],
    ['cmt-collapse', '折叠评论'], ['cmt-up', '评论白名单', '置顶 UP 主 自己 @我'],
    ['cmt-keywords', '评论关键词'], ['cmt-users', '评论用户名黑名单'], ['cmt-userkw', '用户名关键词'],
  ],
  library: [['presets', '预置规则库', '预设'], ['sub-url', '规则订阅', 'URL 自动更新'], ['re-pat', '正则测试器']],
  batch: [['list-input', '批量导入名单', 'UID UP 主 文件 URL'], ['list-account', '从账号黑名单导回'], ['batch-block', '批量拉黑当前页 UP 主']],
  backup: [['export', '配置导入与导出', 'JSON 文件 迁移 分享 订阅名单'], ['bk-list', '自动备份与恢复', '回滚 历史 快照']],
  cloud: [['wd-url', 'WebDAV 备份与恢复', '仓库 连接 地址 用户名 密钥 密码 坚果云'], ['wd-piliplus-path', 'PiliPlus 屏蔽名单', '合并 UID 路径 同步 设备 独立登录 WebDAV']],
  log: [['log-search', '查找屏蔽记录', '日志 误伤 放行 撤销'], ['manage', 'B 站账号黑名单', '官方 取消拉黑']],
  health: [['health-refresh', '运行自检', '诊断 接口 耗时'], ['rh-refresh', '规则体检', '未命中 停用'], ['clearcount', '清空计数与记录'], ['reset', '恢复默认设置', '重置 清空规则']],
};

function normalize(s: string): string {
  return s.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
}

export function findSettings(query: string): { page: PageId; target: string; title: string }[] {
  const words = query.trim().split(/\s+/).map(normalize);
  if (!words[0]) return [];
  return PAGES.flatMap(page => {
    const hits = index[page.id].filter(([, title, aliases]) => {
      const value = normalize(page.name + page.label + title + (aliases || ''));
      return words.every(w => value.includes(w));
    });
    return hits.map(([target, title]) => ({ page: page.id, target: 'bfb-' + target, title }));
  });
}
