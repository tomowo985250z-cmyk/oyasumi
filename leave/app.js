(() => {
  const DAY = 465, AM = 225, PM = 240, KEY = 'oyasumi:leave-calculator:v1';
  const ids = ['initial-days', 'initial-hours', 'initial-minutes', 'used-days', 'am-half', 'pm-half', 'used-minutes'];
  const form = document.querySelector('#leave-form'), remaining = document.querySelector('#remaining');
  const detail = document.querySelector('#remaining-minutes'), warning = document.querySelector('#warning');
  const fields = Object.fromEntries(ids.map(id => [id, document.querySelector('#' + id)]));
  const value = id => fields[id].value === '' ? null : Number(fields[id].value);
  const blank = id => fields[id].value === '';
  const read = id => value(id) ?? 0;
  const valid = id => { const v = value(id); return v === null || (Number.isFinite(v) && v >= 0 && Number.isInteger(v) && (id === 'initial-minutes' || id === 'used-minutes' ? v % 15 === 0 : true)); };
  const format = minutes => { const sign = minutes < 0 ? '-' : ''; const n = Math.abs(minutes); const days = Math.floor(n / DAY); const rest = n % DAY; return sign + days + '日 ' + Math.floor(rest / 60) + '時間 ' + (rest % 60) + '分'; };
  function calculate() {
    ids.forEach(id => fields[id].setCustomValidity(valid(id) ? '' : '正しい数値を入力してください。'));
    const invalid = ids.some(id => !valid(id));
    const initial = read('initial-days') * DAY + read('initial-hours') * 60 + read('initial-minutes');
    const used = read('used-days') * DAY + read('am-half') * AM + read('pm-half') * PM + read('used-minutes');
    const left = initial - used;
    const any = ids.some(id => !blank(id));
    if (!any) { remaining.textContent = '—'; detail.textContent = '入力すると残数を計算します'; warning.hidden = true; return; }
    remaining.textContent = format(left); detail.textContent = `残り ${format(left)}`;
    warning.hidden = !invalid && left >= 0;
    warning.textContent = invalid ? '入力値を確認してください（時間休・残分は15分単位）' : left < 0 ? `残数を ${Math.abs(left).toLocaleString()} 分超えています` : '';
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(ids.map(id => [id, fields[id].value]))));
  }
  const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (saved) ids.forEach(id => { if (typeof saved[id] === 'string') fields[id].value = saved[id]; });
  form.addEventListener('input', calculate);
  document.querySelector('#reset').addEventListener('click', () => { if (!confirm('入力内容をリセットしますか？')) return; form.reset(); localStorage.removeItem(KEY); calculate(); });
  calculate();
})();
