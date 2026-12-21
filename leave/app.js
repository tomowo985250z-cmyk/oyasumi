(() => {
  const DAY = 465, AM = 225, PM = 240, KEY = 'oyasumi:leave-calculator:v1';
  const ids = ['initial-days', 'initial-hours', 'initial-minutes', 'used-days', 'am-half', 'pm-half', 'used-minutes'];
  const form = document.querySelector('#leave-form'), remaining = document.querySelector('#remaining'), result = document.querySelector('.result');
  const detail = document.querySelector('#remaining-minutes'), warning = document.querySelector('#warning');
  const usedHoursInput = document.querySelector('#used-hours-input'), usedMinutesInput = document.querySelector('#used-minutes-input');
  const fields = Object.fromEntries(ids.map(id => [id, document.querySelector('#' + id)]));
  const value = id => fields[id].value === '' ? null : Number(fields[id].value);
  const blank = id => fields[id].value === '';
  const read = id => value(id) ?? 0;
  const valid = id => {
    const v = value(id);
    const basic = v === null || (Number.isFinite(v) && v >= 0 && Number.isInteger(v) && (id === 'initial-minutes' || id === 'used-minutes' ? v % 15 === 0 : true));
    const durationParts = [usedHoursInput.value, usedMinutesInput.value].every((part, index) => part === '' || (Number.isFinite(Number(part)) && Number.isInteger(Number(part)) && Number(part) >= 0 && (index === 0 || (Number(part) <= 45 && Number(part) % 15 === 0))));
    return basic && (id !== 'used-minutes' || durationParts);
  };
  const format = minutes => { const sign = minutes < 0 ? '-' : ''; const n = Math.abs(minutes); const days = Math.floor(n / DAY); const rest = n % DAY; return sign + days + '日 ' + Math.floor(rest / 60) + '時間 ' + (rest % 60) + '分'; };
  function showUsedDuration() {
    const total = value('used-minutes');
    usedHoursInput.value = total === null ? '' : String(Math.floor(total / 60));
    usedMinutesInput.value = total === null ? '' : String(total % 60);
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
    const left = initial - used;
    const any = ids.some(id => !blank(id));
    if (!any) { remaining.textContent = '—'; detail.textContent = '入力すると残数を計算します'; warning.hidden = true; result.dataset.balance = 'green'; return; }
    remaining.textContent = format(left); detail.textContent = `残り ${format(left)}`;
    if (!invalid) result.dataset.balance = left < 30 * DAY ? 'green' : left < 40 * DAY ? 'yellow' : 'red';
    warning.hidden = !invalid && left >= 0;
    warning.textContent = invalid ? '入力値を確認してください（時間休・残分は15分単位）' : left < 0 ? `残数を ${Math.abs(left).toLocaleString()} 分超えています` : '';
    if (!invalid) {
      const savedBalance = Object.fromEntries(ids.map(id => [id, fields[id].value]));
      savedBalance.remainingMinutes = left;
      localStorage.setItem(KEY, JSON.stringify(savedBalance));
    }
  }
  const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
  function setInitialBalance(total) {
    const days = Math.floor(total / DAY), rest = total % DAY;
    fields['initial-days'].value = String(days);
    fields['initial-hours'].value = String(Math.floor(rest / 60));
    fields['initial-minutes'].value = String(rest % 60);
    ['used-days', 'am-half', 'pm-half', 'used-minutes'].forEach(id => { fields[id].value = ''; });
    usedHoursInput.value = '';
    usedMinutesInput.value = '';
  }
  if (saved) {
    if (Number.isInteger(saved.remainingMinutes) && saved.remainingMinutes >= 0) setInitialBalance(saved.remainingMinutes);
    else {
      ids.forEach(id => { if (typeof saved[id] === 'string') fields[id].value = saved[id]; });
      showUsedDuration();
      if (ids.every(valid)) {
        const initial = read('initial-days') * DAY + read('initial-hours') * 60 + read('initial-minutes');
        const used = read('used-days') * DAY + read('am-half') * AM + read('pm-half') * PM + read('used-minutes');
        setInitialBalance(initial - used);
      }
    }
  }
  showUsedDuration();
  form.addEventListener('input', event => { if (event.target === usedHoursInput || event.target === usedMinutesInput) syncUsedDuration(); calculate(); });
  document.querySelector('#reset').addEventListener('click', () => { if (!confirm('入力内容をリセットしますか？')) return; form.reset(); localStorage.removeItem(KEY); calculate(); });
  calculate();
})();
