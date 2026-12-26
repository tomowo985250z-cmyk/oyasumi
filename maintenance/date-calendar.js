(() => {
  'use strict';
  const $ = id => document.getElementById(id), calendar = $('calendar-dialog');
  const viewport = $('calendar-content'), track = $('calendar-track');
  // Adapted from leave/'s openCalendar/renderCalendar/moveCalendar, without leave data.
  const dateAt = (year, month, day = 1) => { const date = new Date(0); date.setUTCFullYear(year, month, day); return date; };
  const key = date => date.toISOString().slice(0, 10);
  const today = () => { const now = new Date(); return dateAt(now.getFullYear(), now.getMonth(), now.getDate()); };
  const shifted = (date, offset) => dateAt(date.getUTCFullYear(), date.getUTCMonth() + offset);
  const valid = date => date.getUTCFullYear() >= 1 && date.getUTCFullYear() <= 9999;
  let view, selected, gesture, motion, midnightTimer, suppressClick = false, lastDeadline = '';
  const deadline = () => ['years','months','days'].some(id => Number($(id).value) > 0) && /^\d{4}\/\d{2}\/\d{2}$/.test($('result').textContent)
    ? $('result').textContent.replace(/\//g, '-') : '';
  function page(date, active) {
    const grid = document.createElement('div'); grid.className = 'calendar-grid';
    grid.inert = !active; grid.setAttribute('aria-hidden', String(!active));
    if (active) { grid.id = 'calendar-grid'; grid.setAttribute('aria-label', '日付を選択'); }
    if (!valid(date)) return grid;
    const current = today(), currentKey = key(current), offsets = new Map();
    for (const amount of [5, 15]) { const future = new Date(current); future.setUTCDate(future.getUTCDate() + amount); offsets.set(key(future), amount); }
    for (let index = 0; index < date.getUTCDay(); index++) grid.append(document.createElement('span'));
    const month = date.getUTCMonth();
    for (const day = new Date(date); day.getUTCMonth() === month; day.setUTCDate(day.getUTCDate() + 1)) {
      const value = key(day), offset = offsets.get(value);
      const button = document.createElement('button'), number = document.createElement('span'), label = document.createElement('small');
      button.type = 'button'; button.className = 'calendar-day'; button.dataset.date = value;
      button.dataset.sunday = String(day.getUTCDay() === 0); button.dataset.saturday = String(day.getUTCDay() === 6);
      button.setAttribute('aria-pressed', String(value === selected));
      if (value === currentKey) button.setAttribute('aria-current', 'date');
      if (offset) { button.dataset.offset = offset; label.textContent = `${offset}日後`; }
      if (value === lastDeadline) {
        button.dataset.deadline = 'true';
        if (offset) { const offsetLabel = document.createElement('span'), deadlineLabel = document.createElement('span'); offsetLabel.textContent = `${offset}日後`; deadlineLabel.textContent = '期限日'; label.replaceChildren(offsetLabel, deadlineLabel); }
        else label.textContent = '期限日';
      }
      button.setAttribute('aria-label', `${day.getUTCFullYear()}年${month + 1}月${day.getUTCDate()}日${offset ? `、今日から${offset}日後` : ''}${value === lastDeadline ? '、期限日' : ''}`);
      number.textContent = day.getUTCDate(); button.append(label, number); grid.append(button);
    }
    return grid;
  }
  function paint(distance, animate = false) {
    track.style.transition = animate && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'transform 200ms cubic-bezier(.2,.7,.2,1)' : 'none';
    track.style.transform = `translate3d(calc(-100% + ${distance}px),0,0)`;
  }
  function render() {
    lastDeadline = deadline();
    const year = view.getUTCFullYear(), month = view.getUTCMonth();
    $('calendar-year').replaceChildren(...Array.from({ length:101 }, (_, index) => year - 50 + index).filter(year => year >= 1 && year <= 9999).map(year => new Option(`${year}年`, year)));
    $('calendar-year').value = year;
    if (!$('calendar-month').options.length) $('calendar-month').replaceChildren(...Array.from({ length:12 }, (_, index) => new Option(`${index + 1}月`, index + 1)));
    $('calendar-month').value = month + 1;
    $('calendar-prev').disabled = !valid(shifted(view, -1)); $('calendar-next').disabled = !valid(shifted(view, 1));
    track.replaceChildren(page(shifted(view, -1), false), page(view, true), page(shifted(view, 1), false));
    paint(0); $('calendar-announcement').textContent = `${year}年${month + 1}月`;
  }
  function finishMotion() {
    if (!motion) return;
    clearTimeout(motion.timer); const offset = motion.offset; motion = null;
    if (offset) view = shifted(view, offset);
    render();
  }
  function slide(offset, distance = 0) {
    if (!valid(shifted(view, offset))) offset = 0;
    paint(distance); void track.offsetWidth;
    motion = { offset, timer:setTimeout(finishMotion, 240) };
    paint(-offset * viewport.clientWidth, true);
  }
  track.addEventListener('transitionend', event => { if (event.target === track && event.propertyName === 'transform') finishMotion(); });
  function navigate(offset) { finishMotion(); slide(offset); }
  $('calendar-prev').addEventListener('click', () => navigate(-1));
  $('calendar-next').addEventListener('click', () => navigate(1));
  for (const id of ['calendar-year', 'calendar-month']) $(id).addEventListener('change', () => {
    const year = Number($('calendar-year').value), month = Number($('calendar-month').value) - 1;
    finishMotion(); view = dateAt(year, month); render();
  });
  viewport.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    finishMotion(); suppressClick = false;
    gesture = { id:event.pointerId, x:event.clientX, y:event.clientY, start:performance.now(), distance:0, horizontal:false };
  });
  viewport.addEventListener('pointermove', event => {
    if (!gesture || gesture.id !== event.pointerId) return;
    const dx = event.clientX - gesture.x, dy = event.clientY - gesture.y;
    if (!gesture.horizontal && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      gesture.horizontal = true; viewport.setPointerCapture(event.pointerId);
    }
    if (!gesture.horizontal) return;
    event.preventDefault();
    const distance = Math.max(-viewport.clientWidth, Math.min(viewport.clientWidth, dx));
    gesture.distance = valid(shifted(view, dx < 0 ? 1 : -1)) ? distance : distance * .25;
    paint(gesture.distance);
  });
  function endGesture(event, cancel = false) {
    if (!gesture || gesture.id !== event.pointerId) return;
    const previous = gesture; gesture = null;
    if (previous.horizontal) {
      event.preventDefault(); suppressClick = true;
      const moved = !cancel && (Math.abs(previous.distance) > viewport.clientWidth * .2 || Math.abs(previous.distance) > 40 && performance.now() - previous.start < 220);
      slide(moved ? previous.distance < 0 ? 1 : -1 : 0, previous.distance);
    }
    if (viewport.hasPointerCapture(event.pointerId)) viewport.releasePointerCapture(event.pointerId);
  }
  viewport.addEventListener('pointerup', event => endGesture(event));
  viewport.addEventListener('pointercancel', event => endGesture(event, true));
  viewport.addEventListener('lostpointercapture', event => endGesture(event, true));
  viewport.addEventListener('click', event => {
    if (motion || gesture?.horizontal || suppressClick && event.detail > 0) { event.preventDefault(); event.stopImmediatePropagation(); return; }
    const button = event.target.closest('#calendar-grid button[data-date]');
    if (!button) return;
    $('calendar-date').value = button.dataset.date;
    $('calendar-date').dispatchEvent(new Event('change', { bubbles:true }));
    calendar.close();
  }, true);
  function refreshToday() {
    clearTimeout(midnightTimer);
    if (!calendar.open) return;
    finishMotion(); gesture = null; render();
    const now = new Date(), midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    midnightTimer = setTimeout(refreshToday, midnight - now + 50);
  }
  $('calendar-open').addEventListener('click', () => {
    selected = $('calendar-date').value || key(today());
    const date = new Date(selected + 'T00:00:00Z');
    view = Number.isFinite(date.getTime()) ? shifted(date, 0) : shifted(today(), 0);
    suppressClick = false; render(); calendar.showModal(); refreshToday();
  });
  $('calendar-close').addEventListener('click', () => calendar.close());
  calendar.addEventListener('close', () => { clearTimeout(midnightTimer); if (motion) clearTimeout(motion.timer); motion = gesture = null; });
  window.addEventListener('resize', () => { if (calendar.open) { finishMotion(); gesture = null; render(); } });
  window.addEventListener('focus', refreshToday);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshToday(); });
  function refreshDeadline() { if (deadline() !== lastDeadline) { lastDeadline = deadline(); if (view) { finishMotion(); render(); } } }
  for (const type of ['input','change']) $('date-panel').addEventListener(type, refreshDeadline);
  document.addEventListener('click', event => { if (event.target.closest('#today,#date-clear')) refreshDeadline(); });
})();
