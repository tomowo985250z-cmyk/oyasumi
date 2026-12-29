(() => {
  const DAY = 465, AM = 225, PM = 240, KEY = 'oyasumi:leave-calculator:v1';
  const ids = ['initial-days', 'initial-hours', 'initial-minutes', 'used-days', 'am-half', 'pm-half', 'used-minutes'];
  const form = document.querySelector('#leave-form'), remaining = document.querySelector('#remaining'), result = document.querySelector('.result');
  const viewport = window.visualViewport, root = document.documentElement;
  const appearanceKey = 'oyasumi:leave-appearance:v1', appearanceMedia = matchMedia('(prefers-color-scheme: dark)');
  function applyAppearance() {
    const appearance = root.dataset.appearance || 'auto';
    root.dataset.theme = appearance === 'dark' || (appearance === 'auto' && appearanceMedia.matches) ? 'dark' : 'light';
    root.style.colorScheme = root.dataset.theme; root.style.backgroundColor = '';
    for (const button of document.querySelectorAll('#appearance-dialog [data-appearance]')) button.setAttribute('aria-pressed', String(button.dataset.appearance === appearance));
  }
  for (const button of document.querySelectorAll('.appearance-toggle')) button.addEventListener('click', () => { applyAppearance(); document.querySelector('#appearance-dialog').showModal(); });
  for (const button of document.querySelectorAll('#appearance-dialog [data-appearance]')) button.addEventListener('click', () => {
    root.dataset.appearance = button.dataset.appearance;
    try { localStorage.setItem(appearanceKey, root.dataset.appearance); } catch {}
    applyAppearance();
  });
  appearanceMedia.addEventListener('change', applyAppearance);
  window.addEventListener('storage', event => { if (event.key === appearanceKey) { root.dataset.appearance = ['light', 'dark'].includes(event.newValue) ? event.newValue : 'auto'; applyAppearance(); } });
  applyAppearance();
  const detail = document.querySelector('#remaining-minutes'), warning = document.querySelector('#warning');
  const preUsageBalance = document.querySelector('#pre-usage-balance');
  const usageSummary = document.querySelector('#usage-summary'), saveChanges = document.querySelector('#save-changes');
  let saveMessageTimer;
  function showSavedMessage() {
    clearTimeout(saveMessageTimer);
    saveChanges.textContent = '保存しました';
    saveMessageTimer = setTimeout(() => { saveChanges.textContent = '変更を保存'; }, 2000);
  }
  const usedHoursInput = document.querySelector('#used-hours-input'), usedMinutesInput = document.querySelector('#used-minutes-input');
  const carryoverSection = document.querySelector('#carryover-section'), editCarryover = document.querySelector('#edit-carryover'), confirmCarryover = document.querySelector('#confirm-carryover');
  const fields = Object.fromEntries(ids.map(id => [id, document.querySelector('#' + id)]));
  const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
  let carryoverConfigured = false;
  let ledger, ready = false, pendingRecord = null, pendingAdjustment = null, pendingEntry = null, pendingDelete = null;
  let resultHeight = 0;
  const syncResultHeight = () => {
    const height = (document.querySelector('main.wrap:not([hidden]) .result') || result).getBoundingClientRect().height;
    if (height && height !== resultHeight) {
      root.style.setProperty('--result-height', `${height}px`);
      resultHeight = height;
    }
  };
  let viewportTop = '', viewportFrame = 0;
  const syncViewportPosition = () => {
    const nextTop = `${viewport?.offsetTop || 0}px`;
    if (nextTop !== viewportTop) {
      result.style.setProperty('--viewport-top', nextTop);
      document.getElementById('comp-result').style.setProperty('--viewport-top', nextTop);
      viewportTop = nextTop;
    }
  };
  const queueViewportPosition = () => {
    if (viewportFrame) return;
    viewportFrame = requestAnimationFrame(() => { viewportFrame = 0; syncViewportPosition(); });
  };
  syncResultHeight();
  syncViewportPosition();
  new ResizeObserver(syncResultHeight).observe(result);
  viewport?.addEventListener('scroll', queueViewportPosition, { passive: true });
  viewport?.addEventListener('resize', () => { syncResultHeight(); queueViewportPosition(); }, { passive: true });
  const value = id => fields[id].value === '' ? null : Number(fields[id].value);
  const blank = id => fields[id].value === '';
  const read = id => value(id) ?? 0;
  const valid = id => {
    const v = value(id);
    const basic = v === null || (Number.isFinite(v) && (v >= 0 || (id === 'initial-days' && carryoverConfigured && carryoverSection.hidden)) && Number.isInteger(v) && (id === 'initial-minutes' ? v <= 45 && v % 15 === 0 : id === 'used-minutes' ? v % 15 === 0 : true));
    const durationParts = [usedHoursInput.value, usedMinutesInput.value].every((part, index) => part === '' || (Number.isFinite(Number(part)) && Number.isInteger(Number(part)) && Number(part) >= 0 && (index === 0 || (Number(part) <= 45 && Number(part) % 15 === 0))));
    return basic && (id !== 'used-minutes' || durationParts);
  };
  const format = minutes => { const sign = minutes < 0 ? '-' : ''; const n = Math.abs(minutes); const days = Math.floor(n / DAY); const rest = n % DAY; return sign + days + '日 ' + Math.floor(rest / 60) + '時間 ' + (rest % 60) + '分'; };
  function showUsedDuration() {
    const total = value('used-minutes');
    usedHoursInput.value = total === null || total === 0 || Math.floor(total / 60) === 0 ? '' : String(Math.floor(total / 60));
    usedMinutesInput.value = total === null || total === 0 ? '' : String(total % 60);
  }
  function syncUsedDuration() {
    if (usedHoursInput.value === '' && usedMinutesInput.value === '') fields['used-minutes'].value = '';
    else fields['used-minutes'].value = String((Number(usedHoursInput.value) || 0) * 60 + (Number(usedMinutesInput.value) || 0));
  }
  function calculate() {
    ids.forEach(id => fields[id].setCustomValidity(valid(id) ? '' : '正しい数値を入力してください。'));
    const invalid = ids.some(id => !valid(id));
    const initial = read('initial-days') * DAY + read('initial-hours') * 60 + read('initial-minutes');
    const used = read('used-days') * DAY + read('am-half') * AM + read('pm-half') * PM + read('used-minutes');
    usageSummary.firstElementChild.textContent = `今回の取得：${format(used).replaceAll(' ', '')}`;
    usageSummary.lastElementChild.textContent = `（${Math.floor(used / DAY)}日${(used % DAY) / 60}時間）`;
    saveChanges.dataset.hasUsage = ['used-days', 'am-half', 'pm-half'].some(id => !blank(id)) || usedHoursInput.value !== '' || usedMinutesInput.value !== '';
    ['used-days', 'am-half', 'pm-half', 'used-hours-input', 'used-minutes-input'].forEach(id => {
      const field = document.getElementById(id), filled = Number(field.value) > 0;
      field.dataset.filled = String(filled);
      if (field.classList.contains('half-toggle')) {
        field.textContent = filled ? '\u25cb' : '';
        field.setAttribute('aria-pressed', String(filled));
      }
    });
    const left = initial - used;
    const any = ids.some(id => !blank(id));
    preUsageBalance.textContent = format(initial);
    if (!any) { remaining.textContent = '—'; detail.textContent = '入力すると残数を計算します'; warning.hidden = true; result.dataset.balance = 'green'; return left; }
    remaining.textContent = format(left); detail.textContent = `残り ${format(left)}`;
    if (!invalid) result.dataset.balance = left < 30 * DAY ? 'green' : left < 40 * DAY ? 'yellow' : 'red';
    warning.hidden = !invalid && left >= 0;
    warning.textContent = invalid ? '入力値を確認してください（時間休・残分は15分単位）' : left < 0 ? `残数を ${Math.abs(left).toLocaleString()} 分超えています` : '';
    return left;
  }
  function showCarryoverEditor(editing) {
    carryoverSection.hidden = !editing;
    editCarryover.hidden = editing || !carryoverConfigured;
    form.dataset.carryoverHidden = String(!editing);
  }
  function setInitialBalance(total, clearUsage = true) {
    const days = Math.floor(total / DAY), rest = total % DAY;
    fields['initial-days'].value = String(days);
    fields['initial-hours'].value = String(Math.floor(rest / 60));
    fields['initial-minutes'].value = String(rest % 60);
    if (!clearUsage) return;
    ['used-days', 'am-half', 'pm-half'].forEach(id => { fields[id].value = ''; });
    fields['used-minutes'].value = '';
    usedHoursInput.value = '';
    usedMinutesInput.value = '';
  }
  if (saved) {
    if (Number.isInteger(saved.remainingMinutes) && (saved.remainingMinutes >= 0 || saved.ledger?.version === 1)) {
      carryoverConfigured = typeof saved.carryoverSet === 'boolean' ? saved.carryoverSet : ['initial-days', 'initial-hours', 'initial-minutes'].some(id => typeof saved[id] === 'string' && saved[id] !== '');
      setInitialBalance(saved.remainingMinutes);
    }
    else {
      ids.forEach(id => { if (typeof saved[id] === 'string') fields[id].value = saved[id]; });
      showUsedDuration();
      if (ids.every(valid)) {
        const initial = read('initial-days') * DAY + read('initial-hours') * 60 + read('initial-minutes');
        const used = read('used-days') * DAY + read('am-half') * AM + read('pm-half') * PM + read('used-minutes');
        carryoverConfigured = ['initial-days', 'initial-hours', 'initial-minutes'].some(id => fields[id].value !== '');
        setInitialBalance(carryoverConfigured ? initial - used : 0);
      }
    }
  }
  showUsedDuration();
  showCarryoverEditor(!carryoverConfigured);
  form.addEventListener('input', event => {
    if (event.target instanceof HTMLInputElement && event.target.type !== 'hidden') calculate();
  });
  form.addEventListener('change', event => {
    if (!(event.target instanceof HTMLSelectElement)) return;
    if (event.target === usedHoursInput || event.target === usedMinutesInput) syncUsedDuration();
    calculate();
  });
  ['am-half', 'pm-half'].forEach(id => {
    fields[id].addEventListener('click', () => {
      fields[id].value = read(id) ? '' : '1';
      calculate();
    });
  });
  editCarryover.addEventListener('click', () => {
    if (ready) openAdjustment();
  });
  confirmCarryover.addEventListener('click', () => {
    if (!ready || ids.some(id => !valid(id)) || !['initial-days', 'initial-hours', 'initial-minutes'].some(id => fields[id].value !== '')) return;
    openAdjustment(null, read('initial-days') * DAY + read('initial-hours') * 60 + read('initial-minutes'));
  });
  saveChanges.addEventListener('click', () => {
    calculate();
    if (!ready || !carryoverConfigured || ids.some(id => !valid(id)) || pendingRecord) return;
    const parts = ['used-days', 'am-half', 'pm-half'].map(id => fields[id].value).concat(usedHoursInput.value, usedMinutesInput.value);
    const minutes = partsMinutes(parts);
    if (!minutes) return;
    pendingRecord = { id: crypto.randomUUID(), revision: ledger.revision, parts, minutes };
    el('time-position').value = 'last';
    const time = (+parts[3] || 0) * 60 + (+parts[4] || 0);
    el('time-placement').hidden = !(+parts[0] && time);
    el('time-position').querySelector('[value="both"]').disabled = time < 30;
    el('first-time').replaceChildren(...Array.from({ length: Math.max(0, time / 15 - 1) }, (_, index) => new Option(`${Math.floor((index + 1) * 15 / 60)}時間${(index + 1) * 15 % 60}分`, String((index + 1) * 15))));
    el('first-time').value = String(Math.floor(time / 30) * 15);
    el('record-start').value = el('record-end').value = today();
    el('record-total').textContent = `取得量の合計：${format(minutes)}`;
    el('record-error').textContent = '';
    updateEndDate();
    el('record-dialog').showModal();
  });

  const el = id => document.getElementById(id);
  const localDate = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const today = () => localDate(new Date());
  const japanDateFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit' });
  const japanToday = () => japanDateFormat.format(new Date());
  const shortDate = (date, year = false) => `${year ? date.slice(0, 4) + '年' : ''}${Number(date.slice(5, 7))}月${Number(date.slice(8, 10))}日(${['日', '月', '火', '水', '木', '金', '土'][new Date(date + 'T12:00:00').getDay()]})`;
  const calendarJapaneseYear = new Intl.DateTimeFormat('ja-JP-u-ca-japanese', { era:'long', year:'numeric' });
  function calendarEraYear(date) { const parts = Object.fromEntries(calendarJapaneseYear.formatToParts(date).map(part => [part.type, part.value])); return `${parts.era}${parts.year === '1' ? '元' : parts.year}年`; }
  const calendarFullDate = (date, western = false) => `${calendarEraYear(new Date(date + 'T12:00:00'))}${western ? ` (${Number(date.slice(0,4))})` : ''}${shortDate(date)}`;
  function shortAmount(minutes, records = []) {
    const parts = records.length === 1 ? records[0].parts : null;
    if (parts && !+parts[0] && !+parts[3] && !+parts[4]) {
      if (+parts[1] === 1 && !+parts[2] && minutes === AM) return 'AM半休';
      if (+parts[2] === 1 && !+parts[1] && minutes === PM) return 'PM半休';
    }
    const days = Math.floor(minutes / DAY), rest = minutes % DAY;
    return (days ? `${days}日` : '') + (rest ? `${rest / 60}時間` : '') || '0日';
  }
  const calendar = el('calendar-dialog'), calendarViewport = el('calendar-slider'), track = el('calendar-track');
  let gesture, motion, suppressClick = false;
  let calendarTarget = '', calendarDate = '', calendarYear = 0, calendarMonth = 0, calendarSingleSelected = true;
  const fiscalYear = date => Number(date.slice(0, 4)) - (date.slice(5, 7) < '04' ? 1 : 0);
  const dateValid = date => /^\d{4}-\d{2}-\d{2}$/.test(date) && localDate(new Date(date + 'T12:00:00')) === date;
  const partsMinutes = parts => (+parts[0] || 0) * DAY + (+parts[1] || 0) * AM + (+parts[2] || 0) * PM + (+parts[3] || 0) * 60 + (+parts[4] || 0);
  const normalParts = minutes => [String(Math.floor(minutes / DAY)), '', '', String(Math.floor((minutes % DAY) / 60)), String((minutes % DAY) % 60)];
  const emptyParts = parts => parts.map(part => part === '0' ? '' : part);
  const readStorage = () => JSON.parse(localStorage.getItem(KEY) || 'null');
  const locked = task => navigator.locks ? navigator.locks.request('oyasumi:leave-calendar', task) : Promise.resolve().then(task);
  function loadLedger(data) {
    const configured = typeof data?.carryoverSet === 'boolean' ? data.carryoverSet : ['initial-days', 'initial-hours', 'initial-minutes'].some(id => typeof data?.[id] === 'string' && data[id] !== '');
    const base = Number.isInteger(data?.remainingMinutes) ? data.remainingMinutes : (Number(data?.['initial-days']) || 0) * DAY + (Number(data?.['initial-hours']) || 0) * 60 + (Number(data?.['initial-minutes']) || 0) - (Number(data?.['used-days']) || 0) * DAY - (Number(data?.['am-half']) || 0) * AM - (Number(data?.['pm-half']) || 0) * PM - (Number(data?.['used-minutes']) || 0);
    const book = data?.ledger?.version === 1 ? structuredClone(data.ledger) : { version: 1, revision: 0, sequence: 0, configured, baseMinutes: configured ? base : 0, startYear: fiscalYear(today()), records: [] };
    if (book.orderVersion !== 1) {
      // 既存の計算順を一度だけ固定し、移行時の残数を維持する。過去の記録日時は捏造しない。
      book.records.sort((a, b) => a.date.localeCompare(b.date) || (a.kind === 'annual' ? 0 : 1) - (b.kind === 'annual' ? 0 : 1) || a.sequence - b.sequence);
      book.records.forEach((record, index) => { record.orderId = index + 1; record.recordedAt ??= null; });
      book.sequence = Math.max(book.sequence, book.records.length);
      book.lastFiscalYear = Math.max(book.startYear, ...book.records.filter(record => record.kind === 'annual').map(record => Number(record.date.slice(0, 4))));
      book.orderVersion = 1;
    }
    return book;
  }
  function ensureFiscalYears(book) {
    if (!book.configured) return false;
    let changed = false;
    for (let year = book.lastFiscalYear + 1; year <= fiscalYear(today()); year++) {
      if (!book.records.some(record => record.id === `fiscal-${year}`)) insertRecord(book, { id: `fiscal-${year}`, kind: 'annual', date: `${year}-04-01`, reason: '年度繰越調整' });
      book.lastFiscalYear = year;
      changed = true;
    }
    return changed;
  }
  function replay(book) {
    let balance = book.baseMinutes;
    book.records.sort((a, b) => a.orderId - b.orderId);
    for (const record of book.records) {
      record.before = balance;
      if (record.kind === 'annual') record.delta = Math.min(balance, 30 * DAY) - balance;
      else if (record.kind === 'usage') record.delta = -record.minutes;
      balance += record.delta;
      record.after = balance;
    }
    return balance;
  }
  function persist(book, data) {
    const balance = replay(book), rest = balance - Math.floor(balance / DAY) * DAY;
    book.revision++;
    const snapshot = { ...data, 'initial-days': String(Math.floor(balance / DAY)), 'initial-hours': String(Math.floor(rest / 60)), 'initial-minutes': String(rest % 60), 'used-days': '', 'am-half': '', 'pm-half': '', 'used-minutes': '', remainingMinutes: balance, carryoverSet: book.configured, ledger: book };
    localStorage.setItem(KEY, JSON.stringify(snapshot));
    return balance;
  }
  function adopt(book, clearUsage = false) {
    ledger = book;
    carryoverConfigured = book.configured;
    if (carryoverConfigured) setInitialBalance(replay(book), clearUsage);
    showCarryoverEditor(!carryoverConfigured);
    calculate();
    renderHistory();
    if (calendar.open) renderCalendar();
  }
  async function transaction(revision, mutate, clearUsage = false) {
    return locked(() => {
      const data = readStorage(), book = loadLedger(data);
      if (book.revision !== revision) throw new Error('残数が別の操作で更新されました。閉じてから、もう一度入力してください。');
      ensureFiscalYears(book);
      replay(book);
      mutate(book);
      ensureFiscalYears(book);
      persist(book, data);
      adopt(book, clearUsage);
    });
  }
  async function refresh() {
    try {
      await locked(() => {
        const data = readStorage(), book = loadLedger(data);
        const changed = ensureFiscalYears(book);
        if (!data?.ledger || data.ledger.orderVersion !== 1 || changed) persist(book, data);
        if (!ledger || book.revision !== ledger.revision) adopt(book);
        ready = true;
      });
      if (calendar.open) renderCalendar();
    } catch (error) { warning.hidden = false; warning.textContent = '保存データを更新できませんでした：' + error.message; }
  }
  function insertRecord(book, record) {
    if (book.records.some(item => item.id === record.id)) throw new Error('この記録は保存済みです。');
    const orderId = ++book.sequence;
    book.records.push({ ...record, sequence: orderId, orderId, recordedAt: new Date().toISOString() });
  }
  async function submitDialog(event, errorId, action) {
    event.preventDefault();
    const button = event.submitter || event.target.querySelector('[type="submit"]');
    if (button.disabled) return;
    button.disabled = true;
    el(errorId).textContent = '';
    try { await action(); } catch (error) { el(errorId).textContent = error.message; }
    finally { button.disabled = false; }
  }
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
  function selectedDates() { return [...el('record-dates').querySelectorAll('input:checked')].map(input => input.value); }
  const workingDay = date => date.getDay() !== 0 && date.getDay() !== 6 && !holidays(date.getFullYear()).has(localDate(date));
  function dailyAllocation(parts, position, firstTime) {
    const [days, am, pm, hours, minutes] = parts.map(part => Number(part) || 0), time = hours * 60 + minutes;
    const halves = Array.from({ length: Math.max(am, pm) }, (_, index) => [0, index < am ? 1 : 0, index < pm ? 1 : 0, 0, 0]);
    const addTime = (slots, amount) => {
      for (let index = 0; amount > 0; index++) {
        if (!slots[index]) slots.push([0, 0, 0, 0, 0]);
        const taken = Math.min(DAY - partsMinutes(slots[index]), amount), total = slots[index][3] * 60 + slots[index][4] + taken;
        slots[index][3] = Math.floor(total / 60); slots[index][4] = total % 60; amount -= taken;
      }
      return slots;
    };
    const full = Array.from({ length: days }, () => [1, 0, 0, 0, 0]);
    let slots;
    const timeLast = (slots, first = false) => slots.sort((a, b) => (Number(!!(a[3] || a[4])) - Number(!!(b[3] || b[4]))) * (first ? -1 : 1));
    if (days && time && position === 'both') slots = [...addTime([], firstTime), ...full, ...timeLast(addTime(halves, time - firstTime))];
    else {
      const partial = addTime(halves, time);
      if (days && time) timeLast(partial, position === 'first');
      slots = days && time && position === 'first' ? [...partial, ...full] : [...full, ...partial];
    }
    return slots.map(parts => ({ parts: emptyParts(parts.map(String)), minutes: partsMinutes(parts) }));
  }
  function recordAllocation() {
    return dailyAllocation(pendingRecord.parts, el('time-position').value, Number(el('first-time').value));
  }
  function continuousDates(dates) {
    const selected = new Set(dates), sorted = [...selected].sort();
    if (selected.size !== dates.length) return false;
    if (!sorted.length) return true;
    for (const date = new Date(sorted[0] + 'T12:00:00'); localDate(date) <= sorted.at(-1); date.setDate(date.getDate() + 1)) {
      if (workingDay(date) && !selected.has(localDate(date))) return false;
    }
    return true;
  }
  function dailyUsageError(records, dates, compRecords = readComp().records) {
    for (const date of dates) {
      const daily = records.filter(record => record.kind === 'usage' && record.date === date).concat(compRecords.filter(record => record.kind === 'usage' && record.date === date).map(record => ({ minutes: compMinutes(record), parts: record.slot === 'am' ? ['', '1'] : record.slot === 'pm' ? ['', '', '1'] : ['1'] })));
      if (daily.reduce((total, record) => total + record.minutes, 0) > DAY) return `${date}の取得量が1日465分を超えています。`;
      if ([1, 2].some(index => daily.reduce((total, record) => total + (+record.parts?.[index] || 0), 0) > 1)) return `${date}の同じ半休区分は1回までです。`;
    }
    return '';
  }
  function dateSelectionError(dates, allocation) {
    if (!dateValid(el('record-start').value) || !dateValid(el('record-end').value) || el('record-end').value < el('record-start').value) return '開始日と終了日を確認してください。';
    if (!dates.length) return '取得日を1日以上選択してください。';
    if (dates.length !== allocation.length) return `選択日数（${dates.length}日）を必要日数（${allocation.length}日）に合わせてください。`;
    if (allocation.some(day => !Number.isInteger(day.minutes) || day.minutes <= 0 || day.minutes > DAY || day.minutes % 15) || allocation.reduce((total, day) => total + day.minutes, 0) !== pendingRecord.minutes) return '日別の取得量と合計を確認してください。';
    const time = (+pendingRecord.parts[3] || 0) * 60 + (+pendingRecord.parts[4] || 0);
    if (+pendingRecord.parts[0] && time && el('time-position').value === 'both' && !(+el('first-time').value > 0 && +el('first-time').value < time)) return '初日と最終日に15分以上ずつ振り分けてください。';
    if (!continuousDates(dates)) return '平日を飛ばす取得は、別の取得記録として保存してください。';
    return dailyUsageError([...ledger.records, ...dates.map((date, index) => ({ ...allocation[index], kind: 'usage', date }))], dates);
  }
  function renderDates() {
    const list = el('record-dates'), start = el('record-start').value, end = el('record-end').value;
    list.replaceChildren();
    if (!dateValid(start) || !dateValid(end) || end < start) { el('record-error').textContent = '開始日と終了日を確認してください。'; return; }
    const date = new Date(start + 'T12:00:00');
    for (let count = 0; localDate(date) <= end; count++, date.setDate(date.getDate() + 1)) {
      if (count >= 366) { list.replaceChildren(); el('record-error').textContent = '日付の範囲は366日以内で選択してください。'; return; }
      const label = document.createElement('label'), input = document.createElement('input'), text = document.createElement('span'), amount = document.createElement('strong');
      const holiday = holidays(date.getFullYear()).has(localDate(date)), weekday = date.getDay();
      input.type = 'checkbox'; input.value = localDate(date); input.checked = workingDay(date);
      if (holiday || weekday === 0) label.className = 'date-holiday';
      else if (weekday === 6) label.className = 'date-saturday';
      text.textContent = `${input.value}（${['日', '月', '火', '水', '木', '金', '土'][date.getDay()]}）`;
      label.append(input, text, amount); list.append(label);
    }
    updateAllocation();
  }
  function updateAllocation() {
    if (!pendingRecord) return;
    const dates = selectedDates(), allocation = recordAllocation();
    el('time-split').hidden = el('time-placement').hidden || el('time-position').value !== 'both';
    const time = (+pendingRecord.parts[3] || 0) * 60 + (+pendingRecord.parts[4] || 0) - Number(el('first-time').value);
    el('last-time').textContent = `最終日：${Math.floor(time / 60)}時間${time % 60}分`;
    el('record-total').textContent = `合計：${format(pendingRecord.minutes)} ／ 必要：${allocation.length}日・選択：${dates.length}日`;
    el('record-error').textContent = dateSelectionError(dates, allocation);
    let index = 0;
    for (const label of el('record-dates').children) {
      const selected = label.querySelector('input').checked;
      const day = selected ? allocation[index++] : null;
      label.querySelector('strong').textContent = selected ? (day ? format(day.minutes) : '配分なし') : '除外';
    }
    if (calendar.open) renderCalendar();
  }
  function updateEndDate() {
    const start = el('record-start').value;
    el('record-end').min = dateValid(start) ? start : '';
    if (pendingRecord && dateValid(start)) {
      const date = new Date(start + 'T12:00:00');
      let days = recordAllocation().length;
      while (true) {
        if (workingDay(date) && --days === 0) break;
        date.setDate(date.getDate() + 1);
      }
      el('record-end').value = localDate(date);
    }
    renderDates();
  }
  el('record-start').addEventListener('change', updateEndDate);
  el('time-position').addEventListener('change', updateEndDate);
  el('first-time').addEventListener('change', updateEndDate);
  el('record-end').addEventListener('change', renderDates);
  el('record-dates').addEventListener('change', updateAllocation);
  el('record-form').addEventListener('submit', event => submitDialog(event, 'record-error', async () => {
    if (!pendingRecord) return;
    const context = pendingRecord, dates = selectedDates(), allocation = recordAllocation();
    const error = dateSelectionError(dates, allocation);
    if (error) throw new Error(error);
    await transaction(context.revision, book => {
      if (pendingRecord !== context) throw new Error('保存をキャンセルしました。');
      dates.forEach((date, index) => {
        insertRecord(book, { id: `${context.id}-${index}`, group: context.id, kind: 'usage', date, ...allocation[index] });
      });
      const error = dailyUsageError(book.records, dates);
      if (error) throw new Error(error);
    }, true);
    pendingRecord = null;
    el('record-dialog').close(); showSavedMessage();
  }));
  function openAdjustment(record = null, initial = replay(ledger)) {
    pendingAdjustment = { id: record?.id || crypto.randomUUID(), revision: ledger.revision, editing: !!record };
    const total = record ? record.after : initial;
    el('adjust-date').value = record?.date || today();
    el('adjust-days').value = Math.max(0, Math.floor(total / DAY));
    el('adjust-hours').value = Math.max(0, Math.floor((total % DAY) / 60));
    el('adjust-minutes').value = Math.max(0, (total % DAY) % 60);
    el('adjust-reason').value = record?.reason || (carryoverConfigured ? '訂正' : '繰越');
    el('adjust-error').textContent = '';
    el('adjust-dialog').showModal();
  }
  el('adjust-form').addEventListener('submit', event => submitDialog(event, 'adjust-error', async () => {
    if (!pendingAdjustment) return;
    const context = pendingAdjustment, date = el('adjust-date').value, parts = ['days', 'hours', 'minutes'].map(part => Number(el('adjust-' + part).value));
    if (!dateValid(date) || parts.some(n => !Number.isInteger(n) || n < 0) || parts[2] > 45 || parts[2] % 15) throw new Error('日付と残数を確認してください。分は15分単位で入力してください。');
    const after = parts[0] * DAY + parts[1] * 60 + parts[2], reason = el('adjust-reason').value;
    if (!['年次付与', '繰越', '訂正'].includes(reason)) throw new Error('変更理由を選択してください。');
    await transaction(context.revision, book => {
      if (pendingAdjustment !== context) throw new Error('保存をキャンセルしました。');
      let record = book.records.find(item => item.id === context.id);
      if (context.editing && record?.kind !== 'adjustment') throw new Error('記録が見つかりません。');
      if (!record) { insertRecord(book, { id: context.id, kind: 'adjustment', date, delta: 0, reason }); record = book.records.find(item => item.id === context.id); }
      record.date = date; record.reason = reason; record.delta = 0;
      book.configured = true;
      ensureFiscalYears(book); replay(book);
      record.delta = after - record.before;
    });
    pendingAdjustment = null;
    el('adjust-dialog').close(); showSavedMessage();
  }));
  const partIds = ['used-days', 'am-half', 'pm-half', 'used-hours-input', 'used-minutes-input'];
  partIds.forEach((id, index) => {
    const label = document.createElement('label'), select = document.createElement('select');
    label.append(document.createTextNode(['使用日数', 'AM半休', 'PM半休', '使用時間', '使用分'][index]));
    select.id = `entry-part-${index}`;
    if (index === 1 || index === 2) select.replaceChildren(new Option('', ''), ...Array.from({ length: 5 }, (_, i) => new Option(String(i + 1))));
    else select.innerHTML = el(id).innerHTML;
    label.append(select); el('entry-parts').append(label);
  });
  function openEntry(record) {
    pendingEntry = { id: record.id, revision: ledger.revision };
    el('entry-date').value = record.date;
    const parts = record.parts || emptyParts(normalParts(record.minutes));
    parts.forEach((part, index) => { const select = el(`entry-part-${index}`); if (part && ![...select.options].some(option => option.value === part)) select.add(new Option(part, part)); select.value = part; });
    el('entry-total').textContent = format(record.minutes); el('entry-error').textContent = '';
    el('entry-dialog').showModal();
  }
  el('entry-parts').addEventListener('change', () => { el('entry-total').textContent = format(partsMinutes(partIds.map((id, index) => el(`entry-part-${index}`).value))); });
  el('entry-form').addEventListener('submit', event => submitDialog(event, 'entry-error', async () => {
    if (!pendingEntry) return;
    const context = pendingEntry, date = el('entry-date').value, parts = partIds.map((id, index) => el(`entry-part-${index}`).value), minutes = partsMinutes(parts);
    if (!dateValid(date) || !Number.isInteger(minutes) || minutes <= 0 || minutes > DAY || minutes % 15 || +parts[1] > 1 || +parts[2] > 1) throw new Error('取得日と取得量を確認してください。1日465分以内・同じ半休区分は1回までです。');
    await transaction(context.revision, book => {
      if (pendingEntry !== context) throw new Error('保存をキャンセルしました。');
      const record = book.records.find(item => item.id === context.id && item.kind === 'usage');
      if (!record) throw new Error('記録が見つかりません。');
      Object.assign(record, { date, parts, minutes });
      const error = dailyUsageError(book.records, [date]);
      if (error) throw new Error(error);
      if (record.group && !continuousDates(book.records.filter(item => item.kind === 'usage' && item.group === record.group).map(item => item.date))) throw new Error('平日を飛ばす取得は、別の取得記録として保存してください。');
    });
    pendingEntry = null; el('entry-dialog').close(); showSavedMessage();
  }));
  el('delete-form').addEventListener('submit', event => submitDialog(event, 'delete-error', async () => {
    if (!pendingDelete) return;
    const context = pendingDelete;
    await transaction(context.revision, book => {
      if (pendingDelete !== context) throw new Error('削除をキャンセルしました。');
      const index = book.records.findIndex(record => record.id === context.id && record.kind !== 'annual');
      if (index < 0) throw new Error('記録が見つかりません。');
      const [removed] = book.records.splice(index, 1);
      if (removed.group) {
        const siblings = book.records.filter(record => record.kind === 'usage' && record.group === removed.group).sort((a, b) => a.date.localeCompare(b.date));
        let previous = null, group = removed.group;
        for (const record of siblings) {
          if (previous && !continuousDates([previous, record.date])) group = crypto.randomUUID();
          record.group = group; previous = record.date;
        }
      }
    });
    pendingDelete = null; el('delete-dialog').close();
  }));
  document.querySelectorAll('dialog').forEach(dialog => {
    const clearPending = () => {
      if (dialog.id === 'record-dialog') pendingRecord = null;
      if (dialog.id === 'adjust-dialog') pendingAdjustment = null;
      if (dialog.id === 'entry-dialog') pendingEntry = null;
      if (dialog.id === 'delete-dialog') pendingDelete = null;
    };
    dialog.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => { clearPending(); dialog.close(); }));
    dialog.addEventListener('cancel', clearPending);
    dialog.addEventListener('close', () => { if (!dialog.open) clearPending(); });
  });
  const recordedDateFormat = new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  const recordLabel = record => `記録 #${record.orderId}｜${record.recordedAt ? recordedDateFormat.format(new Date(record.recordedAt)) : '日時不明（既存記録）'}`;
  function historyCard(records, compensatory = false) {
    const first = records[0], last = records.at(-1), dates = records.map(record => record.date).sort();
    const kind = compensatory ? first.kind === 'accrual' ? '代休発生' : first.kind === 'usage' ? '代休取得' : '残数調整' : first.kind === 'usage' ? '年休取得' : first.kind === 'annual' ? '年度繰越調整' : '残数調整';
    const amount = compensatory ? compFormat(Math.abs(records.reduce((sum, record) => sum + record.delta, 0))) : first.kind === 'usage' ? shortAmount(records.reduce((sum, record) => sum + record.minutes, 0), records) : shortAmount(Math.abs(first.delta));
    const summary = document.createElement('summary');
    const slot = compensatory && records.length === 1 && first.kind === 'usage' && first.units === 1 ? first.slot === 'am' ? ' AM半休' : ' PM半休' : '';
    const lines = [ `${first.kind === 'accrual' ? '勤務日' : first.kind === 'usage' ? '取得日' : '調整日'}：${shortDate(dates[0], true)}${dates[0] !== dates.at(-1) ? ' ～ ' + shortDate(dates.at(-1), true) : ''}`, `${kind}${slot}｜${amount}`, `変更後残数：${compensatory ? compFormat(last.after) : (last.after < 0 ? '−' : '') + shortAmount(Math.abs(last.after))}` ];
    if (first.kind === 'accrual') lines.splice(1, 0, [...new Set(records.map(record => record.content).filter(Boolean))].join('・') || '勤務内容なし');
    for (const [index, text] of lines.entries()) { const line = document.createElement(index === 0 ? 'strong' : 'span'); line.textContent = text; summary.append(line); }
    summary.dataset.kind = compensatory ? first.kind === 'usage' ? 'comp' : first.kind : first.kind;
    return summary;
  }
  function renderHistory() {
    if (!ledger) return;
    if (activeMode === 'comp') { renderCompHistory(); return; }
    const yearSelect = el('history-year'), selected = yearSelect.value;
    const years = [...new Set([fiscalYear(today()), ledger.startYear, ...ledger.records.map(record => fiscalYear(record.date))])].sort((a, b) => b - a);
    yearSelect.replaceChildren(new Option('すべて', ''), ...years.map(year => new Option(`${year}年度`, String(year))));
    yearSelect.value = selected === '' || years.includes(Number(selected)) ? selected : '';
    const records = ledger.records.filter(record => (!yearSelect.value || fiscalYear(record.date) === Number(yearSelect.value)) && (!el('history-month').value || record.date.slice(5, 7) === el('history-month').value));
    const list = el('history-list'); list.replaceChildren();
    if (!records.length) { const p = document.createElement('p'); p.textContent = 'この期間の履歴はありません。'; list.append(p); return; }
    const groups = [];
    for (const record of records) {
      const previous = groups.at(-1);
      if (record.kind === 'usage' && record.group && previous?.[0].kind === 'usage' && previous[0].group === record.group) previous.push(record);
      else groups.push([record]);
    }
    for (const records of groups) {
        let container = list;
        if (records.length > 1) {
          const details = document.createElement('details');
          details.append(historyCard(records)); list.append(details); container = details;
        }
        for (const record of records) {
          const article = document.createElement('article'), heading = document.createElement('strong'), description = document.createElement('p');
          heading.textContent = `${record.kind === 'usage' ? '取得日' : '変更日'}：${shortDate(record.date, true)}　${record.kind === 'usage' ? '取得：' + format(record.minutes) : record.kind === 'annual' ? '年度繰越調整' : '残数調整（' + record.reason + '）'}`;
          description.textContent = `${format(record.before)} → ${format(record.after)}（${record.delta >= 0 ? '+' : '−'}${format(Math.abs(record.delta))}）`;
          const meta = document.createElement('p'); meta.className = 'record-meta'; meta.textContent = recordLabel(record);
          article.dataset.orderId = record.orderId; article.append(heading, meta, description);
          if (record.kind !== 'annual') {
            const actions = document.createElement('div'); actions.className = 'history-actions';
            for (const action of ['edit', 'delete']) { const button = document.createElement('button'); button.type = 'button'; button.dataset.action = action; button.dataset.id = record.id; button.textContent = action === 'edit' ? '編集' : '削除'; actions.append(button); }
            article.append(actions);
          }
          const details = document.createElement('details'); details.append(historyCard([record]), article); container.append(details);
        }
    }
  }
  el('history-list').addEventListener('click', event => {
    if (activeMode === 'comp') return;
    const button = event.target.closest('button[data-id]');
    if (!button) return;
    const record = ledger.records.find(record => record.id === button.dataset.id);
    if (!record || record.kind === 'annual') return;
    if (button.dataset.action === 'edit') record.kind === 'usage' ? openEntry(record) : openAdjustment(record);
    else {
      pendingDelete = { id: record.id, revision: ledger.revision };
      el('delete-description').textContent = `${record.date} ${record.kind === 'usage' ? '取得 ' + format(record.minutes) : '残数調整（' + record.reason + '）'}`;
      el('delete-error').textContent = ''; el('delete-dialog').showModal();
    }
  });
  el('history-year').addEventListener('change', renderHistory);
  el('history-month').addEventListener('change', renderHistory);
  const COMP_KEY = 'oyasumi:comp-leave:v1';
  let activeMode = 'annual', compBook = readComp(), compDraft = null, compDelete = null, compCandidateContext = null, compMessageTimer;
  const compFormat = units => `${units < 0 ? '−' : ''}${Math.abs(units) === 1 ? '半日' : Math.floor(Math.abs(units) / 2) + '日' + (Math.abs(units) % 2 ? '半' : '')}`;
  // 代休は半日単位の整数で保存。分への換算は共有カレンダーの取得上限確認だけに使う。
  const compMinutes = record => record.units === 2 ? DAY : 240;
  function readComp() {
    const raw = localStorage.getItem(COMP_KEY);
    const book = raw ? JSON.parse(raw) : { version: 1, revision: 0, sequence: 0, records: [] };
    if (book.version !== 1 || !Array.isArray(book.records)) throw new Error('代休保存データの形式を確認してください。');
    return structuredClone(book);
  }
  function compReplay(book) {
    let balance = 0;
    book.records.sort((a, b) => a.orderId - b.orderId);
    for (const record of book.records) {
      record.before = balance;
      if (record.kind !== 'adjustment') record.delta = record.kind === 'accrual' ? record.units : -record.units;
      if (!Number.isSafeInteger(record.delta)) throw new Error('代休は日数・半日単位で入力してください。');
      balance += record.delta; record.after = balance;
      if (!Number.isSafeInteger(balance)) throw new Error('代休残数が入力可能な範囲を超えています。');
      if (balance < 0) throw new Error('代休残数が不足するため保存できません。発生記録・調整内容を確認してください。');
    }
    return balance;
  }
  function compAllocation() {
    return [
      ...Array.from({ length: Number(el('comp-days').value) || 0 }, () => ({ units: 2, slot: 'full' })),
      ...['am', 'pm'].filter(slot => Number(el(`comp-${slot}`).value) > 0).map(slot => ({ units: 1, slot }))
    ];
  }
  function compRender(clear = false) {
    if (clear) for (const id of ['comp-days', 'comp-am', 'comp-pm']) el(id).value = '';
    const balance = compReplay(compBook), used = compAllocation().reduce((sum, day) => sum + day.units, 0);
    el('comp-before').textContent = compFormat(balance); el('comp-remaining').textContent = compFormat(balance - used);
    el('comp-summary').textContent = `今回の取得：${compFormat(used)}`;
    el('comp-save').dataset.hasUsage = String(used > 0); el('comp-save').disabled = !used || used > balance;
    el('comp-warning').textContent = used > balance ? '代休残数が不足しています' : '';
    for (const id of ['comp-days', 'comp-am', 'comp-pm']) {
      const field = el(id), selected = Number(field.value) > 0; field.dataset.filled = String(selected);
      if (field.classList.contains('half-toggle')) { field.textContent = selected ? '○' : ''; field.setAttribute('aria-pressed', String(selected)); }
    }
    if (activeMode === 'comp' && !el('history-view').hidden) renderCompHistory();
  }
  function switchMode(mode) {
    if (!ready || document.querySelector('dialog[open]')) return;
    activeMode = mode;
    document.querySelector('main.wrap').hidden = mode !== 'annual'; el('comp-view').hidden = mode !== 'comp'; el('history-view').hidden = true;
    el('history-year').value = ''; el('history-month').value = '';
    compBook = readComp(); compRender(); calculate(); syncResultHeight();
  }
  el('open-comp').addEventListener('click', () => switchMode('comp'));
  el('open-annual').addEventListener('click', () => switchMode('annual'));
  el('comp-history').addEventListener('click', () => showHistory(true));
  el('comp-days').addEventListener('change', () => compRender());
  for (const id of ['comp-am', 'comp-pm']) el(id).addEventListener('click', () => { el(id).value = el(id).value ? '' : '1'; compRender(); });
  new ResizeObserver(syncResultHeight).observe(el('comp-result'));
  function compInsert(book, record, id = crypto.randomUUID()) {
    if (book.records.some(item => item.id === id)) throw new Error('この代休記録は保存済みです。');
    const orderId = ++book.sequence;
    book.records.push({ ...record, id, orderId, recordedAt: new Date().toISOString() });
  }
  async function compTransaction(context, mutate, clear = false) {
    await locked(() => {
      const book = readComp();
      if (book.revision !== context.revision) throw new Error('代休残数が別の操作で更新されました。閉じてから再入力してください。');
      if (compDraft !== context && compDelete !== context && compCandidateContext !== context) throw new Error('操作はキャンセルされました。');
      compReplay(book); mutate(book);
      const balance = compReplay(book);
      book.revision++; book.remainingUnits = balance;
      localStorage.setItem(COMP_KEY, JSON.stringify(book));
      compBook = book; compRender(clear);
      if (context === compCandidateContext && compDraft?.revision === context.revision) compDraft.revision = book.revision;
      if (calendar.open) renderCalendar();
    });
  }
  function compSaved() {
    clearTimeout(compMessageTimer); el('comp-save').textContent = '保存しました';
    compMessageTimer = setTimeout(() => { el('comp-save').textContent = '変更を保存'; }, 2000);
  }
  function compOpen(kind, record = null) {
    if (compDraft || document.querySelector('dialog[open]')) return;
    compBook = readComp(); compRender();
    compDraft = { id: crypto.randomUUID(), revision: compBook.revision, kind, recordId: record?.id, selected: new Map(), cache: new Map(), overrides: new Set(), defaultContent: '', allocation: kind === 'usage' ? compAllocation() : [] };
    el('comp-dialog').dataset.kind = kind;
    el('comp-title').textContent = ({ accrual: '代休発生', usage: '代休取得日を選択', adjustment: '代休残数調整', edit: '代休記録の編集' })[kind];
    el('comp-date-range').hidden = kind !== 'usage'; el('comp-pick-dates').hidden = !['accrual', 'usage'].includes(kind);
    el('comp-bulk').hidden = kind !== 'accrual'; el('comp-adjust-fields').hidden = kind !== 'adjustment'; el('comp-edit-fields').hidden = kind !== 'edit';
    el('comp-selected').hidden = !['accrual', 'usage'].includes(kind);
    el('comp-manage-candidates').hidden = !(kind === 'accrual' || (kind === 'edit' && record.kind === 'accrual'));
    el('comp-pick-dates').textContent = kind === 'usage' ? 'カレンダーで取得日を選択・解除' : 'カレンダーで勤務日を選択・解除';
    el('comp-bulk-content').value = '';
    if (kind === 'usage') { el('comp-start').value = japanToday(); compUpdateEnd(); }
    if (kind === 'adjustment') {
      const balance = record ? record.after : compReplay(compBook);
      compDraft.recordId = record?.id;
      el('comp-adjust-date').value = record?.date || japanToday(); el('comp-adjust-days').value = String(Math.floor(balance / 2));
      el('comp-adjust-halves').value = String(balance % 2); el('comp-adjust-reason').value = record?.reason || '';
    }
    if (kind === 'edit') {
      compDraft.recordKind = record.kind;
      el('comp-edit-date').value = record.date; el('comp-edit-content').value = record.content || ''; el('comp-edit-reason').value = record.reason || '';
      el('comp-edit-content').closest('label').hidden = record.kind !== 'accrual';
      el('comp-edit-reason').closest('label').hidden = record.kind === 'accrual';
      const options = record.kind === 'accrual' ? [['2', '1日勤務'], ['1', '半日勤務']] : [['full', '1日'], ['am', 'AM半休'], ['pm', 'PM半休']];
      el('comp-edit-units').replaceChildren(...options.map(([value, text]) => new Option(text, value)));
      el('comp-edit-units').value = record.kind === 'accrual' ? String(record.units) : record.slot;
    }
    compRenderSelected(); compRefreshCandidateWheels(); el('comp-dialog').showModal();
  }
  el('comp-accrue').addEventListener('click', () => compOpen('accrual'));
  el('comp-edit-balance').addEventListener('click', () => compOpen('adjustment'));
  el('comp-save').addEventListener('click', () => { if (!el('comp-save').disabled) compOpen('usage'); });
  function compUpdateEnd() {
    if (!compDraft || !dateValid(el('comp-start').value)) { compPreview(); return; }
    const date = new Date(el('comp-start').value + 'T12:00:00'); let count = compDraft.allocation.length;
    if (!count) return;
    while (true) { if (workingDay(date) && --count === 0) break; date.setDate(date.getDate() + 1); }
    el('comp-end').value = localDate(date); compSelectRange();
  }
  function compSelectRange() {
    if (!compDraft) return;
    compDraft.selected.clear();
    const start = el('comp-start').value, end = el('comp-end').value;
    if (dateValid(start) && dateValid(end) && start <= end) {
      const date = new Date(start + 'T12:00:00');
      for (let n = 0; n < 366 && localDate(date) <= end; n++, date.setDate(date.getDate() + 1)) if (workingDay(date)) compDraft.selected.set(localDate(date), {});
    }
    compRenderSelected();
  }
  el('comp-start').addEventListener('change', compUpdateEnd); el('comp-end').addEventListener('change', compSelectRange);
  function compDays() {
    if (!compDraft) return [];
    return [...compDraft.selected].sort(([a], [b]) => a.localeCompare(b)).map(([date, day], index) => ({ date, ...(compDraft.kind === 'usage' ? compDraft.allocation[index] : day) }));
  }
  function compRenderSelected() {
    const list = el('comp-selected'); list.replaceChildren();
    for (const day of compDays()) {
      const fieldset = document.createElement('fieldset'), heading = document.createElement('legend'); heading.textContent = shortDate(day.date, true); fieldset.append(heading);
      if (compDraft.kind === 'accrual') {
        const select = document.createElement('select'); select.setAttribute('aria-label', `${day.date} 勤務区分`); select.replaceChildren(new Option('1日勤務', '2'), new Option('半日勤務', '1')); select.value = String(day.units);
        select.dataset.filled = 'true';
        const label = document.createElement('label'); label.append('勤務区分', select); fieldset.append(label);
        select.addEventListener('change', () => { compDraft.selected.get(day.date).units = Number(select.value); compPreview(); });
        for (const [key, text] of [['content', '勤務内容']]) {
          const label = document.createElement('label'), input = document.createElement('input'); input.type = 'text'; input.value = day[key] || ''; label.append(text, input); fieldset.append(label);
          input.dataset.day = day.date;
          input.addEventListener('input', () => {
            compDraft.selected.get(day.date)[key] = input.value;
            if (input.parentElement.querySelector('select').value === '__common__') compDraft.overrides.delete(day.date);
            else compDraft.overrides.add(day.date);
          });
          compCandidateWheel(input, key);
        }
      } else { const text = document.createElement('p'); text.textContent = day.units ? `${compFormat(day.units)}${day.units === 1 ? day.slot === 'am' ? '（AM半休）' : '（PM半休）' : ''}` : '配分なし'; fieldset.append(text); }
      list.append(fieldset);
    }
    compPreview();
  }
  el('comp-bulk-content').addEventListener('input', () => {
    if (compDraft?.kind !== 'accrual') return;
    compDraft.defaultContent = el('comp-bulk-content').value;
    for (const [date, day] of [...compDraft.selected, ...compDraft.cache]) if (!compDraft.overrides.has(date)) day.content = compDraft.defaultContent;
    compRenderSelected();
  });
  function compUsageError(book, days, excluding = '') {
    const records = book.records.filter(record => record.id !== excluding);
    if (days.some(day => !dateValid(day.date) || ![1, 2].includes(day.units))) return '日付と取得量を確認してください。';
    const annualRecords = readStorage()?.ledger?.records || [];
    return dailyUsageError(annualRecords, days.map(day => day.date), records.concat(days.map(day => ({ ...day, kind: 'usage' }))));
  }
  function compPreview() {
    if (!compDraft) return;
    const kind = compDraft.kind, days = compDays(), balance = compReplay(compBook); let error = '', units = 0;
    if (kind === 'accrual') {
      units = days.reduce((sum, day) => sum + day.units, 0);
      if (!days.length) error = '勤務日を1日以上選択してください。';
      else if (days.some(day => compBook.records.some(record => record.kind === 'accrual' && record.date === day.date))) error = '登録済みの勤務日があります。履歴から編集してください。';
      el('comp-preview').replaceChildren(...[['選択日数', `${days.length}日`], ['発生合計', compFormat(units)], ['加算後残数', compFormat(balance + units)]].map(([title, value]) => {
        const metric = document.createElement('span'), label = document.createElement('small'), amount = document.createElement('strong');
        label.textContent = title; amount.textContent = value; metric.append(label, amount); return metric;
      }));
    } else if (kind === 'usage') {
      units = compDraft.allocation.reduce((sum, day) => sum + day.units, 0);
      if (!dateValid(el('comp-start').value) || !dateValid(el('comp-end').value) || el('comp-start').value > el('comp-end').value) error = '開始日・終了日を確認してください。';
      else if (days.length !== compDraft.allocation.length) error = `必要${compDraft.allocation.length}日・選択${days.length}日です。取得日数を合わせてください。`;
      else if (!continuousDates(days.map(day => day.date))) error = '平日を飛ばす取得は別の記録として保存してください。';
      else error = compUsageError(compBook, days);
      if (units > balance) error = '代休残数が不足しています。';
      el('comp-preview').textContent = `取得合計：${compFormat(units)}｜必要${compDraft.allocation.length}日・選択${days.length}日｜取得後残数：${compFormat(balance - units)}`;
    } else if (kind === 'adjustment') {
      const days = Number(el('comp-adjust-days').value), halves = Number(el('comp-adjust-halves').value);
      units = days * 2 + halves;
      if (![days, halves].every(n => Number.isSafeInteger(n) && n >= 0) || !Number.isSafeInteger(units) || !dateValid(el('comp-adjust-date').value)) error = '日付・日数・半休数を確認してください。';
      el('comp-preview').textContent = `変更前：${compFormat(compDraft.recordId ? compBook.records.find(record => record.id === compDraft.recordId).before : balance)} → 変更後：${compFormat(units)}`;
    } else el('comp-preview').textContent = '記録順・記録日時を維持して残数を再計算します。';
    el('comp-error').textContent = error; el('comp-commit').disabled = !!error;
    return error;
  }
  for (const id of ['comp-adjust-days', 'comp-adjust-halves']) el(id).addEventListener('input', compPreview);
  el('comp-adjust-date').addEventListener('change', compPreview);
  el('comp-record-form').addEventListener('submit', event => submitDialog(event, 'comp-error', async () => {
    if (!compDraft) return;
    const context = compDraft, error = compPreview(); if (error) throw new Error(error);
    el('comp-commit').disabled = true;
    await compTransaction(context, book => {
      const days = compDays();
      if (context.kind === 'accrual' || context.kind === 'usage') {
        if (!days.length) throw new Error('日付を選択してください。');
        if (context.kind === 'accrual' && days.some(day => book.records.some(record => record.kind === 'accrual' && record.date === day.date))) throw new Error('この勤務日は登録済みです。');
        if (context.kind === 'usage') { const error = compUsageError(book, days); if (error) throw new Error(error); }
        days.forEach((day, index) => { compInsert(book, { ...day, kind: context.kind, group: context.id, reason: day.reason || (context.kind === 'usage' ? '代休取得' : ''), content: day.content || '' }, `${context.id}-${index}`); if (context.kind === 'accrual') compRememberCandidates(book, day); });
      } else if (context.kind === 'adjustment') {
        let record = book.records.find(record => record.id === context.recordId);
        if (context.recordId && record?.kind !== 'adjustment') throw new Error('調整記録が見つかりません。');
        if (!record) { compInsert(book, { kind: 'adjustment', date: el('comp-adjust-date').value, delta: 0 }, context.id); record = book.records.at(-1); }
        compReplay(book); record.delta = Number(el('comp-adjust-days').value) * 2 + Number(el('comp-adjust-halves').value) - record.before;
        record.date = el('comp-adjust-date').value; record.reason = el('comp-adjust-reason').value;
      } else {
        const record = book.records.find(record => record.id === context.recordId); if (!record) throw new Error('記録が見つかりません。');
        const date = el('comp-edit-date').value, selected = el('comp-edit-units').value;
        const units = record.kind === 'accrual' ? Number(selected) : selected === 'full' ? 2 : 1;
        if (!dateValid(date) || ![1, 2].includes(units)) throw new Error('日付・勤務区分を確認してください。');
        if (record.kind === 'accrual' && book.records.some(item => item.id !== record.id && item.kind === 'accrual' && item.date === date)) throw new Error('この勤務日は登録済みです。');
        if (record.kind === 'usage') { const error = compUsageError(book, [{ date, units, slot: selected }], record.id); if (error) throw new Error(error); }
        Object.assign(record, { date, units, reason: record.kind === 'accrual' ? record.reason : el('comp-edit-reason').value, content: el('comp-edit-content').value });
        if (record.kind === 'usage') record.slot = selected;
        else compRememberCandidates(book, record);
      }
      compRegroup(book);
    }, context.kind === 'usage');
    compDraft = null; el('comp-dialog').close(); compSaved();
  }));
  function compRegroup(book) {
    for (const group of new Set(book.records.filter(record => record.kind === 'usage').map(record => record.group))) {
      const records = book.records.filter(record => record.kind === 'usage' && record.group === group).sort((a, b) => a.date.localeCompare(b.date));
      let previous = null, nextGroup = group;
      for (const record of records) { if (previous && !continuousDates([previous, record.date])) nextGroup = crypto.randomUUID(); record.group = nextGroup; previous = record.date; }
    }
  }
  el('comp-dialog').addEventListener('close', () => { if (!el('comp-dialog').open) compDraft = null; });
  el('comp-delete-dialog').addEventListener('close', () => { if (!el('comp-delete-dialog').open) compDelete = null; });
  function renderCompHistory() {
    const yearSelect = el('history-year'), selected = yearSelect.value;
    const years = [...new Set([fiscalYear(japanToday()), ...compBook.records.map(record => fiscalYear(record.date))])].sort((a, b) => b - a);
    yearSelect.replaceChildren(new Option('すべて', ''), ...years.map(year => new Option(`${year}年度`, String(year)))); yearSelect.value = years.includes(Number(selected)) ? selected : '';
    const records = compBook.records.filter(record => (!yearSelect.value || fiscalYear(record.date) === Number(yearSelect.value)) && (!el('history-month').value || record.date.slice(5, 7) === el('history-month').value));
    const list = el('history-list'); list.replaceChildren(); const groups = [];
    for (const record of records) { const last = groups.at(-1); if (record.group && last?.[0].group === record.group) last.push(record); else groups.push([record]); }
    if (!groups.length) { const p = document.createElement('p'); p.textContent = 'この期間の代休履歴はありません。'; list.append(p); }
    for (const records of groups) {
      let container = list;
      if (records.length > 1) {
        const details = document.createElement('details');
        details.append(historyCard(records, true)); list.append(details); container = details;
      }
      for (const record of records) {
        const article = document.createElement('article'), heading = document.createElement('strong'), delta = document.createElement('p'), meta = document.createElement('p'), reason = document.createElement('p'), actions = document.createElement('div');
        article.dataset.orderId = record.orderId; article.dataset.kind = record.kind;
        heading.textContent = `${record.kind === 'accrual' ? '勤務日' : record.kind === 'usage' ? '取得日' : '調整日'}：${shortDate(record.date, true)}　${record.kind === 'accrual' ? '代休発生' : record.kind === 'usage' ? '代休取得' : '残数調整'}`;
        delta.className = record.delta >= 0 ? 'comp-plus' : 'comp-minus'; delta.textContent = `${record.delta > 0 ? '+' : ''}${compFormat(record.delta)}｜${compFormat(record.before)} → ${compFormat(record.after)}`;
        meta.className = 'record-meta'; meta.textContent = recordLabel(record); reason.textContent = [record.content, record.reason].filter(Boolean).join('｜'); actions.className = 'history-actions';
        for (const action of ['edit', 'delete']) { const button = document.createElement('button'); button.type = 'button'; button.dataset.compId = record.id; button.dataset.compAction = action; button.textContent = action === 'edit' ? '編集' : '削除'; actions.append(button); }
        article.append(heading, delta, meta, reason, actions);
        const details = document.createElement('details'); details.append(historyCard([record], true), article); container.append(details);
      }
    }
  }
  el('history-list').addEventListener('click', event => {
    const button = event.target.closest('button[data-comp-id]'); if (!button || activeMode !== 'comp') return;
    const record = compBook.records.find(record => record.id === button.dataset.compId); if (!record) return;
    if (button.dataset.compAction === 'edit') compOpen(record.kind === 'adjustment' ? 'adjustment' : 'edit', record);
    else { compDelete = { id: record.id, revision: compBook.revision }; el('comp-delete-description').textContent = `${record.date} ${record.kind === 'adjustment' ? '残数調整' : record.kind === 'accrual' ? '代休発生' : '代休取得'} ${compFormat(Math.abs(record.delta))}`; el('comp-delete-error').textContent = ''; el('comp-delete-dialog').showModal(); }
  });
  el('comp-delete-form').addEventListener('submit', event => submitDialog(event, 'comp-delete-error', async () => {
    if (!compDelete) return; const context = compDelete;
    await compTransaction(context, book => { const index = book.records.findIndex(record => record.id === context.id); if (index < 0) throw new Error('記録が見つかりません。'); book.records.splice(index, 1); compRegroup(book); });
    compDelete = null; el('comp-delete-dialog').close();
  }));
  for (const id of ['comp-start', 'comp-end', 'comp-adjust-date', 'comp-edit-date']) el(id).addEventListener('click', () => openCalendar(id));
  el('comp-pick-dates').addEventListener('click', () => openCalendar('comp-dates'));
  const candidateKey = value => value.trim().normalize('NFKC');
  function compOrderedCandidates(book = compBook) {
    const order = book.candidateOrder || [];
    const rank = id => order.includes(id) ? order.indexOf(id) : Infinity;
    return [...(book.candidates?.content || [])].sort((a, b) => (rank(a.id) - rank(b.id)) || (b.lastUsed || 0) - (a.lastUsed || 0));
  }
  function compRememberCandidates(book, day) {
    book.candidates ||= { content: [], reason: [] };
    for (const type of ['content']) {
      const value = (day[type] || '').trim(); if (!value) continue;
      const list = book.candidates[type] ||= [];
      const candidate = list.find(item => candidateKey(item.value) === candidateKey(value));
      if (!candidate) continue;
      candidate.lastUsed = book.candidateSequence = Math.max(book.candidateSequence || 0, ...list.map(item => item.lastUsed || 0)) + 1;
      if (book.candidateOrder) book.candidateOrder = [candidate.id, ...book.candidateOrder.filter(id => id !== candidate.id)];
    }
  }
  function compCandidateWheel(input, type) {
    let wrapper = input.parentElement;
    if (!wrapper.classList.contains('candidate-input')) {
      wrapper = document.createElement('div'); wrapper.className = 'candidate-input'; input.replaceWith(wrapper); wrapper.append(input);
      const select = document.createElement('select'); select.className = 'candidate-wheel'; select.setAttribute('aria-label', '勤務内容の候補'); wrapper.prepend(select);
      input.dataset.candidateKind = type;
      select.addEventListener('change', () => {
        if (select.value === '__new__' && input.id === 'comp-bulk-content') { compCandidateWheel(input, type); el('comp-manage-candidates').click(); el('comp-candidate-new').focus(); return; }
        const candidate = (compBook.candidates?.[type] || []).find(item => item.id === select.value);
        input.hidden = true; input.value = select.value === '__common__' ? compDraft.defaultContent : select.value === '__existing__' ? select.selectedOptions[0].textContent : candidate?.value || '';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        select.dataset.filled = input.dataset.filled = String(!!input.value.trim());
      });
    }
    const select = wrapper.querySelector('select'), list = compOrderedCandidates();
    select.replaceChildren(new Option('選択してください', ''), ...list.map(item => new Option(item.value, item.id)));
    if (input.id === 'comp-bulk-content') select.append(new Option('新規登録', '__new__'));
    if (input.dataset.day) select.prepend(new Option(compDraft.defaultContent || '未選択', '__common__'));
    const candidate = list.find(item => candidateKey(item.value) === candidateKey(input.value));
    if (input.value && !candidate) select.append(new Option(input.value, '__existing__'));
    select.value = input.dataset.day && !compDraft.overrides.has(input.dataset.day) ? '__common__' : candidate?.id || (input.value ? '__existing__' : '');
    input.hidden = true;
    select.dataset.filled = input.dataset.filled = String(!!input.value.trim());
    if (!input.dataset.candidateBound) { input.dataset.candidateBound = 'true'; input.addEventListener('input', () => { select.dataset.filled = input.dataset.filled = String(!!input.value.trim()); }); }
  }
  function compRefreshCandidateWheels() {
    for (const input of el('comp-dialog').querySelectorAll('[data-candidate-kind]')) compCandidateWheel(input, input.dataset.candidateKind);
  }
  function compCandidatesChanged(previous) {
    if (compDraft?.kind === 'accrual' && el('comp-dialog').open) {
      const updatedValue = value => {
        const old = previous.find(item => candidateKey(item.value) === candidateKey(value || ''));
        const updated = old && compBook.candidates?.content?.find(item => item.id === old.id);
        return old ? updated?.value || '' : value;
      };
      compDraft.defaultContent = el('comp-bulk-content').value = updatedValue(compDraft.defaultContent);
      for (const day of new Set([...compDraft.selected.values(), ...compDraft.cache.values()])) day.content = updatedValue(day.content);
      compRenderSelected();
    }
    compRefreshCandidateWheels();
  }
  for (const id of ['comp-bulk-content', 'comp-edit-content']) compCandidateWheel(el(id), 'content');
  el('comp-manage-candidates').addEventListener('click', () => {
    compCandidateContext = { revision: compBook.revision }; el('comp-candidate-error').textContent = ''; el('comp-candidate-new').value = ''; compRenderCandidates(); el('comp-candidates-dialog').showModal();
  });
  el('comp-candidate-add-form').addEventListener('submit', event => submitDialog(event, 'comp-candidate-error', async () => {
    const context = compCandidateContext; if (!context) return;
    const values = el('comp-candidate-new').value.split(/\r?\n/).map(value => value.trim()).filter(Boolean);
    if (!values.length) throw new Error('勤務内容を入力してください。');
    await compTransaction(context, book => {
      book.candidates ||= { content: [], reason: [] }; const list = book.candidates.content ||= [];
      const keys = new Set(list.map(item => candidateKey(item.value)));
      for (const value of values) {
        const key = candidateKey(value); if (keys.has(key)) throw new Error('同じ候補が登録されています。'); keys.add(key);
        const item = { id: crypto.randomUUID(), value, lastUsed: book.candidateSequence = Math.max(book.candidateSequence || 0, ...list.map(item => item.lastUsed || 0)) + 1 }; list.push(item);
        if (book.candidateOrder) book.candidateOrder.push(item.id);
      }
    });
    context.revision = compBook.revision; el('comp-candidate-new').value = ''; compRenderCandidates(); compRefreshCandidateWheels();
  }));
  function compRenderCandidates() {
    const type = 'content', list = el('comp-candidate-list'); list.replaceChildren();
    const ordered = compOrderedCandidates();
    for (const [position, candidate] of ordered.entries()) {
      const row = document.createElement('div'), input = document.createElement('input'), actions = document.createElement('div'); row.dataset.candidateId = candidate.id; input.type = 'text'; input.value = candidate.value; input.setAttribute('aria-label', '候補の内容'); actions.className = 'history-actions';
      for (const action of ['edit', 'delete', 'up', 'down']) { const button = document.createElement('button'); button.type = 'button'; button.dataset.candidateAction = action; button.textContent = ({ edit: '変更を保存', delete: '削除', up: '↑', down: '↓' })[action]; if (action === 'up' || action === 'down') { button.setAttribute('aria-label', action === 'up' ? '上へ移動' : '下へ移動'); button.disabled = action === 'up' ? position === 0 : position === ordered.length - 1; } actions.append(button); }
      row.append(input, actions); list.append(row);
    }
    if (!list.children.length) { const p = document.createElement('p'); p.textContent = '登録済み候補はありません。'; list.append(p); }
  }
  el('comp-candidate-list').addEventListener('click', async event => {
    const button = event.target.closest('[data-candidate-action]'); if (!button || button.disabled || !compCandidateContext) return;
    const context = compCandidateContext, row = button.closest('[data-candidate-id]'), type = 'content', value = row.querySelector('input').value.trim(), previous = structuredClone(compBook.candidates?.content || []);
    const buttons = [...el('comp-candidate-list').querySelectorAll('button')]; buttons.forEach(button => { button.disabled = true; });
    el('comp-candidate-error').textContent = '';
    try {
      await compTransaction(context, book => {
        const list = book.candidates?.[type] || [], index = list.findIndex(item => item.id === row.dataset.candidateId);
        if (index < 0) throw new Error('候補が見つかりません。');
        const action = button.dataset.candidateAction;
        if (action === 'up' || action === 'down') {
          const order = compOrderedCandidates(book).map(item => item.id), position = order.indexOf(row.dataset.candidateId), next = position + (action === 'up' ? -1 : 1);
          if (next < 0 || next >= order.length) return;
          [order[position], order[next]] = [order[next], order[position]]; book.candidateOrder = order;
        }
        else if (action === 'delete') { list.splice(index, 1); if (book.candidateOrder) book.candidateOrder = book.candidateOrder.filter(id => id !== row.dataset.candidateId); }
        else { if (!value) throw new Error('候補を入力してください。'); if (list.some((item, i) => i !== index && candidateKey(item.value) === candidateKey(value))) throw new Error('同じ候補が登録されています。'); list[index].value = value; }
      });
      context.revision = compBook.revision; compRenderCandidates(); compCandidatesChanged(previous);
    } catch (error) { el('comp-candidate-error').textContent = error.message; }
    finally { buttons.forEach(button => { button.disabled = false; }); }
  });
  el('comp-candidates-dialog').addEventListener('close', () => { if (!el('comp-candidates-dialog').open) compCandidateContext = null; });
  compRender();
  function openCalendar(target) {
    calendarTarget = target;
    calendarSingleSelected = target !== 'browse';
    calendarDate = target === 'browse' ? japanToday() : target === 'comp-dates' ? [...compDraft.selected.keys()].sort()[0] || japanToday() : target === 'record-dates' ? el('record-start').value : el(target).value;
    if (!dateValid(calendarDate)) calendarDate = japanToday();
    calendarYear = Number(calendarDate.slice(0, 4)); calendarMonth = Number(calendarDate.slice(5, 7));
    renderCalendar(); calendar.showModal(); fitCalendarBadges();
  }
  function renderCalendar() {
    resetCalendarMotion();
    const currentDay = japanToday(), usage = ledger.records.filter(record => record.kind === 'usage');
    const compRecords = readComp().records.filter(record => record.kind !== 'adjustment'), compSelected = compDraft && el('comp-dialog').open ? compDays() : [];
    el('calendar-title').textContent = ({ 'record-start': '開始日を選択', 'record-end': '終了日を選択', 'record-dates': '取得日を選択・解除', 'entry-date': '取得日を選択', 'adjust-date': '変更日を選択' })[calendarTarget] || '取得カレンダー';
    if (calendarTarget.startsWith('comp-')) el('calendar-title').textContent = calendarTarget === 'comp-dates' ? compDraft.kind === 'accrual' ? '勤務日を選択・解除' : '代休取得日を選択・解除' : '代休の日付を選択';
    el('calendar-year').replaceChildren(...Array.from({ length: 101 }, (_, index) => calendarYear - 50 + index).filter(year => year >= 1 && year <= 9999).map(year => {
      const reference = new Date(0); reference.setHours(12,0,0,0); reference.setFullYear(year, calendarMonth - 1, Number(calendarDate.slice(0,4)) === year && Number(calendarDate.slice(5,7)) === calendarMonth ? Number(calendarDate.slice(8,10)) : 1);
      return new Option(`${calendarEraYear(reference)} (${year})`, String(year));
    }));
    el('calendar-year').value = String(calendarYear);
    if (!el('calendar-month').options.length) el('calendar-month').replaceChildren(...Array.from({ length: 12 }, (_, index) => new Option(`${index + 1}月`, String(index + 1))));
    el('calendar-month').value = String(calendarMonth);
    const dates = pendingRecord && el('record-dialog').open ? selectedDates() : [], allocation = pendingRecord ? recordAllocation() : [];
    const draft = new Map(dates.map((date, index) => [date, allocation[index]]));
    const selected = new Set(calendarTarget === 'comp-dates' ? compDraft.selected.keys() : calendarTarget === 'record-dates' ? dates : calendarTarget === 'browse' || calendarSingleSelected ? [calendarDate] : []);
    const count = el('calendar-selection-count'); count.hidden = calendarTarget === 'browse'; count.textContent = `選択：${selected.size}日`;
    const groups = new Map();
    for (const record of usage) { const key = record.group || record.id; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(record.date); }
    const ranges = [...groups.values()].filter(dates => dates.length > 1 && continuousDates(dates)).map(dates => [...dates].sort());
    const compGroups = new Map();
    for (const record of compRecords.filter(record => record.kind === 'usage')) { const group = record.group || record.id; if (!compGroups.has(group)) compGroups.set(group, []); compGroups.get(group).push(record.date); }
    const compRanges = [...compGroups.values()].filter(dates => dates.length > 1 && continuousDates(dates)).map(dates => dates.sort());
    const pages = [];
    for (const offset of [-1, 0, 1]) {
      const first = calendarMonthAt(offset), year = first.getFullYear(), month = first.getMonth() + 1;
      const grid = document.createElement('div'); grid.className = 'calendar-grid'; grid.inert = offset !== 0; grid.setAttribute('aria-hidden', String(offset !== 0));
      if (!offset) { grid.id = 'calendar-grid'; grid.setAttribute('aria-label', '日付を選択'); }
      pages.push(grid);
      if (year < 1 || year > 9999) continue;
      for (let index = 0; index < first.getDay(); index++) grid.append(document.createElement('span'));
      for (const date = new Date(first); date.getMonth() === month - 1; date.setDate(date.getDate() + 1)) {
        const key = localDate(date), records = usage.filter(record => record.date === key), day = draft.get(key);
        const compensatory = compRecords.filter(record => record.date === key), compDay = compSelected.find(day => day.date === key);
        const button = document.createElement('button'), number = document.createElement('span'), amount = document.createElement('small');
        button.type = 'button'; button.className = 'calendar-day'; button.dataset.date = key;
        button.dataset.holiday = String(date.getDay() === 0 || holidays(year).has(key));
        button.dataset.saturday = String(date.getDay() === 6 && button.dataset.holiday !== 'true');
        if (ranges.some(range => key >= range[0] && key <= range.at(-1))) button.classList.add(key <= currentDay ? 'range-past' : 'range-future');
        if (compRanges.some(range => key >= range[0] && key <= range.at(-1))) button.classList.add('range-comp');
        if (dates.length > 1 && key >= dates[0] && key <= dates.at(-1)) button.classList.add('range-selected');
        if (records.length) button.dataset.status = key <= currentDay ? 'past' : 'future';
        if (compensatory.some(record => record.kind === 'usage')) button.dataset.compStatus = key <= currentDay ? 'past' : 'future';
        if (records.length || day) button.dataset.kind = 'annual';
        else if (compensatory.some(record => record.kind === 'usage') || compDay && compDraft.kind === 'usage') button.dataset.kind = 'comp';
        else if (compensatory.length || compDay) button.dataset.kind = 'accrual';
        button.dataset.selected = String(calendarTarget !== 'browse' && selected.has(key)); button.setAttribute('aria-pressed', String(selected.has(key)));
        if (key === currentDay) button.setAttribute('aria-current', 'date');
        number.textContent = String(date.getDate());
        if (calendarTarget !== 'browse' && selected.has(key)) { const check = document.createElement('b'); check.className = 'calendar-check'; check.textContent = '✓'; check.setAttribute('aria-hidden', 'true'); number.append(check); }
        const badge = (text, className) => { const line = document.createElement('span'); line.className = className; line.textContent = text; amount.append(line); };
        if (records.length) badge(`年休 ${shortAmount(records.reduce((sum, record) => sum + record.minutes, 0), records)} ${key <= currentDay ? '済' : '予定'}`, 'cal-annual');
        for (const record of compensatory) badge(`${record.kind === 'accrual' ? '代休発生 +' : '代休 '}${compFormat(record.units)}${record.kind === 'usage' ? key <= currentDay ? ' 済' : ' 予定' : ''}`, record.kind === 'accrual' ? 'cal-accrual' : 'cal-comp');
        if (day) badge(`年休 ${shortAmount(day.minutes, [day])} 選択`, 'cal-annual cal-draft');
        if (compDay) badge(`${compDraft.kind === 'accrual' ? '代休発生' : '代休'} ${compDay.units ? compFormat(compDay.units) : '配分なし'} 選択`, `${compDraft.kind === 'accrual' ? 'cal-accrual' : 'cal-comp'} cal-draft`);
        button.setAttribute('aria-label', `${calendarFullDate(key, true)} ${amount.textContent}${records.length ? key <= currentDay ? ' 取得済' : ' 取得予定' : ''}${draft.has(key) ? ' 選択中' : ''}`);
        button.append(number, amount); grid.append(button);
      }
    }
    track.replaceChildren(...pages); paint(0);
    const previous = calendarMonthAt(-1), next = calendarMonthAt(1);
    el('calendar-prev').disabled = previous.getFullYear() < 1; el('calendar-next').disabled = next.getFullYear() > 9999;
    const details = el('calendar-details'), records = usage.filter(record => record.date === calendarDate), heading = document.createElement('h3');
    heading.textContent = calendarFullDate(calendarDate); details.replaceChildren(heading);
    const addLine = text => { const p = document.createElement('p'); p.textContent = text; details.append(p); };
    if (records.length) {
      addLine(`${calendarDate <= currentDay ? '取得済' : '取得予定'}：${shortAmount(records.reduce((sum, record) => sum + record.minutes, 0))}（${records.length}件）`);
      for (const record of records) addLine(`${shortAmount(record.minutes, [record])} ／ ${format(record.minutes)}`);
    } else addLine('取得記録はありません。');
    if (draft.get(calendarDate)) addLine(`今回の選択：${shortAmount(draft.get(calendarDate).minutes, [draft.get(calendarDate)])}`);
    for (const record of compRecords.filter(record => record.date === calendarDate)) addLine(`${record.kind === 'accrual' ? '代休発生 +' : `代休 ${record.date <= currentDay ? '取得済' : '取得予定'} −`}${compFormat(record.units)}${record.units === 1 && record.kind === 'usage' ? record.slot === 'am' ? '（AM半休）' : '（PM半休）' : ''}｜${record.content || ''} ${record.reason || ''}｜${recordLabel(record)}`);
    const selectedComp = compSelected.find(day => day.date === calendarDate);
    if (selectedComp) addLine(`今回の選択：${compDraft.kind === 'accrual' ? '代休発生' : '代休取得'} ${selectedComp.units ? compFormat(selectedComp.units) : '配分なし'}`);
    fitCalendarBadges();
    const apply = el('calendar-apply'); apply.hidden = calendarTarget === 'browse'; apply.disabled = false;
    el('calendar-error').textContent = '';
    if (calendarTarget === 'comp-dates' || calendarTarget === 'record-dates') { apply.textContent = '選択を確定'; return; }
    apply.disabled = !calendarSingleSelected;
    if (calendarTarget.startsWith('comp-')) {
      apply.textContent = 'この日に設定';
      if (calendarTarget === 'comp-end' && calendarDate < el('comp-start').value) { apply.disabled = true; el('calendar-error').textContent = '開始日以降を選択してください。'; }
      return;
    }
    apply.textContent = calendarTarget === 'record-start' ? '開始日に設定' : calendarTarget === 'record-end' ? '終了日に設定' : 'この日を選択';
    if (calendarTarget === 'record-end' && calendarDate < el('record-start').value) { apply.disabled = true; el('calendar-error').textContent = '開始日以降を選択してください。'; }
  }
  for (const id of ['record-start', 'record-end', 'entry-date', 'adjust-date']) el(id).addEventListener('click', () => openCalendar(id));
  el('select-calendar-dates').addEventListener('click', () => openCalendar('record-dates'));
  el('history-calendar').addEventListener('click', () => openCalendar('browse'));
  calendarViewport.addEventListener('click', event => {
    if (motion || gesture?.dragged || suppressClick && event.detail > 0) { event.preventDefault(); event.stopImmediatePropagation(); return; }
    const button = event.target.closest('#calendar-grid button[data-date]'); if (!button) return;
    const date = button.dataset.date;
    calendarSingleSelected = calendarTarget !== 'browse' && (date !== calendarDate || !calendarSingleSelected); calendarDate = date;
    if (calendarTarget === 'comp-dates') {
      if (compDraft.selected.has(date)) { compDraft.cache.set(date, compDraft.selected.get(date)); compDraft.selected.delete(date); }
      else {
        if (compDraft.kind === 'usage' && (date < el('comp-start').value || date > el('comp-end').value)) { renderCalendar(); el('calendar-error').textContent = '開始日・終了日の範囲内で選択してください。'; return; }
        compDraft.selected.set(date, compDraft.cache.get(date) || (compDraft.kind === 'accrual' ? { units: 2, content: compDraft.defaultContent, reason: '' } : {}));
      }
      compRenderSelected();
    } else if (calendarTarget === 'record-dates') {
      const input = [...el('record-dates').querySelectorAll('input')].find(input => input.value === date);
      if (!input) { renderCalendar(); el('calendar-error').textContent = '開始日・終了日の範囲内で選択してください。'; return; }
      input.click();
    }
    renderCalendar();
  }, true);
  el('calendar-apply').addEventListener('click', () => {
    if (el('calendar-apply').disabled) return;
    if (calendarTarget === 'comp-dates' || calendarTarget === 'record-dates') { calendar.close(); return; }
    if (calendarTarget !== 'browse') {
      const input = el(calendarTarget); input.value = calendarDate; input.dispatchEvent(new Event('change', { bubbles: true })); calendar.close();
    }
  });
  function moveCalendar(offset) {
    const date = calendarMonthAt(offset);
    if (date.getFullYear() < 1 || date.getFullYear() > 9999) return;
    calendarYear = date.getFullYear(); calendarMonth = date.getMonth() + 1; renderCalendar();
  }
  function resetCalendarMotion() { clearTimeout(motion?.timer); clearTimeout(gesture?.cancelTimer); motion = gesture = null; }
  function fitCalendarBadges() {
    if (!calendar.open) return;
    const details = el('calendar-details'), content = el('calendar-content').getBoundingClientRect(), grid = el('calendar-grid').getBoundingClientRect();
    const space = content.bottom - 12 - (grid.top + grid.height * 5 / 6);
    let detailScale = 1; details.style.setProperty('--detail-scale', detailScale);
    const heading = details.querySelector('h3'), style = getComputedStyle(heading), measure = document.createElement('canvas').getContext('2d');
    measure.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    heading.textContent = calendarFullDate(calendarDate, measure.measureText(calendarFullDate(calendarDate, true)).width <= details.clientWidth);
    while (details.getBoundingClientRect().height > space && detailScale > .1) { detailScale -= .05; details.style.setProperty('--detail-scale', detailScale); }
    for (const amount of track.querySelectorAll('.calendar-day small')) {
      if (!amount.children.length) continue;
      amount.style.fontSize = '12px'; amount.style.lineHeight = '13px';
      const space = amount.parentElement.getBoundingClientRect().bottom - amount.getBoundingClientRect().top - 2;
      let scale = 1;
      while ((amount.getBoundingClientRect().height > space || amount.scrollWidth > amount.clientWidth + 1) && scale > .1) {
        scale -= .05; amount.style.fontSize = `${12 * scale}px`; amount.style.lineHeight = `${13 * scale}px`;
      }
    }
  }
  function calendarMonthAt(offset) { const date = new Date(0); date.setHours(12, 0, 0, 0); date.setFullYear(calendarYear, calendarMonth - 1 + offset, 1); return date; }
  function validCalendarOffset(offset) { const year = calendarMonthAt(offset).getFullYear(); return year >= 1 && year <= 9999; }
  function paint(distance, animate = false) {
    el('calendar-content').toggleAttribute('data-swiping', distance !== 0 || animate);
    track.style.transition = animate && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'transform 200ms cubic-bezier(.2,.7,.2,1)' : 'none';
    track.style.transform = `translate3d(calc(-100% + ${distance}px),0,0)`;
  }
  function finishCalendarMotion() {
    if (!motion) return;
    const offset = motion.offset; clearTimeout(motion.timer); motion = null;
    if (offset) moveCalendar(offset); else paint(0);
  }
  function slide(offset, distance = 0) {
    if (!validCalendarOffset(offset)) offset = 0;
    paint(distance); void track.offsetWidth;
    motion = { offset, timer:setTimeout(finishCalendarMotion, 240) };
    paint(-offset * calendarViewport.clientWidth, true);
  }
  function navigateCalendar(offset) { finishCalendarMotion(); slide(offset); }
  track.addEventListener('transitionend', event => { if (event.target === track && event.propertyName === 'transform') finishCalendarMotion(); });
  calendarViewport.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    finishCalendarMotion(); suppressClick = false;
    gesture = { id:event.pointerId, touch:event.pointerType === 'touch', x:event.clientX, y:event.clientY, width:calendarViewport.clientWidth, lastX:event.clientX, lastTime:performance.now(), velocity:0, distance:0, horizontal:false, dragged:false };
  });
  el('calendar-content').addEventListener('touchmove', event => event.preventDefault(), { passive:false });
  calendarViewport.addEventListener('pointermove', event => {
    if (!gesture || gesture.id !== event.pointerId) return;
    event.preventDefault();
    const dx = event.clientX - gesture.x, dy = event.clientY - gesture.y;
    const now = performance.now();
    gesture.velocity = (event.clientX - gesture.lastX) / Math.max(1, now - gesture.lastTime);
    gesture.lastX = event.clientX; gesture.lastTime = now;
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 8) gesture.dragged = true;
    if (!gesture.horizontal && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      gesture.horizontal = true; calendarViewport.setPointerCapture(event.pointerId);
    }
    if (!gesture.horizontal) return;
    const distance = Math.max(-calendarViewport.clientWidth, Math.min(calendarViewport.clientWidth, dx));
    gesture.distance = validCalendarOffset(dx < 0 ? 1 : -1) ? distance : distance * .25;
    paint(gesture.distance);
  });
  function endGesture(event, cancel = false) {
    if (!gesture || gesture.id !== event.pointerId) return;
    const previous = gesture; clearTimeout(previous.cancelTimer); gesture = null;
    if (previous.dragged) suppressClick = true;
    if (previous.horizontal) {
      event.preventDefault(); suppressClick = true;
      const velocity = performance.now() - previous.lastTime < 100 ? previous.velocity : 0;
      const moved = !cancel && (Math.abs(previous.distance) > calendarViewport.clientWidth * .2 || Math.abs(previous.distance) > 24 && previous.distance * velocity > 0 && Math.abs(velocity) > .45);
      slide(moved ? previous.distance < 0 ? 1 : -1 : 0, previous.distance);
    }
    if (calendarViewport.hasPointerCapture(event.pointerId)) calendarViewport.releasePointerCapture(event.pointerId);
  }
  calendarViewport.addEventListener('pointerup', event => { if (gesture?.touch) { clearTimeout(gesture.cancelTimer); gesture.cancelled = false; } else endGesture(event); });
  calendarViewport.addEventListener('pointercancel', event => {
    if (!gesture?.touch) { endGesture(event, true); return; }
    gesture.cancelled = true;
    gesture.cancelTimer = setTimeout(() => endGesture(event, true), 32);
  });
  // WebKit may cancel pointer capture at touch release; use the actual touch end/cancel.
  for (const type of ['touchend', 'touchcancel']) calendarViewport.addEventListener(type, event => {
    if (gesture?.touch && !event.touches.length) endGesture({ pointerId:gesture.id, preventDefault:() => event.preventDefault() }, type === 'touchcancel' || gesture.cancelled);
  }, { passive:false });
  // Ignore the child's bubbling capture loss when implicit touch capture moves here.
  calendarViewport.addEventListener('lostpointercapture', event => { if (event.target === calendarViewport && !gesture?.touch) endGesture(event, true); });
  calendar.addEventListener('close', resetCalendarMotion);
  window.addEventListener('resize', () => { if (calendar.open && (!gesture || gesture.width !== calendarViewport.clientWidth)) renderCalendar(); });
  el('calendar-prev').addEventListener('click', () => navigateCalendar(-1)); el('calendar-next').addEventListener('click', () => navigateCalendar(1));
  el('calendar-year').addEventListener('change', event => { calendarYear = Number(event.target.value); renderCalendar(); });
  el('calendar-month').addEventListener('change', event => { calendarMonth = Number(event.target.value); renderCalendar(); });
  function showHistory(show) {
    if (!ready || document.querySelector('dialog[open]')) return;
    document.querySelector('main.wrap').hidden = show || activeMode !== 'annual'; el('comp-view').hidden = show || activeMode !== 'comp'; el('history-view').hidden = !show;
    el('history-view').querySelector('h2').textContent = activeMode === 'comp' ? '代休履歴' : '取得履歴';
    if (show) { renderHistory(); refresh(); }
    else { syncResultHeight(); calculate(); compBook = readComp(); compRender(); }
  }
  el('open-history').addEventListener('click', () => showHistory(true));
  el('back-calculator').addEventListener('click', () => showHistory(false));
  window.addEventListener('storage', event => { if (event.key === KEY) refresh(); if (event.key === COMP_KEY) { compBook = readComp(); compRender(); if (calendar.open) renderCalendar(); } });
  window.addEventListener('focus', refresh);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  function scheduleRollover() {
    const now = new Date(), next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const japanMidnight = Date.parse(japanToday() + 'T00:00:00+09:00') + 86400000;
    setTimeout(() => { refresh(); scheduleRollover(); }, Math.min(next - now, japanMidnight - now) + 100);
  }
  scheduleRollover();
  refresh();
})();
