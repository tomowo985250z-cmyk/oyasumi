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
    const basic = v === null || (Number.isFinite(v) && v >= 0 && Number.isInteger(v) && (id === 'initial-minutes' ? v <= 45 && v % 15 === 0 : id === 'used-minutes' ? v % 15 === 0 : true));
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
  function setInitialBalance(total) {
    const days = Math.floor(total / DAY), rest = total % DAY;
    fields['initial-days'].value = String(days);
    fields['initial-hours'].value = String(Math.floor(rest / 60));
    fields['initial-minutes'].value = String(rest % 60);
    ['used-days', 'am-half', 'pm-half'].forEach(id => { fields[id].value = ''; });
    fields['used-minutes'].value = '';
    usedHoursInput.value = '';
    usedMinutesInput.value = '';
  }
  function saveBalance(total) {
    setInitialBalance(total);
    const savedBalance = Object.fromEntries(ids.map(id => [id, fields[id].value]));
    savedBalance.remainingMinutes = total;
    savedBalance.carryoverSet = carryoverConfigured;
    localStorage.setItem(KEY, JSON.stringify(savedBalance));
  }
  if (saved) {
    if (Number.isInteger(saved.remainingMinutes) && saved.remainingMinutes >= 0) {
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
    const latest = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (Number.isInteger(latest?.remainingMinutes) && latest.remainingMinutes >= 0) setInitialBalance(latest.remainingMinutes);
    showCarryoverEditor(true);
    calculate();
  });
  confirmCarryover.addEventListener('click', () => {
    const left = calculate();
    if (ids.some(id => !valid(id)) || !['initial-days', 'initial-hours', 'initial-minutes'].some(id => fields[id].value !== '')) return;
    carryoverConfigured = true;
    showCarryoverEditor(false);
    saveBalance(left);
    calculate();
    showSavedMessage();
  });
  saveChanges.addEventListener('click', () => {
    const left = calculate();
    if (!carryoverConfigured || ids.some(id => !valid(id))) return;
    saveBalance(left);
    calculate();
    showSavedMessage();
  });
  calculate();
})();
