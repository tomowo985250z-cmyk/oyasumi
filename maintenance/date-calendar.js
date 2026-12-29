(() => {
  'use strict';
  const $ = id => document.getElementById(id), calendar = $('calendar-dialog');
  const viewport = $('calendar-slider'), track = $('calendar-track');
  // Adapted from leave/'s openCalendar/renderCalendar/moveCalendar, without leave data.
  const dateAt = (year, month, day = 1) => { const date = new Date(0); date.setUTCFullYear(year, month, day); return date; };
  const key = date => date.toISOString().slice(0, 10);
  const today = () => { const now = new Date(); return dateAt(now.getFullYear(), now.getMonth(), now.getDate()); };
  const shifted = (date, offset) => dateAt(date.getUTCFullYear(), date.getUTCMonth() + offset);
  const valid = date => date.getUTCFullYear() >= 1 && date.getUTCFullYear() <= 9999;
  const japanese = new Intl.DateTimeFormat('ja-JP-u-ca-japanese', { era:'long', year:'numeric', month:'numeric', day:'numeric', timeZone:'UTC' });
  function eraYear(date) { const parts = Object.fromEntries(japanese.formatToParts(date).map(part => [part.type, part.value])); return `${parts.era}${parts.year === '1' ? '元' : parts.year}年`; }
  // Holiday rules copied from leave/, including substitute/citizen holidays.
  const localDate = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const holidayYears = new Map();
  function holidays(year) {
    if (holidayYears.has(year)) return holidayYears.get(year);
    // 内閣府「国民の祝日」: https://www8.cao.go.jp/chosei/shukujitsu/gaiyou.html
    const days = new Set(), add = (month, day) => days.add(localDate(new Date(year, month - 1, day, 12)));
    const monday = (month, nth) => 1 + (8 - new Date(year, month - 1, 1).getDay()) % 7 + (nth - 1) * 7;
    // 春分・秋分の暦日近似（1948～2150年）。将来の法改正・臨時祝日は別途更新する。
    const equinox = autumn => Math.floor((year < 1980 ? (autumn ? 23.2588 : 20.8357) : year < 2100 ? (autumn ? 23.2488 : 20.8431) : (autumn ? 24.2488 : 21.8510)) + .242194 * (year - 1980) - (year < 1980 ? Math.trunc((year - 1983) / 4) : Math.floor((year - 1980) / 4)));
    if (year >= 1949) { add(1, 1); add(1, year >= 2000 ? monday(1, 2) : 15); add(3, equinox(false)); add(4, 29); add(5, 3); add(5, 5); }
    if (year >= 1948) { add(9, equinox(true)); add(11, 3); add(11, 23); }
    if (year >= 1967) add(2, 11);
    if (year >= 1966) { add(9, year >= 2003 ? monday(9, 3) : 15); add(10, year >= 2000 ? monday(10, 2) : 10); }
    if (year >= 1989 && year <= 2018) add(12, 23);
    if (year >= 2020) add(2, 23);
    if (year >= 1996) add(7, year >= 2003 ? monday(7, 3) : 20);
    if (year >= 2007) add(5, 4);
    if (year >= 2016) add(8, 11);
    for (const [y, month, day] of [[1959, 4, 10], [1989, 2, 24], [1990, 11, 12], [1993, 6, 9], [2019, 5, 1], [2019, 10, 22]]) if (year === y) add(month, day);
    if (year === 2020 || year === 2021) {
      for (const month of [7, 8, 10]) for (const date of days) if (Number(date.slice(5, 7)) === month) days.delete(date);
      add(7, year === 2020 ? 23 : 22); add(7, year === 2020 ? 24 : 23); add(8, year === 2020 ? 10 : 8);
    }
    const national = new Set(days);
    if (year >= 1986) {
      for (const date of national) {
        const next = new Date(date + 'T12:00:00'); next.setDate(next.getDate() + 1);
        const between = localDate(next); next.setDate(next.getDate() + 1);
        if (national.has(localDate(next)) && (year >= 2007 || new Date(between + 'T12:00:00').getDay() !== 0)) days.add(between);
      }
    }
    for (const date of national) {
      const next = new Date(date + 'T12:00:00');
      if (date < '1973-04-12' || next.getDay() !== 0) continue;
      do { next.setDate(next.getDate() + 1); } while (year >= 2007 && national.has(localDate(next)));
      days.add(localDate(next));
    }
    holidayYears.set(year, days);
    return days;
  }
  let view, selected, gesture, motion, midnightTimer, suppressClick = false, lastDeadline = '';
  const deadline = () => ['years','months','days'].some(id => Number($(id).value) > 0) ? $('result').dataset.date || '' : '';
  function renderYear() {
    const year = view.getUTCFullYear(), month = view.getUTCMonth();
    const reference = value => selected && Number(selected.slice(0,4)) === value && Number(selected.slice(5,7)) === month + 1 ? new Date(selected + 'T00:00:00Z') : dateAt(value, month);
    $('calendar-year').replaceChildren(...Array.from({ length:101 }, (_, index) => year - 50 + index).filter(value => value >= 1 && value <= 9999).map(value => new Option(`${eraYear(reference(value))} (${value})`, value)));
    $('calendar-year').value = year;
    $('calendar-announcement').textContent = `${eraYear(reference(year))}（${year}年）${month + 1}月`;
  }
  function page(date, active) {
    const grid = document.createElement('div'); grid.className = 'calendar-grid';
    grid.inert = !active; grid.setAttribute('aria-hidden', String(!active));
    if (active) { grid.id = 'calendar-grid'; grid.setAttribute('aria-label', '日付を選択'); }
    if (!valid(date)) return grid;
    const current = today(), currentKey = key(current), offsets = new Map(), holidayDays = holidays(date.getUTCFullYear());
    for (const amount of [5, 15]) { const future = new Date(current); future.setUTCDate(future.getUTCDate() + amount); offsets.set(key(future), amount); }
    for (let index = 0; index < date.getUTCDay(); index++) grid.append(document.createElement('span'));
    const month = date.getUTCMonth();
    for (const day = new Date(date); day.getUTCMonth() === month; day.setUTCDate(day.getUTCDate() + 1)) {
      const value = key(day), offset = offsets.get(value);
      const button = document.createElement('button'), number = document.createElement('span'), label = document.createElement('small');
      button.type = 'button'; button.className = 'calendar-day'; button.dataset.date = value;
      button.dataset.holiday = String(day.getUTCDay() === 0 || holidayDays.has(value)); button.dataset.saturday = String(day.getUTCDay() === 6 && button.dataset.holiday !== 'true');
      button.setAttribute('aria-pressed', String(value === selected));
      if (value === currentKey) button.setAttribute('aria-current', 'date');
      if (offset) { button.dataset.offset = offset; label.textContent = `${offset}日後`; }
      if (value === lastDeadline) {
        button.dataset.deadline = 'true';
        if (offset) { const offsetLabel = document.createElement('span'), deadlineLabel = document.createElement('span'); offsetLabel.textContent = `${offset}日後`; deadlineLabel.textContent = '期限日'; label.replaceChildren(offsetLabel, deadlineLabel); }
        else label.textContent = '期限日';
      }
      button.setAttribute('aria-label', `${eraYear(day)}（${day.getUTCFullYear()}年）${month + 1}月${day.getUTCDate()}日${offset ? `、今日から${offset}日後` : ''}${value === lastDeadline ? '、期限日' : ''}`);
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
    renderYear();
    if (!$('calendar-month').options.length) $('calendar-month').replaceChildren(...Array.from({ length:12 }, (_, index) => new Option(`${index + 1}月`, index + 1)));
    $('calendar-month').value = month + 1;
    $('calendar-prev').disabled = !valid(shifted(view, -1)); $('calendar-next').disabled = !valid(shifted(view, 1));
    track.replaceChildren(page(shifted(view, -1), false), page(view, true), page(shifted(view, 1), false));
    paint(0);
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
    gesture = { id:event.pointerId, touch:event.pointerType === 'touch', x:event.clientX, y:event.clientY, width:viewport.clientWidth, lastX:event.clientX, lastTime:performance.now(), velocity:0, distance:0, horizontal:false, dragged:false };
  });
  $('calendar-content').addEventListener('touchmove', event => event.preventDefault(), { passive:false });
  viewport.addEventListener('pointermove', event => {
    if (!gesture || gesture.id !== event.pointerId) return;
    event.preventDefault();
    const dx = event.clientX - gesture.x, dy = event.clientY - gesture.y;
    const now = performance.now();
    gesture.velocity = (event.clientX - gesture.lastX) / Math.max(1, now - gesture.lastTime);
    gesture.lastX = event.clientX; gesture.lastTime = now;
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 8) gesture.dragged = true;
    if (!gesture.horizontal && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      gesture.horizontal = true; viewport.setPointerCapture(event.pointerId);
    }
    if (!gesture.horizontal) return;
    const distance = Math.max(-viewport.clientWidth, Math.min(viewport.clientWidth, dx));
    gesture.distance = valid(shifted(view, dx < 0 ? 1 : -1)) ? distance : distance * .25;
    paint(gesture.distance);
  });
  function endGesture(event, cancel = false) {
    if (!gesture || gesture.id !== event.pointerId) return;
    const previous = gesture; clearTimeout(previous.cancelTimer); gesture = null;
    if (previous.dragged) suppressClick = true;
    if (previous.horizontal) {
      event.preventDefault(); suppressClick = true;
      const velocity = performance.now() - previous.lastTime < 100 ? previous.velocity : 0;
      const moved = !cancel && (Math.abs(previous.distance) > viewport.clientWidth * .2 || Math.abs(previous.distance) > 24 && previous.distance * velocity > 0 && Math.abs(velocity) > .45);
      slide(moved ? previous.distance < 0 ? 1 : -1 : 0, previous.distance);
    }
    if (viewport.hasPointerCapture(event.pointerId)) viewport.releasePointerCapture(event.pointerId);
  }
  viewport.addEventListener('pointerup', event => { if (gesture?.touch) { clearTimeout(gesture.cancelTimer); gesture.cancelled = false; } else endGesture(event); });
  viewport.addEventListener('pointercancel', event => {
    if (!gesture?.touch) { endGesture(event, true); return; }
    gesture.cancelled = true;
    gesture.cancelTimer = setTimeout(() => endGesture(event, true), 32);
  });
  // WebKit may cancel pointer capture at touch release; use the actual touch end/cancel.
  for (const type of ['touchend', 'touchcancel']) viewport.addEventListener(type, event => {
    if (gesture?.touch && !event.touches.length) endGesture({ pointerId:gesture.id, preventDefault:() => event.preventDefault() }, type === 'touchcancel' || gesture.cancelled);
  }, { passive:false });
  // Ignore the child's bubbling capture loss when implicit touch capture moves here.
  viewport.addEventListener('lostpointercapture', event => { if (event.target === viewport && !gesture?.touch) endGesture(event, true); });
  viewport.addEventListener('click', event => {
    if (motion || gesture?.dragged || suppressClick && event.detail > 0) { event.preventDefault(); event.stopImmediatePropagation(); return; }
    const button = event.target.closest('#calendar-grid button[data-date]');
    if (!button) return;
    selected = button.dataset.date;
    renderYear();
    for (const cell of track.querySelectorAll('button[data-date]')) cell.setAttribute('aria-pressed', String(cell.dataset.date === selected));
  }, true);
  function refreshToday() {
    clearTimeout(midnightTimer);
    if (!calendar.open) return;
    if (gesture) { midnightTimer = setTimeout(refreshToday, 250); return; }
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
  $('calendar-close').addEventListener('click', () => {
    if (!calendar.open) return;
    $('calendar-date').value = selected;
    $('calendar-date').dispatchEvent(new Event('change', { bubbles:true }));
    calendar.close();
  });
  calendar.addEventListener('close', () => { clearTimeout(midnightTimer); clearTimeout(gesture?.cancelTimer); if (motion) clearTimeout(motion.timer); motion = gesture = null; });
  window.addEventListener('resize', () => { if (calendar.open && (!gesture || gesture.width !== viewport.clientWidth)) { finishMotion(); gesture = null; render(); } });
  window.addEventListener('focus', refreshToday);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshToday(); });
  function refreshDeadline() { if (deadline() !== lastDeadline) { lastDeadline = deadline(); if (view) { finishMotion(); render(); } } }
  for (const type of ['input','change']) $('date-panel').addEventListener(type, refreshDeadline);
  document.addEventListener('click', event => { if (event.target.closest('#today,#date-clear')) refreshDeadline(); });
})();
