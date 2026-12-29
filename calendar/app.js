(() => {
  'use strict';
  const KEY = 'oyasumi:calendar:v1', COLORS = ['#194c67', '#454950', '#1700ff', '#37aaf0', '#ff0808', '#f47e58', '#911b94', '#d975dc', '#589f24', '#00c88b'];
  const eventColor = index => `var(--event-${index}, ${COLORS[index]})`;
  function paintEvent(element, index) { element.style.setProperty('--event-color', eventColor(index)); }
  const $ = id => document.getElementById(id), calendar = $('calendar'), weeks = $('weeks'), weekdays = document.querySelector('.weekdays');
  const localDate = d => `${String(d.getFullYear()).padStart(4, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const dateOf = s => new Date(s + 'T12:00:00'), addDays = (s, n) => { const d = dateOf(s); d.setDate(d.getDate() + n); return localDate(d); };
  const japaneseYear = new Intl.DateTimeFormat('ja-JP-u-ca-japanese', { era:'long', year:'numeric' });
  const titleMeasure = document.createElement('canvas').getContext('2d');
  function eraYear(date) { const parts = Object.fromEntries(japaneseYear.formatToParts(dateOf(date)).map(part => [part.type, part.value])); return `${parts.era}${parts.year === '1' ? '元' : parts.year}年`; }
  const diff = (a, b) => Math.round((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 86400000);
  const validDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && s >= '1900-01-01' && s <= '2150-12-31' && localDate(dateOf(s)) === s;
  const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo' }).format(new Date());
  const weekStart = s => addDays(s, -(dateOf(s).getDay() - state.settings.weekStart + 7) % 7);
  const empty = () => ({ version: 1, settings: { eventCount: 7, fontSize: 11, appearance: 'auto', weekStart: 1, monthView: false }, events: [] });
  let state = empty(), selectedDate = '', selectedId = '', draft = null, clipboard = null, firstWeek = addDays(weekStart(today()), -26 * 7), weekCount = 79, frame = 0, gesture = null, drag = null, dragFrame = 0, suppressClickUntil = 0, messageTimer, undoState = null, undoTimer;
  function validate(data) {
    if (!data || data.version !== 1 || !data.settings || !Array.isArray(data.events) || data.events.length > 20000) throw new Error('バックアップの形式を確認してください。');
    const { eventCount, fontSize, appearance = 'auto' } = data.settings; if (!['auto', 'light', 'dark'].includes(appearance)) throw new Error('外観設定を確認してください。');
    const { weekStart = 1 } = data.settings; if (weekStart !== 0 && weekStart !== 1) throw new Error('週の開始曜日を確認してください。');
    const { monthView = false } = data.settings; if (typeof monthView !== 'boolean') throw new Error('1か月表示モードを確認してください。');
    if (!Number.isInteger(eventCount) || eventCount < 1 || eventCount > 20 || !Number.isInteger(fontSize) || fontSize < 9 || fontSize > 20) throw new Error('設定値を確認してください。');
    const ids = new Set(), events = data.events.map(e => {
      if (!e || typeof e.id !== 'string' || !e.id || e.id.length > 100 || ids.has(e.id) || typeof e.title !== 'string' || !e.title.trim() || e.title.length > 300 || !validDate(e.start) || !validDate(e.end) || e.start > e.end || !Number.isInteger(e.color) || e.color < 0 || e.color >= COLORS.length || typeof e.done !== 'boolean' || !Number.isFinite(e.createdAt)) throw new Error('予定データを確認してください。');
      ids.add(e.id); return { id: e.id, title: e.title.trim(), start: e.start, end: e.end, color: e.color, done: e.done, createdAt: e.createdAt };
    });
    return { version: 1, settings: { eventCount, fontSize, appearance, weekStart, monthView }, events };
  }
  function notify(text) { clearTimeout(messageTimer); $('message').textContent = text; $('message').hidden = false; positionUndo(); messageTimer = setTimeout(() => { $('message').hidden = true; }, 4000); }
  try { const saved = localStorage.getItem(KEY); if (saved) state = validate(JSON.parse(saved)); } catch { notify('保存データを読み込めません。元のデータは保持しています。'); }
  function commit(next, undoable = false) { try { const before = state.events, changed = JSON.stringify(before) !== JSON.stringify(next.events); localStorage.setItem(KEY, JSON.stringify(next)); state = next; if (changed) { clearUndo(); if (undoable) { undoState = { events: structuredClone(before), after: JSON.stringify(next.events), expires: performance.now() + 5000 }; $('undo').hidden = false; positionUndo(); undoTimer = setTimeout(clearUndo, 5000); } } return true; } catch { notify('保存できませんでした。端末の空き容量を確認してください。'); return false; } }
  function clearUndo() { clearTimeout(undoTimer); undoState = null; $('undo').hidden = true; }
  function positionUndo() {
    if ($('undo').hidden) return;
    const controls = ['add', 'paste', 'cancel-copy', 'event-actions', 'message'].map($).filter(element => !element.hidden);
    $('undo').style.bottom = Math.max(8, ...controls.map(element => window.innerHeight - element.getBoundingClientRect().top + 8)) + 'px';
  }
  window.addEventListener('resize', positionUndo);
  $('undo').addEventListener('click', () => {
    if (!undoState || performance.now() > undoState.expires) { clearUndo(); return; }
    try {
      const current = validate(JSON.parse(localStorage.getItem(KEY)));
      if (JSON.stringify(current.events) !== undoState.after) { clearUndo(); notify('\u4fdd\u5b58\u5185\u5bb9\u304c\u5909\u66f4\u3055\u308c\u305f\u305f\u3081\u3001\u5143\u306b\u623b\u305b\u307e\u305b\u3093\u3002'); return; }
      if (commit({ ...current, events: undoState.events })) { suppressClickUntil = 0; selectedId = ''; selectedDate = ''; applySettings(); render(); }
    } catch { notify('\u5143\u306b\u623b\u305b\u307e\u305b\u3093\u3067\u3057\u305f\u3002'); }
  });
  const holidayYears = new Map();
  function holidays(year) {
    if (holidayYears.has(year)) return holidayYears.get(year);
    const days = new Set(), add = (m, d) => days.add(localDate(new Date(year, m - 1, d, 12)));
    const nthMonday = (m, n) => 1 + (8 - new Date(year, m - 1, 1).getDay()) % 7 + (n - 1) * 7;
    const equinox = autumn => Math.floor((year < 1980 ? (autumn ? 23.2588 : 20.8357) : year < 2100 ? (autumn ? 23.2488 : 20.8431) : (autumn ? 24.2488 : 21.8510)) + .242194 * (year - 1980) - (year < 1980 ? Math.trunc((year - 1983) / 4) : Math.floor((year - 1980) / 4)));
    if (year >= 1949) { add(1, 1); add(1, year >= 2000 ? nthMonday(1, 2) : 15); add(3, equinox(false)); add(4, 29); add(5, 3); add(5, 5); }
    if (year >= 1948) { add(9, equinox(true)); add(11, 3); add(11, 23); }
    if (year >= 1967) add(2, 11);
    if (year >= 1966) { add(9, year >= 2003 ? nthMonday(9, 3) : 15); add(10, year >= 2000 ? nthMonday(10, 2) : 10); }
    if (year >= 1989 && year <= 2018) add(12, 23);
    if (year >= 2020) add(2, 23);
    if (year >= 1996) add(7, year >= 2003 ? nthMonday(7, 3) : 20);
    if (year >= 2007) add(5, 4);
    if (year >= 2016) add(8, 11);
    for (const [y, m, d] of [[1959, 4, 10], [1989, 2, 24], [1990, 11, 12], [1993, 6, 9], [2019, 5, 1], [2019, 10, 22]]) if (year === y) add(m, d);
    if (year === 2020 || year === 2021) { for (const m of [7, 8, 10]) for (const s of days) if (+s.slice(5, 7) === m) days.delete(s); add(7, year === 2020 ? 23 : 22); add(7, year === 2020 ? 24 : 23); add(8, year === 2020 ? 10 : 8); }
    const national = new Set(days);
    if (year >= 1986) for (const s of national) { const middle = addDays(s, 1); if (national.has(addDays(s, 2)) && (year >= 2007 || dateOf(middle).getDay() !== 0)) days.add(middle); }
    for (const s of national) if (s >= '1973-04-12' && dateOf(s).getDay() === 0) { let next = addDays(s, 1); while (year >= 2007 && national.has(next)) next = addDays(next, 1); days.add(next); }
    holidayYears.set(year, days); return days;
  }
  const systemAppearance = matchMedia('(prefers-color-scheme: dark)');
  function applyAppearance() {
    const mode = state.settings.appearance || 'auto', dark = mode === 'dark' || mode === 'auto' && systemAppearance.matches;
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'; document.querySelector('meta[name="theme-color"]').content = dark ? '#293D35' : '#102f40';
    for (const button of document.querySelectorAll('[data-appearance]')) button.setAttribute('aria-pressed', String(button.dataset.appearance === mode));
  }
  systemAppearance.addEventListener('change', applyAppearance);
  for (const button of document.querySelectorAll('[data-appearance]')) button.addEventListener('click', () => { const next = structuredClone(state); next.settings.appearance = button.dataset.appearance; if (commit(next)) applyAppearance(); });
  const DATE_HEIGHT = 28, WEEK_FOOTER = 16;
  const eventRowHeight = () => Math.ceil(state.settings.fontSize * 2.4) + 5; // Two text lines, padding/border, and a 1px gap.
  let monthEventCount = 0;
  const displayEventCount = () => state.settings.monthView ? monthEventCount : state.settings.eventCount;
  function fitMonthView() {
    if (!state.settings.monthView) return;
    const anchor = visibleWeek(), top = anchor?.getBoundingClientRect().top, root = document.documentElement;
    const height = calendar.getBoundingClientRect().height / 6, dateHeight = Math.min(DATE_HEIGHT, height);
    // One text line, two 1px borders and a 1px gap; round up to the layout pixel grid.
    const font = state.settings.fontSize, row = Math.ceil((font * 1.2 + 3) * 64) / 64, dateFont = Math.min(19, Math.max(1, (dateHeight - 5) * 19 / 23));
    const count = Math.max(0, Math.floor((height - dateHeight) / row)), changed = count !== monthEventCount;
    monthEventCount = count; $('auto-event-count').textContent = `1日の最大表示件数：${count}件（自動）`;
    root.style.setProperty('--week-height', height + 'px'); root.style.setProperty('--date-height', dateHeight + 'px'); root.style.setProperty('--row-height', row + 'px'); root.style.setProperty('--event-font', font + 'px');
    root.style.setProperty('--month-date-font', dateFont + 'px'); root.style.setProperty('--month-date-line', dateFont * 23 / 19 + 'px'); root.style.setProperty('--month-date-top', Math.min(4, dateHeight - dateFont * 23 / 19 - 1) + 'px');
    if (anchor?.isConnected) calendar.scrollTop += anchor.getBoundingClientRect().top - top;
    return changed;
  }
  let monthFrame = 0;
  const resizeMonthView = () => { cancelAnimationFrame(monthFrame); monthFrame = requestAnimationFrame(() => { if (fitMonthView()) render(); }); };
  window.addEventListener('resize', resizeMonthView); window.visualViewport?.addEventListener('resize', resizeMonthView);
  function applySettings() {
    applyAppearance();
    document.documentElement.classList.toggle('month-view', state.settings.monthView);
    $('auto-event-count').hidden = !state.settings.monthView; $('event-count-heading').hidden = $('event-count-setting').hidden = state.settings.monthView;
    firstWeek = weekStart(addDays(firstWeek, 3));
    weekdays.replaceChildren(...Array.from({ length: 7 }, (_, i) => { const day = (state.settings.weekStart + i) % 7, label = document.createElement('span'); label.textContent = '日月火水木金土'[day]; label.className = day === 0 ? 'holiday' : day === 6 ? 'saturday' : ''; return label; }));
    calendar.setAttribute('aria-label', `${state.settings.weekStart === 0 ? '日曜' : '月曜'}始まりのカレンダー`);
    for (const button of document.querySelectorAll('[data-week-start]')) button.setAttribute('aria-pressed', String(Number(button.dataset.weekStart) === state.settings.weekStart));
    for (const button of document.querySelectorAll('[data-month-view]')) button.setAttribute('aria-pressed', String((button.dataset.monthView === 'true') === state.settings.monthView));
    const { eventCount, fontSize } = state.settings, row = eventRowHeight();
    document.documentElement.style.setProperty('--event-font', fontSize + 'px'); document.documentElement.style.setProperty('--row-height', row + 'px'); document.documentElement.style.setProperty('--date-height', DATE_HEIGHT + 'px'); document.documentElement.style.setProperty('--week-height', DATE_HEIGHT + row * eventCount + WEEK_FOOTER + 'px');
    $('event-count').textContent = eventCount; $('font-size').textContent = fontSize + 'px';
    for (const button of document.querySelectorAll('[data-setting]')) { const key = button.dataset.setting, n = state.settings[key] + Number(button.dataset.step); button.disabled = n < (key === 'eventCount' ? 1 : 9) || n > 20; }
    fitMonthView();
  }
  function eventButton(event) {
    const button = document.createElement('button'), text = document.createElement('span'); button.type = 'button'; button.className = 'event' + (event.done ? ' done' : ''); button.dataset.id = event.id; button.dataset.selected = String(event.id === selectedId); paintEvent(button, event.color); button.setAttribute('aria-label', `${event.title} ${event.start}〜${event.end}${event.done ? ' 完了済み' : ''}`); text.textContent = event.title; button.append(text); return button;
  }
  function makeWeek(start) {
    const week = document.createElement('section'), days = document.createElement('div'), layer = document.createElement('div'); week.className = 'week'; week.dataset.start = start; days.className = 'days'; layer.className = 'week-events';
    const end = addDays(start, 6), now = today(), dates = Array.from({ length: 7 }, (_, i) => addDays(start, i));
    for (const date of dates) {
      const d = dateOf(date), button = document.createElement('button'), label = document.createElement('span'); button.type = 'button'; button.className = 'day'; button.dataset.date = date; label.textContent = d.getDate(); button.setAttribute('aria-label', fullDate(date, true)); button.setAttribute('aria-pressed', String(date === selectedDate));
      if (d.getDay() === 6) button.classList.add('saturday'); if (d.getDay() === 0 || holidays(d.getFullYear()).has(date)) button.classList.add('holiday');
      if (d.getDate() <= 7) button.classList.add('month-edge'); if (d.getDate() === 1) button.classList.add('month-start'); if (date === now) button.setAttribute('aria-current', 'date'); button.append(label); days.append(button);
    }
    const slots = Array(displayEventCount()).fill(0), hidden = Array.from({ length: 7 }, () => []);
    for (const event of state.events.filter(e => e.start <= end && e.end >= start).sort((a, b) => a.start.localeCompare(b.start) || a.createdAt - b.createdAt || a.id.localeCompare(b.id))) {
      const from = Math.max(0, diff(event.start, start)), to = Math.min(6, diff(event.end, start)), mask = ((1 << (to - from + 1)) - 1) << from, lane = slots.findIndex(value => !(value & mask));
      if (lane < 0) { for (let i = from; i <= to; i++) hidden[i].push(event); continue; }
      slots[lane] |= mask; const button = eventButton(event); button.style.gridColumn = `${from + 1} / ${to + 2}`; button.style.gridRow = String(lane + 1); layer.append(button);
    }
    week.append(days, layer); const row = eventRowHeight();
    hidden.forEach((events, i) => { if (!events.length) return; const button = document.createElement('button'); button.type = 'button'; button.className = 'more'; button.dataset.more = dates[i]; button.textContent = `＋${events.length}`; button.style.cssText = state.settings.monthView ? `left:calc(${(i + 1) * 100 / 7}% - 24px);width:24px;top:4px;font-size:${Math.min(11, 24 / (String(events.length).length * .65 + 1))}px` : `left:${i * 100 / 7}%;width:${100 / 7}%;top:${DATE_HEIGHT + row * displayEventCount()}px`; week.append(button); });
    const middle = dates.find(date => date.slice(8) === '15');
    if (middle) { const mark = document.createElement('span'); mark.className = 'month-mark'; const label = document.createElement('span'), unit = document.createElement('span'); label.textContent = Number(middle.slice(5, 7)); unit.className = 'month-unit'; unit.textContent = '\u6708'; label.append(unit); mark.append(label); mark.setAttribute('aria-hidden', 'true'); week.append(mark); }
    return week;
  }
  function visibleWeek() {
    const r = calendar.getBoundingClientRect(), hit = document.elementFromPoint(r.left + 4, r.top + 4)?.closest('.week'); if (hit) return hit;
    const list = weeks.children; let low = 0, high = list.length - 1;
    while (low < high) { const mid = (low + high) >> 1; if (list[mid].offsetTop + list[mid].offsetHeight <= calendar.scrollTop) low = mid + 1; else high = mid; }
    return list[low + 1] && list[low + 1].offsetTop <= calendar.scrollTop + 4 ? list[low + 1] : list[low];
  }
  function render(preserve = true, snapshot = null) {
    const anchor = preserve ? visibleWeek() : null, date = snapshot?.date || anchor?.dataset.start, top = snapshot?.top ?? anchor?.getBoundingClientRect().top;
    const fragment = document.createDocumentFragment(); for (let i = 0; i < weekCount; i++) fragment.append(makeWeek(addDays(firstWeek, i * 7))); weeks.replaceChildren(fragment);
    if (date) { const same = weeks.querySelector(`[data-start="${weekStart(date)}"]`); if (same) calendar.scrollTop += same.getBoundingClientRect().top - top; }
    updateActions(); updateMonth();
  }
  const fullDate = (date, western = false) => `${eraYear(date)}${western ? ` (${Number(date.slice(0,4))})` : ''}${Number(date.slice(5, 7))}月${Number(date.slice(8, 10))}日`;
  function updateMonth() {
    const list = weeks.children; if (!list.length) return;
    const reference = calendar.scrollTop + weekdays.getBoundingClientRect().bottom - calendar.getBoundingClientRect().top;
    let low = 0, high = list.length - 1;
    while (low < high) { const mid = (low + high + 1) >> 1; if (list[mid].offsetTop <= reference) low = mid; else high = mid - 1; }
    // 月初の境界線は1日を含む週の上端。週末の日付から、その線が示す年月を取得する。
    const activeDate = drag?.target || selectedDate;
    const date = validDate(activeDate) ? activeDate : addDays(list[low].dataset.start, 6), heading = $('month-title'), month = `${Number(date.slice(5,7))}月`, basic = validDate(activeDate) ? fullDate(date) : eraYear(date) + month;
    const combined = validDate(activeDate) ? fullDate(date, true) : `${eraYear(date)} (${Number(date.slice(0,4))})${month}`, style = getComputedStyle(heading);
    titleMeasure.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const title = titleMeasure.measureText(combined).width <= heading.parentElement.clientWidth - 120 ? combined : basic;
    heading.dataset.date = date; heading.title = fullDate(date, true);
    if ($('month-title').textContent !== title) $('month-title').textContent = title;
  }
  function extend() {
    const height = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--week-height')), anchor = visibleWeek(), top = anchor?.getBoundingClientRect().top;
    if (calendar.scrollTop < height * 5 && firstWeek > '1901-01-01') { const fragment = document.createDocumentFragment(); firstWeek = addDays(firstWeek, -26 * 7); for (let i = 0; i < 26; i++) fragment.append(makeWeek(addDays(firstWeek, i * 7))); weeks.prepend(fragment); weekCount += 26; if (weekCount > 131) { for (let i = 0; i < 26; i++) weeks.lastElementChild.remove(); weekCount -= 26; } }
    else if (calendar.scrollTop + calendar.clientHeight > calendar.scrollHeight - height * 5 && addDays(firstWeek, weekCount * 7) < '2150-01-01') { const fragment = document.createDocumentFragment(); for (let i = 0; i < 26; i++) fragment.append(makeWeek(addDays(firstWeek, (weekCount + i) * 7))); weeks.append(fragment); weekCount += 26; if (weekCount > 131) { for (let i = 0; i < 26; i++) weeks.firstElementChild.remove(); firstWeek = addDays(firstWeek, 26 * 7); weekCount -= 26; } }
    if (anchor?.isConnected) calendar.scrollTop += anchor.getBoundingClientRect().top - top;
  }
  calendar.addEventListener('scroll', () => { if (frame) return; frame = requestAnimationFrame(() => { frame = 0; if (!drag) extend(); updateMonth(); }); }, { passive: true });
  function updateActions() { const event = state.events.find(e => e.id === selectedId); $('event-actions').hidden = !event; $('selected-title').textContent = event?.title || ''; $('add').hidden = !!event || !validDate(selectedDate); $('paste').hidden = !clipboard || !!event; $('cancel-copy').hidden = !clipboard || !!event; $('paste').disabled = !validDate(selectedDate); positionUndo(); document.querySelector('[data-action="done"] span').textContent = event?.done ? '未完了' : '完了'; }
  function alignMonth(date) {
    const start = weekStart(date.slice(0, 7) + '-01');
    if (!weeks.querySelector(`[data-start="${start}"]`)) { firstWeek = addDays(start, -26 * 7); weekCount = 79; render(false); }
    calendar.scrollTop = weeks.querySelector(`[data-start="${start}"]`).offsetTop; updateMonth();
  }
  function selectEvent(id, date) { const event = state.events.find(e => e.id === id); if (!event) return; selectedId = id; selectedDate = validDate(date) && date >= event.start && date <= event.end ? date : event.start; render(); }
  weeks.addEventListener('click', event => {
    if (performance.now() < suppressClickUntil) return;
    const bar = event.target.closest('.event'), more = event.target.closest('[data-more]'), day = event.target.closest('[data-date]');
    if (bar) selectEvent(bar.dataset.id, hitDate(event.clientX, event.clientY));
    else if (more) { const date = more.dataset.more; $('overflow-title').textContent = fullDate(date); $('overflow-events').replaceChildren(...state.events.filter(e => e.start <= date && e.end >= date).map(eventButton)); $('overflow').showModal(); }
    else if (day) { selectedDate = selectedDate === day.dataset.date && !selectedId ? '' : day.dataset.date; selectedId = ''; render(); }
  });
  $('overflow-events').addEventListener('click', event => { const bar = event.target.closest('.event'); if (bar) { $('overflow').close(); selectEvent(bar.dataset.id, $('overflow-title').textContent); } });
  for (const button of document.querySelectorAll('[data-close]')) button.addEventListener('click', () => button.closest('dialog').close());
  function openEditor(event = null, range = null) {
    draft = event ? { ...event } : { id: crypto.randomUUID(), title: '', start: range?.start || selectedDate || today(), end: range?.end || selectedDate || today(), color: 0, done: false, createdAt: Date.now() };
    $('event-form').reset();
    $('editor-title').textContent = event ? '編集' : '追加'; $('event-title').value = draft.title; $('event-period').textContent = draft.start === draft.end ? fullDate(draft.start, true) : `${fullDate(draft.start, true)} 〜\n${fullDate(draft.end, true)}`; $('editor-error').textContent = ''; renderColors(); $('editor').showModal();
    $('event-title').setSelectionRange(0, 0); $('event-title').scrollTop = 0;
  }
  function renderColors() { $('colors').replaceChildren(...COLORS.map((color, index) => { const button = document.createElement('button'); button.type = 'button'; button.dataset.color = index; paintEvent(button, index); button.textContent = draft.color === index ? '✓' : ''; button.setAttribute('aria-label', `背景色 ${index + 1}`); button.setAttribute('aria-pressed', String(draft.color === index)); return button; })); }
  $('colors').addEventListener('click', event => { const button = event.target.closest('[data-color]'); if (button) { draft.color = Number(button.dataset.color); renderColors(); } });
  $('go-today').addEventListener('click', () => {
    finishDrag(true); selectedDate = ''; selectedId = ''; const date = today(), start = weekStart(state.settings.monthView ? date.slice(0, 7) + '-01' : date), beforeNextMonth = addDays(start, 6).slice(0, 7) !== date.slice(0, 7), week = weeks.querySelector(`[data-start="${start}"]`);
    if (!week || beforeNextMonth && week.offsetTop === 0) { firstWeek = addDays(start, -26 * 7); weekCount = 79; }
    render(false); calendar.scrollTop = weeks.querySelector(`[data-start="${start}"]`).offsetTop - (beforeNextMonth ? 1 : 0); updateMonth();
  });
  function syncJumpWheel(wheel) {
    const index = Math.max(0, Math.min(wheel.children.length - 1, Math.round(wheel.scrollTop / 44))), option = wheel.children[index];
    wheel.querySelector('[aria-selected="true"]')?.setAttribute('aria-selected', 'false'); option.setAttribute('aria-selected', 'true'); wheel.setAttribute('aria-activedescendant', option.id);
    if (wheel.id === 'jump-month') updateJumpYears();
    return Number(option.dataset.value);
  }
  let jumpReference = '';
  function updateJumpYears() {
    const month = $('jump-month').querySelector('[aria-selected="true"]')?.dataset.value || '1';
    for (const option of $('jump-year').children) {
      const year = option.dataset.value, date = jumpReference.slice(0,7) === `${year}-${String(month).padStart(2,'0')}` ? jumpReference : `${year}-${String(month).padStart(2,'0')}-01`;
      option.textContent = `${eraYear(date)} (${year})`;
    }
  }
  for (const [id, values, suffix] of [['jump-year', Array.from({ length: 251 }, (_, i) => 1900 + i), '\u5e74'], ['jump-month', Array.from({ length: 12 }, (_, i) => i + 1), '\u6708']]) {
    const wheel = $(id);
    for (const value of values) { const option = document.createElement('div'); option.id = id + '-' + value; option.dataset.value = value; option.setAttribute('role', 'option'); option.setAttribute('aria-selected', 'false'); option.textContent = id === 'jump-year' ? `${eraYear(`${value}-01-01`)} (${value})` : value + suffix; wheel.append(option); }
    wheel.addEventListener('scroll', () => syncJumpWheel(wheel), { passive: true });
    wheel.addEventListener('click', event => { const option = event.target.closest('[role="option"]'); if (option) { wheel.scrollTop = [...wheel.children].indexOf(option) * 44; syncJumpWheel(wheel); } });
    wheel.addEventListener('keydown', event => { const steps = { ArrowUp: -1, ArrowDown: 1, Home: -251, End: 251 }; if (event.key in steps) { event.preventDefault(); wheel.scrollTop += steps[event.key] * 44; syncJumpWheel(wheel); } });
  }
  function openMonthJump() {
    finishDrag(true);
    jumpReference = $('month-title').dataset.date; const parts = jumpReference.split('-');
    $('month-jump').showModal();
    for (const [id, value] of [['jump-year', Number(parts[0])], ['jump-month', Number(parts[1])]]) { const wheel = $(id), index = [...wheel.children].findIndex(option => Number(option.dataset.value) === value); wheel.scrollTop = Math.max(0, index) * 44; syncJumpWheel(wheel); }
  }
  $('month-title').addEventListener('click', openMonthJump);
  $('month-title').addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openMonthJump(); } });
  $('jump-form').addEventListener('submit', event => {
    event.preventDefault(); const year = syncJumpWheel($('jump-year')), month = syncJumpWheel($('jump-month')), date = `${year}-${String(month).padStart(2, '0')}-01`;
    selectedId = ''; selectedDate = date; firstWeek = addDays(weekStart(date), -26 * 7); weekCount = 79; $('month-jump').close(); render(false); calendar.scrollTop = weeks.querySelector(`[data-start="${weekStart(date)}"]`).offsetTop; updateMonth();
  });
  $('add').addEventListener('click', () => openEditor());
  $('cancel-copy').addEventListener('click', () => { clipboard = null; updateActions(); });
  $('paste').addEventListener('click', () => {
    if (!clipboard || !validDate(selectedDate)) return;
    const end = addDays(selectedDate, diff(clipboard.end, clipboard.start));
    if (!validDate(end)) { notify('貼り付け先の期間を確認してください。'); return; }
    const next = structuredClone(state); next.events.push({ ...clipboard, id: crypto.randomUUID(), start: selectedDate, end, done: false, createdAt: Date.now() });
    if (commit(next, true)) render();
  });
  $('event-form').addEventListener('submit', event => { event.preventDefault(); if (!draft) return; const title = $('event-title').value.trim(); if (!title) { $('editor-error').textContent = 'タイトルを入力してください。'; return; } const next = structuredClone(state), index = next.events.findIndex(e => e.id === draft.id), record = { ...draft, title }; if (index < 0) next.events.push(record); else next.events[index] = record; if (!commit(next, true)) return; selectedId = ''; draft = null; $('editor').close(); render(); });
  $('editor').addEventListener('close', () => { if ($('editor').open) return; draft = null; $('event-form').reset(); clearRangePreview(); });
  $('event-actions').addEventListener('click', event => { const action = event.target.closest('[data-action]')?.dataset.action, record = state.events.find(e => e.id === selectedId); if (!action || !record) return; if (action === 'edit') openEditor(record); else if (action === 'copy') { clipboard = structuredClone(record); selectedId = ''; selectedDate = ''; render(); } else if (action === 'close') { selectedId = ''; selectedDate = ''; render(); } else if (action === 'done') { const next = structuredClone(state); next.events.find(e => e.id === selectedId).done = !record.done; if (commit(next, true)) render(); } else if (action === 'delete' && confirm('この予定を削除しますか？')) { const next = structuredClone(state); next.events = next.events.filter(e => e.id !== selectedId); if (commit(next, true)) { selectedId = ''; render(); } } });
  $('open-settings').addEventListener('click', () => { cancelGesture(); $('settings').hidden = false; settingsStatus(''); });
  $('back').addEventListener('click', () => { $('settings').hidden = true; });
  for (const button of document.querySelectorAll('[data-week-start]')) button.addEventListener('click', () => {
    const value = Number(button.dataset.weekStart); if (value === state.settings.weekStart) return;
    finishDrag(true); const anchor = visibleWeek(), snapshot = anchor && { date: anchor.dataset.start, top: anchor.getBoundingClientRect().top }, next = structuredClone(state);
    next.settings.weekStart = value; if (commit(next)) { applySettings(); render(true, snapshot); if (state.settings.monthView) alignMonth(selectedDate || addDays(snapshot?.date || today(), 6)); }
  });
  for (const button of document.querySelectorAll('[data-month-view]')) button.addEventListener('click', () => {
    const value = button.dataset.monthView === 'true'; if (value === state.settings.monthView) return;
    finishDrag(true); const anchor = visibleWeek(), snapshot = anchor && { date: anchor.dataset.start, top: anchor.getBoundingClientRect().top }, date = selectedDate || addDays(snapshot?.date || today(), 6), next = structuredClone(state);
    next.settings.monthView = value; if (commit(next)) { applySettings(); render(true, snapshot); if (value) alignMonth(date); }
  });
  for (const button of document.querySelectorAll('[data-setting]')) button.addEventListener('click', () => { const next = structuredClone(state), key = button.dataset.setting, value = next.settings[key] + Number(button.dataset.step); if (value < (key === 'eventCount' ? 1 : 9) || value > 20) return; const anchor = visibleWeek(), snapshot = anchor && { date: anchor.dataset.start, top: anchor.getBoundingClientRect().top }; next.settings[key] = value; if (commit(next)) { applySettings(); render(true, snapshot); } });
  const BACKUP_KEY = 'oyasumi:calendar:lastBackup';
  function settingsStatus(text, success = false) { $('settings-status').textContent = text; $('settings-status').classList.toggle('success', success); }
  $('calendar-sync').addEventListener('click', () => {
    settingsStatus('');
    try {
      const saved = localStorage.getItem(KEY);
      if (saved === null) throw new Error('保存データがありません。');
      const current = validate(JSON.parse(saved));
      // Stored end dates are inclusive; the all-day handoff uses the next midnight in Japan.
      const events = current.events.map(({ id, title, start, end }) => ({ id, title, start: `${start}T00:00:00+09:00`, end: `${addDays(end, 1)}T00:00:00+09:00` }));
      const text = JSON.stringify({ events, ids: events.map(event => event.id) }), link = document.createElement('a');
      link.href = `shortcuts://run-shortcut?name=${encodeURIComponent('自作カレンダー同期')}&input=text&text=${encodeURIComponent(text)}`;
      document.body.append(link); link.click(); link.remove();
      settingsStatus('ショートカットで同期結果・削除候補を確認してください。');
    } catch { settingsStatus('同期を中止しました。保存データを取得・検証できませんでした。'); }
  });
  function showBackupTime() {
    let at; try { at = localStorage.getItem(BACKUP_KEY); } catch {}
    $('last-backup').textContent = '最終バックアップ：' + (at && Number.isFinite(Date.parse(at)) ? new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', dateStyle: 'medium', timeStyle: 'medium', hourCycle: 'h23' }).format(new Date(at)) : '未作成');
  }
  function rememberBackup(at) { try { localStorage.setItem(BACKUP_KEY, at); } catch { notify('バックアップ日時を端末に保存できませんでした。'); } showBackupTime(); }
  function downloadBackup(file) { const url = URL.createObjectURL(file), link = document.createElement('a'); link.href = url; link.download = file.name; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); }
  showBackupTime();
  $('backup').addEventListener('click', async () => {
    if ($('backup').disabled) return; $('backup').disabled = true; settingsStatus('');
    try {
      const now = new Date(), at = now.toISOString(), stamp = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(now).replace(/\D/g, '');
      const file = new File([JSON.stringify({ ...state, backedUpAt: at }, null, 2)], `calendar-${stamp.slice(0, 8)}-${stamp.slice(8)}.json`, { type: 'application/json' });
      let shared = false;
      try { if (navigator.share && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); shared = true; } }
      catch (error) { if (error.name === 'AbortError') { settingsStatus('バックアップをキャンセルしました。'); return; } }
      if (!shared) downloadBackup(file);
      rememberBackup(at); settingsStatus('バックアップファイルを作成しました', true);
    } catch { settingsStatus('バックアップを作成できませんでした。'); }
    finally { $('backup').disabled = false; }
  });
  $('restore').addEventListener('change', async event => {
    const file = event.target.files[0]; if (!file || event.target.disabled) return; event.target.disabled = true; settingsStatus('');
    try {
      if (file.size > 64 * 1024 * 1024) throw new Error('ファイルが大きすぎます。');
      const data = JSON.parse(await file.text()), next = validate(data);
      if (!confirm(`予定${next.events.length}件と設定を復元します。現在の予定${state.events.length}件・設定を上書きしますか？`)) return;
      if (!commit(next)) { settingsStatus('復元できませんでした。元のデータを保持しています。'); return; }
      selectedId = ''; selectedDate = ''; clipboard = null; applySettings(); render();
      if (typeof data.backedUpAt === 'string' && Number.isFinite(Date.parse(data.backedUpAt))) rememberBackup(data.backedUpAt);
      settingsStatus('復元が完了しました', true);
    } catch (error) { settingsStatus(error instanceof SyntaxError ? 'JSONファイルの形式を確認してください。' : error.message); }
    finally { event.target.value = ''; event.target.disabled = false; }
  });
  function hitDate(x, y) { const week = document.elementFromPoint(x, y)?.closest('.week'); if (!week) return null; const r = week.getBoundingClientRect(), column = Math.max(0, Math.min(6, Math.floor((x - r.left) / (r.width / 7)))); return addDays(week.dataset.start, column); }
  function cancelGesture() { if (gesture) clearTimeout(gesture.timer); gesture = null; }
  function clearRangePreview() { for (const band of weeks.querySelectorAll('.range-preview')) band.remove(); for (const week of weeks.querySelectorAll('[data-creating]')) delete week.dataset.creating; }
  function showRangePreview(start, end, record = null) {
    clearRangePreview();
    if (!displayEventCount()) return;
    for (const week of weeks.children) {
      const first = week.dataset.start; if (first > end || addDays(first, 6) < start) continue;
      const from = Math.max(0, diff(start, first)) + 1, to = Math.min(6, diff(end, first)) + 2, layer = week.querySelector('.week-events'), bars = [...layer.querySelectorAll('.event')].filter(bar => !record || bar.dataset.id !== record.id);
      let lane = 1; while (lane < displayEventCount() && bars.some(bar => +bar.style.gridRowStart === lane && +bar.style.gridColumnStart < to && +bar.style.gridColumnEnd > from)) lane++;
      const band = document.createElement('div'), text = document.createElement('span'); band.className = 'event range-preview' + (record?.done ? ' done' : ''); band.style.gridColumn = `${from} / ${to}`; band.style.gridRow = lane; paintEvent(band, record?.color ?? 0); band.dataset.selected = String(!!record); text.textContent = record?.title || ''; band.append(text); band.setAttribute('aria-hidden', 'true'); layer.append(band); week.dataset.creating = 'true';
    }
  }
  function beginGesture(target, x, y, pointer) {
    const bar = target.closest('.event'), day = target.closest('.day'); if (!bar && !day) return; const record = bar && state.events.find(e => e.id === bar.dataset.id); if (bar && !record) return;
    cancelGesture(); const date = hitDate(x, y); if (!date) return; gesture = { id: record?.id, create: !bar, x, y, lastX: x, lastY: y, date, pointer, rect: bar?.getBoundingClientRect(), selected: !!record && selectedId === record.id }; gesture.timer = setTimeout(startDrag, gesture.create ? 320 : gesture.selected ? 180 : 420);
  }
  function startDrag() {
    if (!gesture || drag) return; const record = gesture.create ? { start: gesture.date, end: gesture.date, color: 0, title: '' } : state.events.find(e => e.id === gesture.id); if (!record) return;
    const preview = document.createElement('div'); preview.className = 'event drag-preview' + (record.done ? ' done' : ''); preview.hidden = gesture.create || gesture.selected; paintEvent(preview, record.color); const title = document.createElement('span'); title.textContent = record.title; preview.append(title); if (gesture.rect) { preview.style.width = gesture.rect.width + 'px'; preview.style.height = gesture.rect.height + 'px'; } document.body.append(preview);
    drag = { ...gesture, record, preview, start: record.start, end: record.end, target: '', anchor: gesture.create ? gesture.date : gesture.date === record.start && record.start !== record.end ? record.end : record.start };
    document.body.classList.add('dragging'); for (const bar of weeks.querySelectorAll('.event')) if (bar.dataset.id === record.id) { bar.classList.add('drag-source'); if (gesture.selected) bar.classList.add('resizing'); } moveDrag(gesture.lastX, gesture.lastY); autoScroll();
  }
  function moveDrag(x, y) {
    if (!drag) return; drag.lastX = x; drag.lastY = y; if (!drag.preview.hidden) drag.preview.style.transform = `translate3d(${x - (drag.x - drag.rect.left) - 1}px, ${y - (drag.y - drag.rect.top) - 4}px, 0)`; const target = hitDate(x, y); if (target === drag.target) return; if (drag.dropCell) delete drag.dropCell.dataset.drop; drag.dropCell = target ? weeks.querySelector(`.day[data-date="${target}"]`) : null; if (drag.dropCell) drag.dropCell.dataset.drop = 'true'; drag.target = target; updateMonth(); if (!target) return;
    if (drag.selected && drag.record.start !== drag.record.end) {
      if (drag.anchor === drag.record.end) { drag.start = target < drag.record.end ? target : drag.record.end; drag.end = drag.record.end; }
      else { drag.start = drag.record.start; drag.end = target > drag.record.start ? target : drag.record.start; }
    } else if (drag.selected || drag.create) { drag.start = target < drag.anchor ? target : drag.anchor; drag.end = target > drag.anchor ? target : drag.anchor; } else { const delta = diff(target, drag.date); drag.start = addDays(drag.record.start, delta); drag.end = addDays(drag.record.end, delta); }
    if (drag.create || drag.selected) showRangePreview(drag.start, drag.end, drag.selected ? drag.record : null);
  }
  function autoScroll() { if (!drag) return; const r = calendar.getBoundingClientRect(), y = drag.lastY, previousTop = calendar.scrollTop; if (Math.abs(drag.lastX - drag.x) > 8 || Math.abs(y - drag.y) > 8) { if (y < r.top + 24) calendar.scrollTop -= 7; else if (y > r.bottom - 65) calendar.scrollTop += 7; } if (calendar.scrollTop !== previousTop) moveDrag(drag.lastX, y); dragFrame = requestAnimationFrame(autoScroll); }
  function finishDrag(cancel = false) {
    if (!drag) { cancelGesture(); return; } const current = drag; drag = null; cancelAnimationFrame(dragFrame); current.preview.remove(); document.body.classList.remove('dragging'); suppressClickUntil = performance.now() + 450; cancelGesture();
    if (current.create) { clearRangePreview(); if (!cancel && validDate(current.start) && validDate(current.end)) { selectedId = ''; selectedDate = current.start; render(); showRangePreview(current.start, current.end); openEditor(null, current); } else render(); return; }
    if (!cancel && validDate(current.start) && validDate(current.end)) { const next = structuredClone(state), record = next.events.find(e => e.id === current.id); if (record) { record.start = current.start; record.end = current.end; if (commit(next, true)) { selectedId = current.id; selectedDate = current.target || record.start; } } }
    render();
  }
  function trackMove(x, y, event) {
    if (drag) { event.preventDefault(); moveDrag(x, y); return; } if (!gesture) return; gesture.lastX = x; gesture.lastY = y; const dx = Math.abs(x - gesture.x), dy = Math.abs(y - gesture.y);
    if ((gesture.selected || gesture.create) && dx > 8 && dx > dy * 1.2) { startDrag(); event.preventDefault(); moveDrag(x, y); }
    else if (Math.max(dx, dy) > 8) cancelGesture();
  }
  weeks.addEventListener('touchstart', event => { if (event.touches.length === 1) { const p = event.touches[0]; beginGesture(event.target, p.clientX, p.clientY, 'touch'); } else { cancelGesture(); finishDrag(true); } }, { passive: true });
  document.addEventListener('touchmove', event => { if (event.touches.length === 1) { const p = event.touches[0]; trackMove(p.clientX, p.clientY, event); } else finishDrag(true); }, { passive: false });
  document.addEventListener('touchend', event => { if (drag) { event.preventDefault(); finishDrag(); } else cancelGesture(); }, { passive: false });
  document.addEventListener('touchcancel', () => finishDrag(true), { passive: true });
  weeks.addEventListener('pointerdown', event => { if (event.pointerType !== 'touch' && event.button === 0) beginGesture(event.target, event.clientX, event.clientY, event.pointerId); });
  document.addEventListener('pointermove', event => { if (event.pointerType !== 'touch' && gesture?.pointer === event.pointerId) trackMove(event.clientX, event.clientY, event); });
  document.addEventListener('pointerup', event => { if (event.pointerType !== 'touch' && gesture?.pointer === event.pointerId) finishDrag(); });
  document.addEventListener('pointercancel', event => { if (event.pointerType !== 'touch') finishDrag(true); });
  document.addEventListener('click', event => { if (performance.now() < suppressClickUntil && !event.target.closest('dialog,#undo')) { event.preventDefault(); event.stopPropagation(); } }, true);
  weeks.addEventListener('contextmenu', event => { if (event.target.closest('.event,.day')) event.preventDefault(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) finishDrag(true); else for (const day of weeks.querySelectorAll('.day')) { if (day.dataset.date === today()) day.setAttribute('aria-current', 'date'); else day.removeAttribute('aria-current'); } });
  window.addEventListener('storage', event => { if (event.key !== KEY) return; clearUndo(); if (drag || draft) return; try { state = event.newValue ? validate(JSON.parse(event.newValue)) : empty(); selectedId = ''; applySettings(); render(); } catch { notify('別画面の保存データを確認してください。'); } });
  applySettings(); render(false); const initial = weeks.querySelector(`[data-start="${weekStart(today())}"]`); if (initial) calendar.scrollTop = initial.offsetTop - (addDays(initial.dataset.start, 6).slice(0, 7) !== today().slice(0, 7) ? 1 : 0); if (state.settings.monthView) alignMonth(today()); updateMonth();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
})();
