(() => {
  'use strict';
  const $ = id => document.getElementById(id), root = document.documentElement, result = $('result');
  let mode = 'time', expression = '', evaluated = false, total = 0;
  const timeText = (minutes, padded = true) => (minutes < 0 ? '−' : '') + String(Math.floor(Math.abs(minutes) / 60)).padStart(padded ? 4 : 1, '0') + ':' + String(Math.abs(minutes) % 60).padStart(2, '0');
  function timeValue(text) {
    const match = /^(\d+)(?::(\d{0,2}))?$/.exec(text);
    if (!match || Number(match[2] || 0) > 59) throw Error('分は00〜59で入力してください');
    const value = Number(match[1]) * 60 + Number(match[2] || 0);
    if (!Number.isSafeInteger(value)) throw Error('入力可能な範囲を超えています');
    return value;
  }
  function evaluateTime(text) {
    let sum = 0, rest = text, first = true;
    while (rest) {
      const match = /^([+-]?)(\d+(?::\d{0,2})?)/.exec(rest);
      if (!match || (!first && !match[1])) throw Error('時間を入力してください');
      sum += (match[1] === '-' ? -1 : 1) * timeValue(match[2]);
      if (!Number.isSafeInteger(sum)) throw Error('入力可能な範囲を超えています');
      rest = rest.slice(match[0].length); first = false;
    }
    return sum;
  }
  function completeOperand(text) { return text.replace(/(\d+)(?::(\d{0,2}))?$/, (_, hours, minutes) => hours + ':' + (minutes || '').padStart(2, '0')); }
  function timeKey(key) {
    $('error').textContent = '';
    if (key === 'clear') { expression = ''; evaluated = false; }
    else if (key === 'backspace') { expression = expression.slice(0, -1); evaluated = false; }
    else if (key === '+' || key === '-') {
      if (evaluated) expression = timeText(total, false).replace('−', '-');
      evaluated = false;
      if (!expression || expression === '-') expression = key === '-' ? '-' : '';
      else expression = /[+-]$/.test(expression) ? expression.slice(0, -1) + key : completeOperand(expression) + key;
    } else if (key === '=') {
      if (!expression || /[+-]$/.test(expression)) return;
      try { const completed = completeOperand(expression); total = evaluateTime(completed); expression = completed; evaluated = true; } catch (error) { $('error').textContent = error.message; }
    } else {
      if (evaluated) { expression = ''; evaluated = false; }
      const operand = expression.split(/[+-]/).at(-1);
      if (/^\d$/.test(key)) {
        if (operand.includes(':')) { const minutes = operand.split(':')[1]; if (minutes.length >= 2 || (!minutes && Number(key) > 5)) { $('error').textContent = '分は00〜59で入力してください'; return; } }
        expression += key;
      } else if (key === ':' || key === ':00') {
        if (operand.includes(':')) { if (key === ':00' && operand.endsWith(':')) expression += '00'; else return; }
        else expression += (operand ? '' : '0') + key;
      }
    }
    calculate();
  }
  const today = () => { const now = new Date(); return `${String(now.getFullYear()).padStart(4, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getDate()).padStart(2, '0')}`; };
  const isoDate = date => date.toISOString().slice(0, 10);
  const westernDate = date => isoDate(date).replace(/-/g, '/');
  const japanese = new Intl.DateTimeFormat('ja-JP-u-ca-japanese', { era:'long', year:'numeric', month:'numeric', day:'numeric', weekday:'short', timeZone:'UTC' });
  function japaneseDate(date) { const parts = Object.fromEntries(japanese.formatToParts(date).map(part => [part.type, part.value])); return `${parts.era}${parts.year === '1' ? '元' : parts.year}年${parts.month}月${parts.day}日（${parts.weekday}）`; }
  function parseDate(text) {
    if (/^\d{8}$/.test(text)) text = text.slice(0, 4) + '/' + text.slice(4, 6) + '/' + text.slice(6);
    const match = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(text);
    if (!match || +match[1] < 1) throw Error('開始日を西暦年月日で入力してください');
    const iso = `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`, date = new Date(iso + 'T00:00:00Z');
    if (!Number.isFinite(date.getTime()) || isoDate(date) !== iso) throw Error('有効な開始日を入力してください');
    return date;
  }
  function integer(id) { const text = $(id).value; if (text && !/^\d+$/.test(text)) throw Error('年・ヶ月・日は0以上の整数です'); const number = Number(text); if (!Number.isSafeInteger(number)) throw Error('入力可能な範囲を超えています'); return number; }
  function dateAt(year, month, day) { const date = new Date(0); date.setUTCHours(0, 0, 0, 0); date.setUTCFullYear(year, month, day); return date; }
  function addPeriod(start, years, months, days) {
    const target = (start.getUTCFullYear() - 1) * 12 + start.getUTCMonth() + years * 12 + months;
    const year = Math.floor(target / 12) + 1, month = target % 12;
    if (!Number.isSafeInteger(target) || year > 9999) throw Error('期限日は1年〜9999年の範囲です');
    const last = dateAt(year, month + 1, 0).getUTCDate(), date = dateAt(year, month, Math.min(start.getUTCDate(), last));
    date.setUTCDate(date.getUTCDate() + days);
    if (!Number.isFinite(date.getTime()) || date.getUTCFullYear() > 9999) throw Error('期限日は1年〜9999年の範囲です');
    return date;
  }
  function fitResult() { result.style.fontSize = ''; const width = result.parentElement.clientWidth - 24, size = parseFloat(getComputedStyle(result).fontSize); if (result.scrollWidth > width) result.style.fontSize = Math.floor(size * width / result.scrollWidth) + 'px'; for (const id of ['years', 'months', 'days']) { const input = $(id); input.style.fontSize = input.value.length > 4 && input.clientWidth ? Math.floor((input.clientWidth - 16) / (input.value.length * .65)) + 'px' : ''; } }
  function calculate() {
    $('error').textContent = ''; $('result-meta').textContent = ''; result.dataset.negative = 'false';
    try {
      if (mode === 'time') {
        const text = expression.replace(/[+-]$/, ''); total = text ? evaluateTime(text) : 0;
        $('expression').textContent = expression.replace(/\+/g, ' ＋ ').replace(/-/g, ' − ') + (evaluated ? ' ＝' : '');
        $('expression').title = $('expression').textContent; $('expression').scrollLeft = $('expression').scrollWidth;
        result.textContent = timeText(total); result.dataset.negative = String(total < 0);
      } else {
        $('expression').textContent = '期限日'; $('expression').title = ''; $('start-meta').textContent = '';
        const start = parseDate($('start-date').value);
        $('start-meta').textContent = japaneseDate(start); $('calendar-date').value = isoDate(start);
        const date = addPeriod(start, integer('years'), integer('months'), integer('days'));
        result.textContent = westernDate(date); $('result-meta').textContent = japaneseDate(date);
      }
    } catch (error) { result.textContent = '—'; $('error').textContent = error.message; }
    fitResult();
  }
  document.addEventListener('click', event => {
    const button = event.target.closest('button'); if (!button) return;
    if (button.dataset.key) timeKey(button.dataset.key);
    else if (button.dataset.mode) { mode = button.dataset.mode; for (const item of document.querySelectorAll('[data-mode]')) item.setAttribute('aria-pressed', String(item.dataset.mode === mode)); $('time-panel').hidden = mode !== 'time'; $('date-panel').hidden = mode !== 'date'; calculate(); }
    else if (button.id === 'today' || button.id === 'date-clear') { if (button.id === 'date-clear') { for (const id of ['years', 'months', 'days']) $(id).value = ''; document.activeElement?.blur(); } $('start-date').value = today(); calculate(); }
  });
  document.addEventListener('keydown', event => {
    if (mode !== 'time' || event.target instanceof HTMLSelectElement || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key === 'Enter' ? '=' : event.key === 'Backspace' ? 'backspace' : event.key === 'Escape' || event.key === 'Delete' ? 'clear' : event.key;
    if (/^[0-9:+\-=]$/.test(key) || key === 'backspace' || key === 'clear') { event.preventDefault(); timeKey(key); }
  });
  $('date-panel').addEventListener('submit', event => event.preventDefault()); $('date-panel').addEventListener('input', event => { if (event.target.id === 'calendar-date' && event.target.value) $('start-date').value = event.target.value.replace(/-/g, '/'); calculate(); });
  $('calendar-date').addEventListener('change', () => { if ($('calendar-date').value) $('start-date').value = $('calendar-date').value.replace(/-/g, '/'); calculate(); });
  $('start-date').addEventListener('blur', () => { try { $('start-date').value = westernDate(parseDate($('start-date').value)); } catch {} });
  $('date-panel').addEventListener('keydown', event => { if (event.key !== 'Enter' || event.isComposing) return; const ids = ['start-date', 'years', 'months', 'days'], index = ids.indexOf(event.target.id); if (index < 0) return; event.preventDefault(); if (index < 3) $(ids[index + 1]).focus(); else event.target.blur(); });
  $('appearance').addEventListener('change', () => { const value = $('appearance').value; if (value === 'auto') delete root.dataset.theme; else root.dataset.theme = value; fitResult(); });
  let viewportFrame;
  function syncViewport() { cancelAnimationFrame(viewportFrame); viewportFrame = requestAnimationFrame(() => { const viewport = window.visualViewport, height = viewport?.height || innerHeight, main = document.querySelector('main'); root.style.setProperty('--viewport-top', (viewport?.offsetTop || 0) + 'px'); root.style.setProperty('--viewport-height', height + 'px'); main.classList.toggle('compact', height <= 520); main.classList.toggle('tiny', height <= 370); fitResult(); }); }
  window.visualViewport?.addEventListener('resize', syncViewport, { passive:true }); window.visualViewport?.addEventListener('scroll', syncViewport, { passive:true }); window.addEventListener('resize', syncViewport, { passive:true });
  $('start-date').value = today(); calculate(); syncViewport();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js', { updateViaCache:'none' }).catch(() => {});
})();
