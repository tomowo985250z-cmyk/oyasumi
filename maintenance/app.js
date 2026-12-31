(() => {
  'use strict';
  const $ = id => document.getElementById(id), root = document.documentElement, result = $('result');
  let mode = 'time', expression = '', evaluated = false, total = 0, hours = '', minutes = null, minuteInput = '', phase = 'hours';
  let timeConfirmed = false;
  let dateStartConfirmed = false, datePeriodStarted = false, dateWheelActive = false, dateStartSource = '';
  const converterFrame = $('converter-frame'), appearanceKey = 'oyasumi.converter.appearance.v1';
  let converterReady = false;
  function syncConverter() {
    const child = converterFrame.contentDocument, childMain = child?.querySelector('main');
    if (child?.documentElement?.dataset.embedded === 'maintenance' && childMain) {
      const main = document.querySelector('main'), box = main.getBoundingClientRect(), style = getComputedStyle(main);
      // Resolve viewport units and safe areas once, in the top-level document.
      const dimensions = { width:box.width + 'px', height:box.height + 'px', gap:style.gap,
        'header-height':document.querySelector('main > header').getBoundingClientRect().height + 'px',
        'result-height':getComputedStyle(result.parentElement).flexBasis };
      for (const side of ['top','right','bottom','left']) dimensions['padding-' + side] = style.getPropertyValue('padding-' + side);
      for (const [name,value] of Object.entries(dimensions)) child.documentElement.style.setProperty('--maintenance-' + name, value);
      for (const name of ['compact','tiny']) childMain.classList.toggle(name, main.classList.contains(name));
    }
    converterFrame.contentWindow?.postMessage({ type:'maintenance-converter', appearance:$('appearance').value, active:mode === 'converter' }, location.origin);
  }
  new ResizeObserver(syncConverter).observe(document.querySelector('main'));
  function applyAppearance(value) {
    value = ['auto', 'light', 'dark'].includes(value) ? value : 'auto';
    $('appearance').value = value;
    if (value === 'auto') delete root.dataset.theme; else root.dataset.theme = value;
    syncConverter(); fitResult();
  }
  converterFrame.addEventListener('load', syncConverter);
  window.addEventListener('message', event => { if (event.source === converterFrame.contentWindow && event.origin === location.origin && event.data?.type === 'converter-ready') { converterReady = true; syncConverter(); } });
  window.addEventListener('storage', event => { if (event.key === appearanceKey) applyAppearance(event.newValue); });
  const keyButton = target => target instanceof Element ? target.closest('#time-panel button, #calculator-panel button, #today') : null;
  const pressedKeys = new Map();
  const releaseKey = event => { pressedKeys.get(event.pointerId)?.classList.remove('key-pressed'); pressedKeys.delete(event.pointerId); };
  if ('PointerEvent' in window) {
    document.addEventListener('pointerdown', event => {
      const button = keyButton(event.target);
      if (!button || button.disabled || event.button !== 0 || pressedKeys.has(event.pointerId)) return;
      event.preventDefault(); pressedKeys.set(event.pointerId, button); button.classList.add('key-pressed');
      try { if (button.id !== 'today') navigator.vibrate?.(10); } catch {}
      button.click();
    }, { capture:true, passive:false });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) document.addEventListener(type, releaseKey, true);
    document.addEventListener('click', event => {
      if (keyButton(event.target) && event.isTrusted && (event.detail > 0 || event.pointerType)) { event.preventDefault(); event.stopImmediatePropagation(); }
    }, true);
    window.addEventListener('blur', () => { for (const button of pressedKeys.values()) button.classList.remove('key-pressed'); pressedKeys.clear(); });
  }
  document.addEventListener('contextmenu', event => { if (keyButton(event.target)) event.preventDefault(); });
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
  const updateMinutes = () => { minutes = minuteInput && Number(minuteInput) <= 55 && Number(minuteInput) % 5 === 0 ? minuteInput.padStart(2, '0') : null; };
  const minuteKeyAllowed = key => phase !== 'minutes' || evaluated || (minuteInput.length === 0 ? /^(?:[0-5]|00)$/.test(key) : minuteInput.length === 1 && /^[05]$/.test(key));
  const clearEntry = () => { hours = ''; minutes = null; minuteInput = ''; phase = 'hours'; };
  function startEntry() { if (evaluated) { expression = ''; evaluated = false; clearEntry(); } }
  function timeKey(key) {
    if (/^(?:\d|00)$/.test(key) && !minuteKeyAllowed(key)) return;
    timeConfirmed = evaluated && key === '=';
    $('error').textContent = '';
    if (key === 'clear') { expression = ''; evaluated = false; total = 0; clearEntry(); }
    else if (key === 'hours' || key === 'minutes') { startEntry(); phase = key; }
    else if (key === 'backspace') {
      if (phase === 'minutes' && !evaluated) { if (minuteInput) minuteInput = minuteInput.slice(0, -1); else phase = 'hours'; updateMinutes(); }
      else if (hours && !evaluated) { hours = hours.slice(0, -1); minutes = null; minuteInput = ''; }
      else {
        const match = /([+-]?)(\d+):([0-5]\d)[+-]?$/.exec(expression);
        if (match && match[2].length > 4) { expression = expression.replace(/[+-]$/, ''); clearEntry(); evaluated = true; calculate(); return; }
        if (match) { expression = expression.slice(0, match.index) + (match[1] === '+' && match.index === 0 ? '' : match[1]); hours = match[2]; minutes = null; phase = 'hours'; }
        else { expression = ''; clearEntry(); }
        evaluated = false;
      }
    } else if (key === '+' || key === '-' || key === '=') {
      if (evaluated) { if (key === '=') return; expression = timeText(total, false).replace('−', '-') + key; evaluated = false; clearEntry(); }
      else if (hours || minuteInput) {
        if (minutes === null) { phase = 'minutes'; calculate(); $('error').textContent = minuteInput ? '分は00〜55の5分刻みで入力してください' : '分を入力してください'; return; }
        expression += (hours || '0') + ':' + minutes;
        clearEntry();
        if (key === '=') { total = evaluateTime(expression); evaluated = true; } else expression += key;
      } else if (key === '=') { phase = 'minutes'; calculate(); $('error').textContent = '分を入力してください'; return; }
      else if (!expression || expression === '-') expression = key === '-' ? '-' : '';
      else if (/[+-]$/.test(expression)) expression = expression.slice(0, -1) + key;
    } else if (/^(?:\d|00)$/.test(key)) {
      startEntry();
      if (phase === 'hours') {
        if (hours.length + key.length > 4) return;
        hours += key; minutes = null; minuteInput = ''; if (hours.length === 4) phase = 'minutes';
      } else {
        if (minuteInput.length + key.length > 2) return;
        minuteInput += key; updateMinutes();
      }
    }
    timeConfirmed = evaluated || phase === 'minutes' && minuteInput.length === 2 && minutes !== null && /^(?:\d|00)$/.test(key);
    calculate();
  }
  const today = () => { const now = new Date(); return `${String(now.getFullYear()).padStart(4, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getDate()).padStart(2, '0')}`; };
  const isoDate = date => date.toISOString().slice(0, 10);
  const westernDate = date => isoDate(date).replace(/-/g, '/');
  const japanese = new Intl.DateTimeFormat('ja-JP-u-ca-japanese', { era:'long', year:'numeric', month:'numeric', day:'numeric', weekday:'short', timeZone:'UTC' });
  function japaneseDate(date) { const parts = Object.fromEntries(japanese.formatToParts(date).map(part => [part.type, part.value])); return `${parts.era}${parts.year === '1' ? '元' : parts.year}年${parts.month}月${parts.day}日`; }
  function westernDateLabel(date) { const weekday = japanese.formatToParts(date).find(part => part.type === 'weekday').value; return `${date.getUTCFullYear()}年${date.getUTCMonth() + 1}月${date.getUTCDate()}日（${weekday}）`; }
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
  function confirmDateStart(source = 'calendar-open') {
    const retainPeriod = dateStartConfirmed && datePeriodStarted && !dateWheelActive && $('result').dataset.confirmed === 'true';
    dateStartConfirmed = false; datePeriodStarted = retainPeriod; dateWheelActive = false;
    try { $('start-date').value = westernDate(parseDate($('start-date').value)); dateStartConfirmed = true; } catch {}
    dateStartSource = dateStartConfirmed ? source : '';
    document.dispatchEvent(new Event('maintenance-date-reset')); calculate();
  }
  function clearDate(all = false) {
    datePeriodStarted = false; dateWheelActive = false;
    if (all) { dateStartConfirmed = false; dateStartSource = ''; $('start-date').value = ''; $('calendar-date').value = ''; }
    for (const id of ['years', 'months', 'days']) $(id).value = '00';
    document.activeElement?.blur(); document.dispatchEvent(new Event('maintenance-date-reset')); calculate();
  }
  let fitFrame = 0;
  function fitDateText() {
    const measure = document.createElement('canvas').getContext('2d');
    for (const id of ['start-date-display', 'start-meta', 'result-meta', 'years', 'months', 'days']) {
      const element = $(id); element.style.fontSize = '';
      const style = getComputedStyle(element), available = element.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      measure.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const width = measure.measureText(element.value ?? element.textContent).width;
      if (available > 0 && width > available) element.style.fontSize = Math.floor(parseFloat(style.fontSize) * available / width) + 'px';
    }
  }
  function fitResult() { if (fitFrame) return; fitFrame = requestAnimationFrame(() => {
    fitFrame = 0; result.style.fontSize = '';
    const panelStyle = mode === 'calculator' ? getComputedStyle(result.parentElement) : null;
    const style = getComputedStyle(result), width = result.parentElement.clientWidth - (panelStyle ? parseFloat(panelStyle.paddingLeft) + parseFloat(panelStyle.paddingRight) : 24);
    let size = parseFloat(style.fontSize);
    let measured = result.scrollWidth;
    if (mode === 'calculator') {
      const reference = document.createElement('span'); reference.textContent = '0000:00'; reference.setAttribute('aria-hidden', 'true');
      Object.assign(reference.style, { position:'absolute', visibility:'hidden', whiteSpace:'nowrap', fontFamily:style.fontFamily, fontSize:style.fontSize, fontWeight:style.fontWeight, fontStyle:style.fontStyle, fontSynthesis:style.fontSynthesis, fontVariantNumeric:style.fontVariantNumeric, letterSpacing:style.letterSpacing });
      result.parentElement.append(reference);
      const timeWidth = result.parentElement.clientWidth - 24, referenceWidth = reference.scrollWidth; reference.remove();
      if (referenceWidth > timeWidth) size = Math.floor(size * timeWidth / referenceWidth);
      result.style.fontSize = size + 'px';
      const range = document.createRange(); range.selectNodeContents(result); measured = range.getBoundingClientRect().width;
    }
    if (measured > width) result.style.fontSize = Math.floor(size * width / measured) + 'px';
    for (const id of ['years', 'months', 'days']) { const input = $(id); input.style.fontSize = input.value.length > 4 && input.clientWidth ? Math.floor((input.clientWidth - 16) / (input.value.length * .65)) + 'px' : ''; }
    if (mode === 'date') fitDateText(); $('expression').scrollLeft = $('expression').scrollWidth;
  }); }
  document.addEventListener('maintenance-fit', fitResult);
  document.fonts.ready.then(fitResult);
  function calculate() {
    if (mode === 'converter') return;
    if (mode === 'calculator') { document.dispatchEvent(new Event('calculator-render')); return; }
    $('error').textContent = ''; $('result-meta').textContent = ''; result.dataset.negative = 'false'; result.dataset.confirmed = 'false'; result.dataset.waiting = 'false';
    try {
      if (mode === 'time') {
        const entry = !evaluated && minutes !== null ? (hours || '0') + ':' + minutes : '';
        const text = (expression + entry).replace(/[+-]$/, '');
        total = text ? evaluateTime(text) : 0;
        const pending = !evaluated && (hours || minuteInput) ? (hours || '0') + ':' + (minuteInput || '--') : '';
        $('entry-hours').textContent = hours || '0'; $('entry-minutes').textContent = minuteInput || '--';
        for (const button of document.querySelectorAll('[data-key="hours"], [data-key="minutes"]')) button.setAttribute('aria-pressed', String(button.dataset.key === phase && !evaluated && !timeConfirmed));
        for (const button of $('hour-keys').querySelectorAll('button')) { button.disabled = !minuteKeyAllowed(button.dataset.key); if (button.disabled) button.classList.remove('key-pressed'); }
        $('expression').textContent = (expression + pending).replace(/\+/g, ' + ').replace(/-(?=\d)/g, ' − ') + (evaluated ? ' =' : '');
        $('expression').title = $('expression').textContent;
        result.textContent = timeText(total); result.dataset.negative = String(total < 0);
        result.dataset.confirmed = String(timeConfirmed && /:\d{2}[+-]\d/.test(text));
      } else {
        $('expression').textContent = '期限日'; $('expression').title = ''; $('start-meta').textContent = '';
        $('start-date-display').textContent = ''; delete result.dataset.date;
        $('date-panel').dataset.startConfirmed = String(dateStartConfirmed);
        $('date-panel').querySelector('.start-panel').dataset.confirmed = String(dateStartConfirmed && !datePeriodStarted);
        for (const id of ['today', 'calendar-open']) $(id).setAttribute('aria-pressed', String(dateStartConfirmed && dateStartSource === id));
        $('date-panel').querySelector('.date-parts').inert = !dateStartConfirmed;
        for (const wheel of $('date-panel').querySelectorAll('[role=spinbutton]')) { wheel.setAttribute('aria-disabled', String(!dateStartConfirmed)); wheel.tabIndex = dateStartConfirmed ? 0 : -1; }
        $('date-start-state').textContent = dateStartConfirmed ? '' : '入力待ち';
        $('date-result-state').textContent = dateStartConfirmed && dateWheelActive ? '入力中' : '';
        if (!dateStartConfirmed) { result.dataset.waiting = 'true'; result.textContent = '待機中'; fitResult(); return; }
        const start = parseDate($('start-date').value);
        $('start-date-display').textContent = japaneseDate(start); $('start-meta').textContent = westernDateLabel(start); $('calendar-date').value = isoDate(start);
        if (!datePeriodStarted) { result.dataset.waiting = 'true'; result.textContent = '待機中'; fitResult(); return; }
        const date = addPeriod(start, integer('years'), integer('months'), integer('days'));
        result.textContent = japaneseDate(date); result.dataset.date = isoDate(date); $('result-meta').textContent = westernDateLabel(date);
        result.dataset.confirmed = String(!dateWheelActive);
      }
    } catch (error) { result.textContent = '—'; $('error').textContent = error.message; }
    fitResult();
  }
  document.addEventListener('click', event => {
    const button = event.target.closest('button'); if (!button) return;
    if (button.dataset.key) timeKey(button.dataset.key);
    else if (button.dataset.mode) { mode = button.dataset.mode; for (const item of document.querySelectorAll('button[data-mode]')) item.setAttribute('aria-pressed', String(item.dataset.mode === mode)); document.querySelector('main').dataset.mode = mode; $('time-panel').hidden = mode !== 'time'; $('date-panel').hidden = mode !== 'date'; $('calculator-panel').hidden = mode !== 'calculator'; converterFrame.hidden = mode !== 'converter'; document.querySelector('.result').hidden = mode === 'converter'; syncConverter(); if (mode === 'converter') converterFrame.contentWindow.focus(); else calculate(); }
    else if (button.id === 'settings-open') { if (mode === 'converter' && converterReady) converterFrame.contentWindow.postMessage({ type:'maintenance-converter-settings' }, location.origin); else $('settings').showModal(); }
    else if (button.id === 'settings-close') $('settings').close();
    else if (button.id === 'today') { event.preventDefault(); $('calendar-date').blur(); $('start-date').value = today(); confirmDateStart('today'); }
    else if (button.id === 'date-clear') clearDate();
    else if (button.id === 'date-clear-all') clearDate(true);
  });
  document.addEventListener('keydown', event => {
    if (mode !== 'time' || $('settings').open || event.target.closest('#settings-open') || event.target instanceof HTMLSelectElement || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key === 'Enter' ? '=' : event.key === 'Backspace' ? 'backspace' : event.key === ':' ? 'minutes' : event.key === 'Escape' || event.key === 'Delete' ? 'clear' : event.key;
    if (/^[0-9+\-=]$/.test(key) || key === 'minutes' || key === 'backspace' || key === 'clear') { event.preventDefault(); timeKey(key); }
  });
  document.addEventListener('maintenance-date-wheel', event => { if (!dateStartConfirmed) return; dateWheelActive = event.detail.active; datePeriodStarted = true; calculate(); });
  $('date-panel').addEventListener('submit', event => event.preventDefault()); $('date-panel').addEventListener('input', event => { if (event.target.id === 'start-date') { dateStartConfirmed = false; datePeriodStarted = false; dateWheelActive = false; $('calendar-date').value = ''; document.dispatchEvent(new Event('maintenance-date-reset')); } calculate(); });
  $('date-panel').addEventListener('focusout', event => { if (event.target instanceof HTMLInputElement) calculate(); });
  $('date-panel').addEventListener('change', () => calculate());
  $('calendar-date').addEventListener('change', () => { if ($('calendar-date').value) $('start-date').value = $('calendar-date').value.replace(/-/g, '/'); confirmDateStart(); });
  $('start-date').addEventListener('blur', () => { try { $('start-date').value = westernDate(parseDate($('start-date').value)); } catch {} });
  $('date-panel').addEventListener('keydown', event => { if (event.key !== 'Enter' || event.isComposing) return; const ids = ['start-date', 'years', 'months', 'days'], index = ids.indexOf(event.target.id); if (index < 0) return; event.preventDefault(); if (index < 3) (document.querySelector('[data-period="' + ids[index + 1] + '"] [role=spinbutton]') || $(ids[index + 1])).focus(); else event.target.blur(); });
  $('appearance').addEventListener('change', () => { const value = $('appearance').value; try { localStorage.setItem(appearanceKey, value); } catch {} applyAppearance(value); });
  $('settings').addEventListener('close', () => { if (mode === 'converter') converterFrame.contentWindow.focus(); });
  try { applyAppearance(localStorage.getItem(appearanceKey)); } catch { applyAppearance('auto'); }
  let viewportFrame;
  function syncViewport() { cancelAnimationFrame(viewportFrame); viewportFrame = requestAnimationFrame(() => { const viewport = window.visualViewport, height = viewport?.height || innerHeight, main = document.querySelector('main'); root.style.setProperty('--viewport-top', (viewport?.offsetTop || 0) + 'px'); root.style.setProperty('--viewport-height', height + 'px'); main.classList.toggle('compact', height <= 520); main.classList.toggle('tiny', height <= 370); fitResult(); syncConverter(); }); }
  window.visualViewport?.addEventListener('resize', syncViewport, { passive:true }); window.visualViewport?.addEventListener('scroll', syncViewport, { passive:true }); window.addEventListener('resize', syncViewport, { passive:true });
  calculate(); syncViewport();
  if (location.hash === '#converter') document.querySelector('.segments [data-mode="converter"]').click();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js', { updateViaCache:'none' }).catch(() => {});
})();
