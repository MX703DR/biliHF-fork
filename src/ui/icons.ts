// 统一的线性图标。路径均为内置常量，用户输入只通过 textContent 输出。
const paths = {
  shield: 'M12 3 4 6v6c0 4.5 4 7.5 8 9 4-1.5 8-4.5 8-9V6z M8.5 12l2.4 2.5 4.7-5',
  base: 'M4 7h3m4 0h9M4 17h9m4 0h3M9 5a2 2 0 1 0 .01 4A2 2 0 1 0 9 5M15 15a2 2 0 1 0 .01 4A2 2 0 1 0 15 15',
  black: 'M21 12A9 9 0 1 1 3 12a9 9 0 1 1 18 0M6 6l12 12',
  allow: 'M21 12A9 9 0 1 1 3 12a9 9 0 1 1 18 0M8 12l3 3 5-6',
  api: 'M3 4h18l-7 9v6l-4 2v-8z',
  comment: 'M4 4h16v13H9l-5 4z M8 9h8 M8 13h5',
  library: 'M4 4v16M8 4v16m4-16v16m3-15 5 14',
  batch: 'M4 5h11v12H4z M9 20h10V9 M7 9h5 M7 13h3',
  backup: 'M4 5h16v5H4z M5 10v10h14V10 M10 14h4',
  cloud: 'M7 18H6A5 5 0 0 1 5 8a7 7 0 0 1 13 1 4.5 4.5 0 1 1 0 9h-1 M12 20V11m-3 3 3-3 3 3',
  log: 'M3 5v5h5M3 10a9 9 0 1 1 2 8M12 7v6l3 2',
  health: 'M2 12h5l3-8 4 16 3-8h5',
  refresh: 'M20 5v5h-5M4 19v-5h5M5 9a8 8 0 0 1 15 1M19 15a8 8 0 0 1-15-1',
  close: 'M6 6l12 12M6 18 18 6',
  pause: 'M8 5v14 M16 5v14',
  play: 'M6 4v16l13-8z',
  video: 'M4 4h16v16H4z M10 9v6l5-3z',
  text: 'M4 7V4h16v3 M12 4v16 M8 20h8',
  search: 'M17 10A7 7 0 1 1 3 10a7 7 0 1 1 14 0M15 15l6 6',
  chevron: 'M9 6l6 6-6 6',
  eye: 'M2 12S6 5 12 5s10 7 10 7-4 7-10 7-10-7-10-7z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  hide: 'M3 3l18 18M10 5a10 10 0 0 1 12 7l-3 4M6 7l-4 5s4 7 10 7l4-1M10 10a3 3 0 0 0 4 4',
  user: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 20c0-7 16-7 16 0',
  userMinus: 'M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M2 20c0-7 14-7 14 0M16 11h6',
  down: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  up: 'M12 15V3M7 8l5-5 5 5M4 16v4h16v-4',
  share: 'M14 4h6v6M20 4 10 14M9 5H4v15h15v-5',
  list: 'M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11',
};
export type Icon = keyof typeof paths;
export function icon(name: Icon, size = 17): string {
  return `<svg class="bfb-icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
}
