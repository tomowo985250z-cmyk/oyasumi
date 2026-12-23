(() => {
  'use strict';
  const $ = id => document.getElementById(id), root = document.documentElement, result = $('result');
  const timeIds = ['hours-a', 'minutes-a', 'hours-b', 'minutes-b'];
  let mode = 'time', timeOp = 'add', dateOp = 'difference';
  const integer = (id, empty = 0) => {
    const text = $(id).value;
    if (!text) return empty;
    if (!/^\d+$/.test(text) || !Number.isSafeInteger(Number(text))) throw Error('入力値を確認してください');
    return Number(text);
  };
  function dayNumber(id) {
    const text = $(id).value;
    if (!text) return null;
    const stamp = Date.parse(text + 'T00:00:00Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || text < '0001-01-01' || text > '9999-12-31' || !Number.isFinite(stamp) || new Date(stamp).toISOString().slice(0, 10) !== text) throw Error('日付を確認してください');
    return stamp / 86400000;
  }
  function fitResult() {
    result.style.fontSize = '';
    const size = parseFloat(getComputedStyle(result).fontSize), width = result.parentElement.clientWidth - 24;
    if (result.scrollWidth > width) result.style.fontSize = Math.floor(size * width / result.scrollWidth) + 'px';
    for (const id of ['hours-a', 'hours-b']) { const input = $(id); input.style.fontSize = ''; if (input.value.length > 10) input.style.fontSize = '25px'; }
  }
  function calculate() {
    let text = '—', negative = false;
    $('error').textContent = '';
    $('result-label').textContent = mode === 'time' ? '時間：分' : dateOp === 'difference' ? '残日数' : dateOp === 'add' ? '期限日' : '過去の日付';
    try {
      if (mode === 'time') {
        const values = timeIds.map(id => integer(id)), total = values[0] * 60 + values[1] + (timeOp === 'add' ? 1 : -1) * (values[2] * 60 + values[3]);
        if (!Number.isSafeInteger(total)) throw Error('入力可能な範囲を超えています');
        if (timeIds.some(id => $(id).value !== '')) { negative = total < 0; const absolute = Math.abs(total); text = (negative ? '−' : '') + Math.floor(absolute / 60) + ':' + String(absolute % 60).padStart(2, '0'); }
      } else {
        const start = dayNumber('date-a');
        if (dateOp === 'difference') {
          const end = dayNumber('date-b');
          if (start !== null && end !== null) { const days = start - end; negative = days < 0; text = (negative ? '−' : '') + Math.abs(days) + '日'; }
        } else {
          const days = integer('days', null);
          if (start !== null && days !== null) {
            const date = new Date((start + (dateOp === 'add' ? days : -days)) * 86400000);
            if (!Number.isFinite(date.getTime()) || date.getUTCFullYear() < 1 || date.getUTCFullYear() > 9999) throw Error('日付は1年〜9999年の範囲です');
            text = date.toISOString().slice(0, 10).replace(/-/g, '/');
          }
        }
      }
    } catch (error) { text = '—'; $('error').textContent = error.message; }
    result.textContent = text; result.dataset.negative = String(negative); fitResult();
  }
  function press(attribute, value) { for (const button of document.querySelectorAll(`[${attribute}]`)) button.setAttribute('aria-pressed', String(button.getAttribute(attribute) === value)); }
  document.addEventListener('click', event => {
    const button = event.target.closest('button'); if (!button) return;
    if (button.dataset.mode) { mode = button.dataset.mode; press('data-mode', mode); $('time-panel').hidden = mode !== 'time'; $('date-panel').hidden = mode !== 'date'; }
    if (button.dataset.timeOp) { timeOp = button.dataset.timeOp; press('data-time-op', timeOp); }
    if (button.dataset.dateOp) { dateOp = button.dataset.dateOp; press('data-date-op', dateOp); $('date-b-row').hidden = dateOp !== 'difference'; $('days-row').hidden = dateOp === 'difference'; $('date-a-label').textContent = dateOp === 'difference' ? '対象日' : '起算日'; }
    if (button.dataset.today) { const now = new Date(); $(button.dataset.today).value = `${String(now.getFullYear()).padStart(4, '0')}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`; }
    if (button.id === 'clear') { $('calculator').reset(); document.activeElement?.blur(); }
    calculate();
  });
  $('calculator').addEventListener('submit', event => event.preventDefault());
  $('calculator').addEventListener('input', event => {
    calculate();
    const index = timeIds.indexOf(event.target.id);
    if (index === 1 && /^\d{2}$/.test(event.target.value) && event.inputType?.startsWith('insert') && !event.isComposing) $('hours-b').focus();
  });
  $('calculator').addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault(); const index = timeIds.indexOf(event.target.id);
    if (index >= 0 && index < timeIds.length - 1) $(timeIds[index + 1]).focus(); else event.target.blur();
  });
  $('appearance').addEventListener('change', () => { const value = $('appearance').value; if (value === 'auto') delete root.dataset.theme; else root.dataset.theme = value; fitResult(); });
  let viewportFrame;
  function syncViewport() { cancelAnimationFrame(viewportFrame); viewportFrame = requestAnimationFrame(() => { const viewport = window.visualViewport, height = viewport?.height || innerHeight, main = document.querySelector('main'); root.style.setProperty('--viewport-top', (viewport?.offsetTop || 0) + 'px'); root.style.setProperty('--viewport-height', height + 'px'); main.classList.toggle('compact', height <= 520); main.classList.toggle('tiny', height <= 370); fitResult(); }); }
  window.visualViewport?.addEventListener('resize', syncViewport, { passive: true });
  window.visualViewport?.addEventListener('scroll', syncViewport, { passive: true });
  window.addEventListener('resize', syncViewport, { passive: true });
  calculate(); syncViewport();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
})();
