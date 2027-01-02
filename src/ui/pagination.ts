// 只切换当前页，选择集和搜索始终基于完整名单。页码输入支持直接跳转。
export function pageBounds(total: number, size: number, requested: number) {
  const pages = Math.max(1, Math.ceil(total / size));
  const page = Math.max(1, Math.min(pages, Math.trunc(requested) || 1));
  const start = (page - 1) * size;
  return { pages, page, start, end: Math.min(start + size, total) };
}

export function pager(host: HTMLElement, size: number, redraw: () => void) {
  let current = 1;
  host.classList.add('bfb-pager');
  host.innerHTML = `<span></span><button>上一页</button><label><input aria-label="跳转页码" type="number" min="1"> / <b></b></label><button>下一页</button>`;
  const [prev, next] = host.querySelectorAll('button');
  const input = host.querySelector('input')!;
  const count = host.querySelector('b')!;
  const range = host.querySelector('span')!;
  const go = (value: number) => {
    const n = Math.min(+input.max, Math.max(1, Math.trunc(value) || 1));
    input.value = String(n);
    if (current === n) return;
    current = n;
    redraw();
  };
  prev.onclick = () => go(current - 1);
  next.onclick = () => go(current + 1);
  input.onchange = () => go(input.valueAsNumber);
  input.onkeydown = e => { if (e.key === 'Enter') go(input.valueAsNumber); };
  return {
    reset: () => { current = 1; },
    showIndex: (index: number) => { current = Math.floor(index / size) + 1; },
    slice<T>(list: T[]) {
      const { page, pages, start, end } = pageBounds(list.length, size, current);
      current = page;
      host.hidden = pages <= 1;
      range.textContent = `${start + 1}–${end} / ${list.length} 条`;
      prev.disabled = page === 1;
      next.disabled = page === pages;
      input.max = count.textContent = String(pages);
      input.value = String(page);
      return list.slice(start, end);
    },
  };
}
