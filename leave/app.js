(() => {
  const DAY = 465, AM = 225, PM = 240, KEY = 'oyasumi:leave-calculator:v1';
  const ids = ['initial-days', 'initial-hours', 'initial-minutes', 'used-days', 'am-half', 'pm-half', 'used-minutes'];
  const form = document.querySelector('#leave-form'), remaining = document.querySelector('#remaining'), result = document.querySelector('.result');
  const viewport = window.visualViewport, root = document.documentElement;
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
  const syncResultHeight = () => {
    root.style.setProperty('--result-height', `${result.getBoundingClientRect().height}px`);
  };
  let viewportTop = '', viewportFrame = 0;
  const syncViewportPosition = () => {
    const nextTop = `${viewport?.offsetTop || 0}px`;
    if (nextTop !== viewportTop) {
      result.style.setProperty('--viewport-top', nextTop);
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
  function shortAmount(minutes, records = []) {
    const parts = records.length === 1 ? records[0].parts : null;
    if (parts && !+parts[0] && !+parts[3] && !+parts[4]) {
      if (+parts[1] === 1 && !+parts[2] && minutes === AM) return 'AM半休';
      if (+parts[2] === 1 && !+parts[1] && minutes === PM) return 'PM半休';
    }
    const days = Math.floor(minutes / DAY), rest = minutes % DAY;
    return (days ? `${days}日` : '') + (rest ? `${rest / 60}時間` : '') || '0日';
  }
  const calendar = el('calendar-dialog');
  let calendarTarget = '', calendarDate = '', calendarYear = 0, calendarMonth = 0;
  const fiscalYear = date => Number(date.slice(0, 4)) - (date.slice(5, 7) < '04' ? 1 : 0);
  const dateValid = date => /^\d{4}-\d{2}-\d{2}$/.test(date) && localDate(new Date(date + 'T12:00:00')) === date;
  const partsMinutes = parts => (+parts[0] || 0) * DAY + (+parts[1] || 0) * AM + (+parts[2] || 0) * PM + (+parts[3] || 0) * 60 + (+parts[4] || 0);
  const normalParts = minutes => [String(Math.floor(minutes / DAY)), '', '', String(Math.floor((minutes % DAY) / 60)), String((minutes % DAY) % 60)];
  const emptyParts = parts => parts.map(part => part === '0' ? '' : part);
  const readStorage = () => JSON.parse(localStorage.getItem(KEY) || 'null');
  const locked = task => navigator.locks ? navigator.locks.request(KEY + ':ledger', task) : Promise.resolve().then(task);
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
  function dailyUsageError(records, dates) {
    for (const date of dates) {
      const daily = records.filter(record => record.kind === 'usage' && record.date === date);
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
    return dailyUsageError([...ledger.records, ...dates.map((date, index) => ({ ...allocation[index], kind: 'usage', date }))], dates) || (ledger.records.some(record => record.kind === 'usage' && dates.includes(record.date)) ? '取得済み・取得予定の日付が重複しています。履歴から既存記録を編集してください。' : '');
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
      if (book.records.some(record => record.kind === 'usage' && dates.includes(record.date))) throw new Error('取得日が既存記録と重複しています。履歴から編集してください。');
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
    select.id = `entry-part-${index}`; select.innerHTML = el(id).innerHTML; label.append(select); el('entry-parts').append(label);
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
  function renderHistory() {
    if (!ledger) return;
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
    let previousMonth = '';
    for (const records of groups) {
        const month = records[0].date.slice(0, 7);
        if (month !== previousMonth) { const heading = document.createElement('h3'); heading.textContent = month.replace('-', '年') + '月'; list.append(heading); previousMonth = month; }
        let container = list;
        if (records.length > 1) {
          const details = document.createElement('details'), summary = document.createElement('summary');
          const period = document.createElement('span'), total = document.createElement('small');
          const dates = records.map(record => record.date).sort(), meta = document.createElement('small'); meta.className = 'record-meta';
          const crossYear = dates[0].slice(0, 4) !== dates.at(-1).slice(0, 4);
          period.textContent = `${shortDate(dates[0], crossYear)} ～ ${shortDate(dates.at(-1), crossYear)}`;
          total.textContent = `取得${records.length}日間｜合計${shortAmount(records.reduce((sum, record) => sum + record.minutes, 0))}`;
          meta.textContent = recordLabel(records[0]); summary.append(period, total, meta);
          details.append(summary); list.append(details); container = details;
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
          container.append(article);
        }
    }
  }
  el('history-list').addEventListener('click', event => {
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
  function openCalendar(target) {
    calendarTarget = target;
    calendarDate = target === 'browse' ? japanToday() : target === 'record-dates' ? el('record-start').value : el(target).value;
    if (!dateValid(calendarDate)) calendarDate = japanToday();
    calendarYear = Number(calendarDate.slice(0, 4)); calendarMonth = Number(calendarDate.slice(5, 7));
    renderCalendar(); calendar.showModal();
  }
  function renderCalendar() {
    const currentDay = japanToday(), grid = el('calendar-grid'), usage = ledger.records.filter(record => record.kind === 'usage');
    el('calendar-title').textContent = ({ 'record-start': '開始日を選択', 'record-end': '終了日を選択', 'record-dates': '取得日を選択・解除', 'entry-date': '取得日を選択', 'adjust-date': '変更日を選択' })[calendarTarget] || '取得カレンダー';
    el('calendar-year').replaceChildren(...Array.from({ length: 101 }, (_, index) => calendarYear - 50 + index).filter(year => year >= 1 && year <= 9999).map(year => new Option(`${year}年`, String(year))));
    el('calendar-year').value = String(calendarYear);
    if (!el('calendar-month').options.length) el('calendar-month').replaceChildren(...Array.from({ length: 12 }, (_, index) => new Option(`${index + 1}月`, String(index + 1))));
    el('calendar-month').value = String(calendarMonth);
    const dates = pendingRecord && el('record-dialog').open ? selectedDates() : [], allocation = pendingRecord ? recordAllocation() : [];
    const draft = new Map(dates.map((date, index) => [date, allocation[index]]));
    const groups = new Map();
    for (const record of usage) { const key = record.group || record.id; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(record.date); }
    const ranges = [...groups.values()].filter(dates => dates.length > 1 && continuousDates(dates)).map(dates => [...dates].sort());
    grid.replaceChildren();
    const first = new Date(calendarYear, calendarMonth - 1, 1, 12);
    for (let index = 0; index < first.getDay(); index++) grid.append(document.createElement('span'));
    for (const date = new Date(first); date.getMonth() === calendarMonth - 1; date.setDate(date.getDate() + 1)) {
      const key = localDate(date), records = usage.filter(record => record.date === key), day = draft.get(key);
      const button = document.createElement('button'), number = document.createElement('span'), amount = document.createElement('small');
      button.type = 'button'; button.className = 'calendar-day'; button.dataset.date = key;
      button.dataset.holiday = String(date.getDay() === 0 || holidays(calendarYear).has(key));
      button.dataset.saturday = String(date.getDay() === 6 && button.dataset.holiday !== 'true');
      if (ranges.some(range => key >= range[0] && key <= range.at(-1))) button.classList.add(key <= currentDay ? 'range-past' : 'range-future');
      if (dates.length > 1 && key >= dates[0] && key <= dates.at(-1)) button.classList.add('range-selected');
      if (records.length) button.dataset.status = key <= currentDay ? 'past' : 'future';
      button.dataset.selected = String(draft.has(key)); button.setAttribute('aria-pressed', String(key === calendarDate));
      if (key === currentDay) button.setAttribute('aria-current', 'date');
      number.textContent = String(date.getDate());
      amount.textContent = records.length ? shortAmount(records.reduce((sum, record) => sum + record.minutes, 0), records) : day ? shortAmount(day.minutes, [day]) : '';
      button.setAttribute('aria-label', `${shortDate(key, true)} ${amount.textContent}${records.length ? key <= currentDay ? ' 取得済み' : ' 取得予定' : ''}${draft.has(key) ? ' 選択中' : ''}`);
      button.append(number, amount); grid.append(button);
    }
    const details = el('calendar-details'), records = usage.filter(record => record.date === calendarDate), heading = document.createElement('h3');
    heading.textContent = shortDate(calendarDate, true); details.replaceChildren(heading);
    const addLine = text => { const p = document.createElement('p'); p.textContent = text; details.append(p); };
    if (records.length) {
      addLine(`${calendarDate <= currentDay ? '取得済み' : '取得予定'}：${shortAmount(records.reduce((sum, record) => sum + record.minutes, 0))}（${records.length}件）`);
      for (const record of records) addLine(`${shortAmount(record.minutes, [record])} ／ ${format(record.minutes)}`);
    } else addLine('取得記録はありません。');
    if (draft.get(calendarDate)) addLine(`今回の選択：${shortAmount(draft.get(calendarDate).minutes, [draft.get(calendarDate)])}`);
    const apply = el('calendar-apply'); apply.hidden = calendarTarget === 'browse'; apply.disabled = false;
    el('calendar-error').textContent = '';
    if (calendarTarget === 'record-dates') {
      const input = [...el('record-dates').querySelectorAll('input')].find(input => input.value === calendarDate);
      apply.textContent = input?.checked ? '取得対象から解除' : '取得対象に追加'; apply.disabled = !input || (!input.checked && records.length > 0);
      if (!input) el('calendar-error').textContent = '開始日・終了日の範囲内で選択してください。';
      else if (!input.checked && records.length) el('calendar-error').textContent = '既存の取得記録と重複します。履歴から編集してください。';
    } else {
      apply.textContent = calendarTarget === 'record-start' ? '開始日に設定' : calendarTarget === 'record-end' ? '終了日に設定' : 'この日を選択';
      if (calendarTarget === 'record-end' && calendarDate < el('record-start').value) { apply.disabled = true; el('calendar-error').textContent = '開始日以降を選択してください。'; }
    }
  }
  for (const id of ['record-start', 'record-end', 'entry-date', 'adjust-date']) el(id).addEventListener('click', () => openCalendar(id));
  el('select-calendar-dates').addEventListener('click', () => openCalendar('record-dates'));
  el('history-calendar').addEventListener('click', () => openCalendar('browse'));
  el('calendar-grid').addEventListener('click', event => { const button = event.target.closest('button[data-date]'); if (button) { calendarDate = button.dataset.date; renderCalendar(); } });
  el('calendar-apply').addEventListener('click', () => {
    if (calendarTarget === 'record-dates') {
      const input = [...el('record-dates').querySelectorAll('input')].find(input => input.value === calendarDate);
      if (input && !el('calendar-apply').disabled) { input.click(); renderCalendar(); }
    } else if (calendarTarget !== 'browse') {
      const input = el(calendarTarget); input.value = calendarDate; input.dispatchEvent(new Event('change', { bubbles: true })); calendar.close();
    }
  });
  function moveCalendar(offset) {
    const date = new Date(calendarYear, calendarMonth - 1 + offset, 1, 12);
    if (date.getFullYear() < 1 || date.getFullYear() > 9999) return;
    calendarYear = date.getFullYear(); calendarMonth = date.getMonth() + 1; renderCalendar();
  }
  el('calendar-prev').addEventListener('click', () => moveCalendar(-1)); el('calendar-next').addEventListener('click', () => moveCalendar(1));
  el('calendar-year').addEventListener('change', event => { calendarYear = Number(event.target.value); renderCalendar(); });
  el('calendar-month').addEventListener('change', event => { calendarMonth = Number(event.target.value); renderCalendar(); });
  const swipeViews = [document.querySelector('.wrap'), el('history-view')];
  let gesture = null, wheelBusy = false, swipeFrame = 0, swipeTimer = 0;
  function clearSwipe(show = gesture?.fromHistory) {
    if (!gesture) return;
    gesture = null; cancelAnimationFrame(swipeFrame); swipeFrame = 0; clearTimeout(swipeTimer);
    swipeViews.forEach(view => { view.classList.remove('swipe-view', 'swipe-settle'); view.style.removeProperty('--swipe-x'); });
    swipeViews[0].hidden = show; swipeViews[1].hidden = !show;
    if (!show) syncResultHeight();
  }
  function showHistory(show) {
    if (!ready || document.querySelector('dialog[open]')) return;
    clearSwipe(show);
    document.querySelector('.wrap').hidden = show; el('history-view').hidden = !show;
    if (show) { renderHistory(); refresh(); }
    else { syncResultHeight(); calculate(); }
  }
  el('open-history').addEventListener('click', () => showHistory(true));
  el('back-calculator').addEventListener('click', () => showHistory(false));
  document.addEventListener('focusin', event => { if (event.target instanceof HTMLSelectElement) wheelBusy = true; });
  document.addEventListener('focusout', event => { if (event.target instanceof HTMLSelectElement) wheelBusy = false; });
  document.addEventListener('change', () => { wheelBusy = false; });
  document.addEventListener('pointerdown', event => {
    if (!event.isPrimary) { clearSwipe(); return; }
    if (gesture) clearSwipe(gesture.settling ? gesture.toHistory : gesture.fromHistory);
    if (!ready || event.pointerType === 'mouse' || document.querySelector('dialog[open]') || event.target.closest('input, select, textarea, label, button, dialog, summary, a, [contenteditable]')) return;
    if (wheelBusy) { document.activeElement?.blur(); return; }
    gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, fromHistory: !swipeViews[1].hidden, locked: false, width: root.clientWidth };
  }, { passive: true });
  function moveSwipe(state, dx) {
    const current = swipeViews[state.fromHistory ? 1 : 0], next = swipeViews[state.fromHistory ? 0 : 1];
    current.style.setProperty('--swipe-x', `${dx}px`);
    next.style.setProperty('--swipe-x', `${dx + (state.fromHistory ? -state.width : state.width)}px`);
  }
  document.addEventListener('pointermove', event => {
    const state = gesture;
    if (!state || state.settling || event.pointerId !== state.id) return;
    const dx = event.clientX - state.x, dy = event.clientY - state.y;
    if (!state.locked) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
      if (Math.abs(dx) <= Math.abs(dy) * 1.5 || dx * (state.fromHistory ? 1 : -1) <= 0) { clearSwipe(); return; }
      state.locked = true;
      swipeViews.forEach(view => { view.hidden = false; view.classList.add('swipe-view'); });
      syncResultHeight(); moveSwipe(state, 0);
    }
    state.dx = state.fromHistory ? Math.max(0, Math.min(dx, state.width)) : Math.min(0, Math.max(dx, -state.width));
    if (!swipeFrame) swipeFrame = requestAnimationFrame(() => { swipeFrame = 0; if (gesture === state) moveSwipe(state, state.dx); });
  }, { passive: true });
  document.addEventListener('pointerup', event => {
    const state = gesture;
    if (!state || event.pointerId !== state.id || state.settling) return;
    if (!state.locked || wheelBusy || document.querySelector('dialog[open]')) { clearSwipe(); return; }
    const dx = event.clientX - state.x, dy = event.clientY - state.y;
    const commit = dx * (state.fromHistory ? 1 : -1) >= 35 && Math.abs(dx) > Math.abs(dy) * 1.5;
    state.toHistory = commit ? !state.fromHistory : state.fromHistory; state.settling = true;
    cancelAnimationFrame(swipeFrame); swipeFrame = 0;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { showHistory(state.toHistory); return; }
    moveSwipe(state, state.dx);
    swipeViews.forEach(view => view.classList.add('swipe-settle'));
    swipeFrame = requestAnimationFrame(() => { swipeFrame = 0; if (gesture === state) moveSwipe(state, commit ? (state.fromHistory ? state.width : -state.width) : 0); });
    swipeTimer = setTimeout(() => { if (gesture === state) showHistory(state.toHistory); }, 190);
  }, { passive: true });
  document.addEventListener('pointercancel', () => clearSwipe());
  window.addEventListener('resize', () => clearSwipe(gesture?.settling ? gesture.toHistory : gesture?.fromHistory));
  window.addEventListener('blur', () => clearSwipe(gesture?.settling ? gesture.toHistory : gesture?.fromHistory));
  document.addEventListener('visibilitychange', () => { if (document.hidden) clearSwipe(); });
  window.addEventListener('storage', event => { if (event.key === KEY) refresh(); });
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
