// 달력 칸이 낮아 들어가지 못한 일정 띠는 CSS가 옆 줄로 넘겨 숨긴다.
// 숨은 띠도 "+N"에 더해서, 일정이 표시 없이 사라지지 않게 한다.
export function fitCalendar(root) {
  for (const day of root.querySelectorAll('.cal-day[data-count]')) {
    const right = day.getBoundingClientRect().right;
    const shown = [...day.querySelectorAll('.cal-ev')].filter((el) => el.getBoundingClientRect().left < right).length;
    const rest = Number(day.dataset.count) - shown;
    let more = day.querySelector('.cal-more');
    if (!more && rest > 0) {
      more = document.createElement('span');
      more.className = 'cal-more';
      day.append(more);
    }
    if (!more) continue;
    more.textContent = rest > 0 ? `+${rest}` : '';
    more.hidden = rest <= 0;
  }
}

// 크기가 바뀔 때(호출 띠가 생기거나 사라질 때, 글꼴이 늦게 들어올 때)마다 다시 센다.
export function watchCalendar(root) {
  const fit = () => fitCalendar(root);
  new ResizeObserver(fit).observe(root);
  document.fonts?.ready.then(fit);
  return fit;
}
