import { categories, convert, parseValue, parseFraction, formatInput, formatValue, formatDetail } from './units.mjs';
const $ = id => document.getElementById(id);
const confirmButton = document.querySelector('[data-key="="]');
let category = categories[0];
let source = '';
let target = '';
let confirmed = false;
let raw = '';
let rows = [];
let fractionMode = false;
let fractionPart = 'numerator';
let fractionNegative = false;
const fraction = { whole: '', numerator: '', denominator: '' };
let pressureReference = 'unspecified';
const pressureReferences = { unspecified: '基準未指定', gauge: 'ゲージ圧', absolute: '絶対圧' };
const allUnitLabels = [...categories.flatMap(item => item.units.map(unit => unit.label)), 'psig', 'psia'];
const fractionActive = () => category.id === 'length' && source === 'in' && fractionMode;
const sameUnitAllowed = (item, from, mode) => item.id === 'length' && from === 'in' && mode;
const selectionValid = () => source && target && (source !== target || sameUnitAllowed(category, source, fractionMode));
const unitLabel = id => !id ? '未選択' : category.id === 'pressure' && id === 'psi'
  ? { unspecified: 'psi', gauge: 'psig', absolute: 'psia' }[pressureReference] : category.units.find(unit => unit.id === id).label;
const inputText = () => fractionActive()
  ? `${fractionNegative ? '−' : ''}${fraction.whole ? formatInput(fraction.whole) + ' ' : ''}${formatInput(fraction.numerator)}/${formatInput(fraction.denominator)}` : formatInput(raw);
function resetInputs() {
  confirmed = false;
  raw = '';
  Object.keys(fraction).forEach(part => { fraction[part] = ''; });
  fractionNegative = false;
  fractionPart = 'numerator';
}
function fractionValue() {
  const sign = fractionNegative ? '-' : '';
  return fraction.numerator && fraction.denominator ? parseFraction(`${sign}${fraction.whole || '0'} ${fraction.numerator}/${fraction.denominator}`) : null;
}
const appearanceKey = 'oyasumi.converter.appearance.v1';
function applyAppearance(value) {
  if (value === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = value;
  $('appearance').value = value;
}
try { applyAppearance(['light', 'dark'].includes(localStorage.getItem(appearanceKey)) ? localStorage.getItem(appearanceKey) : 'auto'); } catch { applyAppearance('auto'); }
$('appearance').addEventListener('change', event => {
  applyAppearance(event.target.value);
  try { localStorage.setItem(appearanceKey, event.target.value); } catch { /* Storage is optional. */ }
});
let fitFrame = 0;
let listScrollbarWidth;
function scheduleFit() {
  if (!fitFrame) fitFrame = requestAnimationFrame(() => { fitFrame = 0; fitNumbers(); });
}
function fitNumbers() {
  const context = document.createElement('canvas').getContext('2d');
  const widestUnit = element => {
    const style = getComputedStyle(element);
    context.font = `${style.fontWeight} 100px ${style.fontFamily}`;
    return Math.max(...allUnitLabels.map(label => context.measureText(label).width)) / 100;
  };
  const sourceUnit = $('source-unit');
  context.font = `700 100px ${getComputedStyle(sourceUnit).fontFamily}`;
  const unitWidth = context.measureText(sourceUnit.textContent).width;
  sourceUnit.style.fontSize = `${Math.max(10, Math.min(20, unitWidth ? $('editing-input').clientWidth * 40 / unitWidth : 20))}px`;
  const input = $('value');
  input.style.fontSize = '';
  $('editing-input').style.removeProperty('--normal-number-size');
  $('primary-measurement').style.removeProperty('--normal-number-size');
  $('primary-result').style.fontSize = '';
  const baseSize = Math.max(4, Math.min(parseFloat(getComputedStyle($('primary-result')).fontSize), ($('editing-input').clientHeight - 2) / 1.05));
  $('primary-measurement').style.setProperty('--normal-number-size', `${baseSize}px`);
  $('editing-input').style.setProperty('--normal-number-size', `${baseSize}px`);
  $('editing-input').style.paddingRight = `${sourceUnit.hidden ? 0 : sourceUnit.getBoundingClientRect().width + 8}px`;
  for (const element of [input, ...document.querySelectorAll('.fraction-digit')]) {
    if (!element.getClientRects().length) continue;
    element.style.fontSize = '';
    const style = getComputedStyle(element);
    let size = parseFloat(style.fontSize);
    if (element.tagName === 'INPUT') {
      size = Math.min(size, (element.clientHeight - 2) / 1.05);
      context.font = `${style.fontWeight} 100px ${style.fontFamily}`;
      const width = context.measureText(element.value || element.placeholder).width;
      if (width) size = Math.min(size, (element.clientWidth - 4) * 100 / width);
    } else {
      const parent = element.parentElement, parentStyle = getComputedStyle(parent);
      size = Math.min(size, (parent.clientHeight - 4 - parseFloat(parentStyle.paddingTop) - parseFloat(parentStyle.paddingBottom)) / 1.1);
      context.font = `${style.fontWeight} 100px ${style.fontFamily}`;
      const width = context.measureText(element.textContent).width;
      if (width) size = Math.min(size, (element.clientWidth - 2) * 100 / width);
    }
    element.style.fontSize = `${Math.max(4, size)}px`;
    if (element.tagName !== 'INPUT') {
      const range = document.createRange();
      range.selectNodeContents(element);
      for (let i = 0; i < 2; i++) {
        const width = range.getBoundingClientRect().width;
        if (width <= element.clientWidth - 2) break;
        size *= (element.clientWidth - 2) / width;
        element.style.fontSize = `${Math.max(4, size)}px`;
      }
    }
  }
  const measurement = $('primary-measurement');
  if (measurement.getClientRects().length) {
    const number = $('primary-result'), unit = $('target-name');
    const pendingStyle = getComputedStyle($('result-placeholder'));
    context.font = pendingStyle.fontWeight + ' ' + pendingStyle.fontSize + ' ' + pendingStyle.fontFamily;
    const pendingWidth = context.measureText($('result-placeholder').textContent).width;
    const unitSize = Math.floor(((measurement.clientWidth - pendingWidth) / 2 - 8) / widestUnit(unit) * 100) / 100;
    unit.style.fontSize = unitSize + 'px';
    measurement.style.paddingRight = (unit.getBoundingClientRect().width + 8) + 'px';
    number.style.fontSize = baseSize + 'px';
    const range = document.createRange();
    range.selectNodeContents(number);
    if (range.getBoundingClientRect().width > number.clientWidth - 2) {
      let low = 4, high = baseSize;
      for (let i = 0; i < 16; i++) {
        const size = (low + high) / 2;
        number.style.fontSize = size + 'px';
        if (range.getBoundingClientRect().width > number.clientWidth - 2) high = size;
        else low = size;
      }
      number.style.fontSize = low + 'px';
    }
  }
  const details = [...document.querySelectorAll('#detail .measurement')].filter(element => element.getClientRects().length);
  if (details.length) {
    const measurements = details.map(element => {
      const style = getComputedStyle(element);
      return { element, number: element.querySelector('.number'), unit: element.querySelector('.measurement-unit'),
        width: element.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
        height: element.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) };
    });
    const unitSize = Math.floor(Math.min(...measurements.map(item => Math.min((item.width - 5) / widestUnit(item.unit), item.height * .4 / 1.1))) * 100) / 100;
    for (const item of measurements) {
      item.unit.style.fontSize = `${unitSize}px`;
      let low = 4, high = Math.min(64, (item.height - item.unit.getBoundingClientRect().height - 8) / 1.1);
      for (let i = 0; i < 16; i++) {
        const size = (low + high) / 2;
        item.number.style.fontSize = `${size}px`;
        if (item.number.getBoundingClientRect().width > item.width - 4) high = size;
        else low = size;
      }
      item.number.style.fontSize = `${low}px`;
    }
  }
  const visible = rows.filter(row => row.number.getClientRects().length);
  if (visible.length) {
    const grid = $('results'), count = Math.ceil(rows.length / 2);
    // A newly needed scrollbar must not narrow cards and shrink their text.
    grid.classList.toggle('list-overlay-scrollbar', count * 82 + (count - 1) * 6 <= grid.clientHeight + parseFloat(getComputedStyle(grid).scrollPaddingBottom));
    const measurements = visible.map(row => {
      const element = row.number.parentElement, style = getComputedStyle(row.element);
      const height = row.element.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
      return { element, number: row.number, unit: element.querySelector('.measurement-unit'), height };
    });
    // One unit size for every category; reserve the narrowest card's width.
    if (listScrollbarWidth === undefined) {
      const probe = document.createElement('div');
      probe.style.cssText = 'position:fixed;visibility:hidden;width:100px;height:100px;overflow:scroll';
      document.body.append(probe);
      listScrollbarWidth = probe.offsetWidth - probe.clientWidth;
      probe.remove();
    }
    const rowStyle = getComputedStyle(visible[0].element);
    const cardWidth = (grid.getBoundingClientRect().width - listScrollbarWidth - parseFloat(getComputedStyle(grid).columnGap)) / 2;
    const width = Math.floor(cardWidth - parseFloat(rowStyle.paddingLeft) - parseFloat(rowStyle.paddingRight) - parseFloat(rowStyle.borderLeftWidth) - parseFloat(rowStyle.borderRightWidth)) - 5;
    const widest = widestUnit(measurements[0].unit);
    const minHeight = parseFloat(rowStyle.minHeight) - parseFloat(rowStyle.paddingTop) - parseFloat(rowStyle.paddingBottom) - parseFloat(rowStyle.borderTopWidth) - parseFloat(rowStyle.borderBottomWidth);
    const unitSize = Math.floor(Math.min(width / widest, (minHeight - 4 * 1.1 - 6) / 1.1) * 100) / 100;
    for (const item of measurements) item.unit.style.fontSize = `${unitSize}px`;
    // Only numbers respond to the displayed digits and available cell height.
    let low = 4, high = Math.min(64, ...measurements.map(item => (item.height - item.unit.getBoundingClientRect().height - 6) / 1.1));
    for (let i = 0; i < 16; i++) {
      const size = (low + high) / 2;
      for (const item of measurements) item.number.style.fontSize = `${size}px`;
      const fits = measurements.every(item => item.number.getBoundingClientRect().width <= item.element.clientWidth - 5 && item.element.getBoundingClientRect().height <= item.height - 2);
      if (fits) low = size;
      else high = size;
    }
    for (const item of measurements) item.number.style.fontSize = `${low}px`;
  }
}
function render() {
  $('value').value = formatInput(raw);
  $('heading-category').hidden = !selectionValid();
  $('heading-category').textContent = category.name;
  const active = fractionActive();
  $('value').placeholder = selectionValid() ? '数字入力待ち' : '単位入力待ち';
  $('fraction-numerator').dataset.placeholder = $('value').placeholder.replace('待ち', '\n待ち');
  $('editing-input').dataset.fractionWaiting = String(active && !Object.values(fraction).some(Boolean) && !fractionNegative);
  const inchInput = category.id === 'length' && source === 'in';
  $('inch-mode').hidden = !inchInput;
  document.querySelector('.input-panel').dataset.inputMode = active ? 'fraction' : 'decimal';
  $('pressure-reference').hidden = category.id !== 'pressure';
  for (const button of document.querySelectorAll('[data-reference]')) button.setAttribute('aria-pressed', String(button.dataset.reference === pressureReference));
  $('source-unit').textContent = unitLabel(source);
  $('source-unit').hidden = !source;
  $('target-name').textContent = unitLabel(target);
  for (const id of ['result-reference', 'list-reference']) {
    $(id).hidden = category.id !== 'pressure';
    $(id).textContent = pressureReferences[pressureReference];
  }
  $('results').setAttribute('aria-label', category.id === 'pressure' ? `換算結果：${pressureReferences[pressureReference]}` : '換算結果');
  $('value').hidden = active;
  $('value').disabled = confirmed || !selectionValid();
  $('fraction-inputs').hidden = !active;
  $('confirmed-input').hidden = true;
  $('editing-input').hidden = false;
  $('confirmed-value').textContent = active && fraction.whole ? inputText().replace(' ', '\u2002') : inputText();
  $('confirmed-unit').textContent = unitLabel(source);
  $('fraction-sign').hidden = !fractionNegative;
  for (const button of document.querySelectorAll('[data-mode]')) button.setAttribute('aria-pressed', String((button.dataset.mode === 'fraction') === fractionMode));
  for (const button of document.querySelectorAll('[data-part]')) {
    button.disabled = confirmed || !selectionValid();
    button.setAttribute('aria-pressed', String(button.dataset.part === fractionPart));
    const digit = $(button.dataset.part + '-value');
    digit.dataset.empty = String(!fraction[button.dataset.part]);
    digit.textContent = fraction[button.dataset.part] ? formatInput(fraction[button.dataset.part]) : '未入力';
  }
  const value = !selectionValid() ? null : active ? fractionValue() : parseValue(raw);
  let error = false;
  for (const row of rows) {
    row.number.parentElement.querySelector('.measurement-unit').textContent = unitLabel(row.id);
    row.element.classList.toggle('source', row.id === source);
    row.element.classList.toggle('target', row.id === target && !!selectionValid());
    row.result = null;
    try {
      row.result = value === null ? null : convert(value, category.id, source, row.id);
      row.number.textContent = row.result === null ? '―' : formatValue(row.result);
    }
    catch { row.number.textContent = '範囲外'; error = true; }
    row.element.disabled = row.result === null;
  }
  const result = rows.find(row => row.id === target)?.result;
  if (result == null || error) confirmed = false;
  const canConfirm = result != null && !error;
  document.querySelector('main').dataset.locked = String(confirmed);
  $('selection-open').disabled = confirmed;
  $('confirmed-input').setAttribute('aria-disabled', String(confirmed));
  for (const button of document.querySelectorAll('[data-mode],[data-reference]')) button.disabled = confirmed;
  for (const button of document.querySelectorAll('[data-key]')) {
    button.disabled = button === confirmButton ? !confirmed && !canConfirm : confirmed || (!['AC', 'select'].includes(button.dataset.key) && (!selectionValid() || (button.dataset.key === '.' && active)));
  }
  confirmButton.querySelector('.confirm-label').textContent = confirmed ? '長押しで解除' : '確定';
  if (confirmed) confirmButton.querySelector('.confirm-label').replaceChildren('長押しで', document.createElement('br'), '解除');
  confirmButton.setAttribute('aria-label', confirmed ? '長押しで解除' : '確定');
  confirmButton.querySelector('.hold-progress').hidden = !confirmed;
  $('result-state').textContent = confirmed ? '確定済' : '入力中';
  $('result-state').hidden = !confirmed && !(active ? Object.values(fraction).some(Boolean) : /\d/.test(raw));
  $('primary-result').textContent = result == null ? '' : formatValue(result);
  $('primary-measurement').hidden = !selectionValid();
  $('result-placeholder').hidden = result != null;
  $('result-placeholder').textContent = '待機中';
  $('result-open').dataset.confirmed = String(confirmed);
  document.querySelector('.input-panel').dataset.editing = String(!confirmed && (active ? Object.values(fraction).some(Boolean) || fractionNegative : raw !== ''));
  $('status').textContent = error ? '換算可能な数値範囲を超えています' : active && fraction.denominator && Number(fraction.denominator) === 0 ? '分母に0は使えません' : '';
  scheduleFit();
}
function rebuild() {
  rows = category.units.map(unit => {
    const element = document.createElement('button');
    element.type = 'button';
    element.setAttribute('aria-haspopup', 'dialog');
    element.className = 'result-row';
    const label = document.createElement('span');
    label.className = 'measurement-unit';
    label.textContent = unitLabel(unit.id);
    const number = document.createElement('span');
    number.className = 'number';
    const measurement = document.createElement('span');
    measurement.className = 'measurement';
    measurement.append(number, document.createTextNode(' '), label);
    element.append(measurement);
    const row = { id: unit.id, element, number, result: null };
    element.addEventListener('click', () => {
      if (row.result === null) return;
      $('detail-input').textContent = inputText();
      $('detail-source').textContent = unitLabel(source);
      $('detail-value').textContent = formatDetail(row.result);
      $('detail-unit').textContent = label.textContent;
      $('detail-reference').hidden = category.id !== 'pressure';
      $('detail-reference').textContent = `圧力基準：${pressureReferences[pressureReference]}（大気圧補正なし）`;
      $('detail').showModal();
      scheduleFit();
    });
    return row;
  });
  const selected = [...new Set([source, target])].flatMap(id => rows.filter(row => row.id === id));
  $('results').replaceChildren(...[...selected, ...rows.filter(row => !selected.includes(row))].map(row => row.element));
  $('results').style.setProperty('--result-grid-rows', Math.ceil(rows.length / 2));
  render();
}
function key(key) {
  if (confirmed) return;
  if (key === 'select') { openPicker('category-wheel'); return; }
  if (key === 'AC' || key === 'Delete') { resetInputs(); render(); return; }
  if (!selectionValid()) return;
  if (key === '=') {
    if (confirmButton.disabled) return;
    confirmed = true;
    render(); return;
  }
  confirmed = false;
  if (fractionActive()) {
    if (key === 'Backspace') fraction[fractionPart] = fraction[fractionPart].slice(0, -1);
    else if (key === 'sign' || key === '-') fractionNegative = !fractionNegative;
    else if (/^\d$/.test(key) && fraction[fractionPart].length < 15) fraction[fractionPart] = fraction[fractionPart] === '0' ? key : fraction[fractionPart] + key;
    render(); return;
  }
  if (key === 'Backspace') raw = raw.slice(0, -1);
  else if (key === 'sign' || key === '-') raw = raw.startsWith('-') ? raw.slice(1) : '-' + raw;
  else if (key === '.' && !raw.includes('.')) raw += raw === '' || raw === '-' ? '0.' : '.';
  else if (/^\d$/.test(key) && raw.replace(/[-.]/g, '').length < 15) raw = raw === '0' ? key : raw === '-0' ? '-' + key : raw + key;
  render();
}
function bindTap(container, selector, action) {
  const handled = new WeakSet();
  container.addEventListener('pointerdown', event => {
    const button = event.target.closest(selector);
    if (button) handled.delete(button);
  });
  container.addEventListener('pointerup', event => {
    if (!['touch', 'pen'].includes(event.pointerType)) return;
    const button = event.target.closest(selector);
    if (!button) return;
    // Handle the release immediately and consume its following compatibility click.
    handled.add(button);
    event.preventDefault();
    if (!button.disabled && document.elementFromPoint(event.clientX, event.clientY)?.closest(selector) === button) action(button);
  });
  container.addEventListener('click', event => {
    const button = event.target.closest(selector);
    if (!button || button.disabled) return;
    if (event.detail !== 0 && handled.has(button)) { handled.delete(button); return; }
    action(button);
  });
}
const clearButton = document.querySelector('[data-key="AC"]');
let clearHold = null;
const cancelClearHold = () => { if (clearHold) clearTimeout(clearHold.timer); clearHold = null; };
clearButton.addEventListener('pointerdown', event => {
  if (clearButton.disabled || !event.isPrimary || event.button !== 0 || clearHold) return;
  event.preventDefault(); event.stopPropagation();
  const hold = clearHold = { id:event.pointerId, fired:false, cancelled:false };
  clearButton.setPointerCapture(event.pointerId);
  hold.timer = setTimeout(() => {
    hold.fired = true; resetInputs(); category = categories[0]; source = ''; target = '';
    fractionMode = false; pressureReference = 'unspecified'; rebuild();
  }, 1000);
});
clearButton.addEventListener('pointermove', event => {
  if (event.pointerId !== clearHold?.id) return;
  const r = clearButton.getBoundingClientRect();
  if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) { clearTimeout(clearHold.timer); clearHold.cancelled = true; }
});
clearButton.addEventListener('pointerup', event => {
  if (event.pointerId !== clearHold?.id) return;
  event.preventDefault(); event.stopPropagation();
  const hold = clearHold; cancelClearHold();
  if (!hold.fired && !hold.cancelled) key('AC');
});
for (const type of ['pointercancel', 'lostpointercapture']) clearButton.addEventListener(type, cancelClearHold);
clearButton.addEventListener('click', event => { if (event.detail > 0 || event.pointerType) { event.preventDefault(); event.stopImmediatePropagation(); } });
clearButton.addEventListener('contextmenu', event => event.preventDefault());
window.addEventListener('blur', cancelClearHold);
document.addEventListener('visibilitychange', () => { if (document.hidden) cancelClearHold(); });
bindTap(document.querySelector('.keypad'), '[data-key]', button => key(button.dataset.key));
let unlockFrame = 0, unlockStarted = null, unlockPointer = null, suppressConfirmClick = false;
function cancelUnlock() {
  cancelAnimationFrame(unlockFrame);
  unlockStarted = null;
  confirmButton.style.setProperty('--unlock-progress', '0%');
  confirmButton.querySelector('.hold-progress').setAttribute('aria-valuenow', '0');
}
confirmButton.addEventListener('pointerdown', event => {
  if (!confirmed) { suppressConfirmClick = false; return; }
  if (!event.isPrimary || event.button !== 0) { cancelUnlock(); return; }
  event.preventDefault();
  event.stopPropagation();
  unlockPointer = event.pointerId;
  suppressConfirmClick = true;
  confirmButton.setPointerCapture(event.pointerId);
  unlockStarted = performance.now();
  const tick = now => {
    if (unlockStarted === null || !confirmed) return;
    const progress = Math.min(100, (now - unlockStarted) / 10);
    confirmButton.style.setProperty('--unlock-progress', `${progress}%`);
    confirmButton.querySelector('.hold-progress').setAttribute('aria-valuenow', String(Math.floor(progress)));
    if (progress < 100) unlockFrame = requestAnimationFrame(tick);
    else { cancelUnlock(); confirmed = false; render(); }
  };
  unlockFrame = requestAnimationFrame(tick);
});
confirmButton.addEventListener('pointermove', event => {
  if (event.pointerId !== unlockPointer) return;
  const rect = confirmButton.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) cancelUnlock();
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) confirmButton.addEventListener(type, event => {
  if (event.pointerId !== unlockPointer) return;
  event.preventDefault();
  event.stopPropagation();
  cancelUnlock();
  unlockPointer = null;
});
confirmButton.addEventListener('click', event => {
  if (!suppressConfirmClick) return;
  event.preventDefault(); event.stopImmediatePropagation(); suppressConfirmClick = false;
});
confirmButton.addEventListener('contextmenu', event => event.preventDefault());
window.addEventListener('blur', cancelUnlock);
document.addEventListener('visibilitychange', () => { if (document.hidden) cancelUnlock(); });
$('inch-mode').addEventListener('click', event => {
  if (confirmed) return;
  const button = event.target.closest('[data-mode]');
  if (button) {
    const nextMode = button.dataset.mode === 'fraction';
    if ($('picker').open) { draftFractionMode = nextMode; unitWheel(); return; }
    if (nextMode !== fractionMode) { resetInputs(); fractionMode = nextMode; }
    render();
  }
});
$('pressure-reference').addEventListener('click', event => {
  if (confirmed) return;
  const button = event.target.closest('[data-reference]');
  if (button) {
    if ($('picker').open) { draftPressureReference = button.dataset.reference; updatePickerOptions(); return; }
    pressureReference = button.dataset.reference; confirmed = false; render();
  }
});
bindTap($('fraction-inputs'), '[data-part]', button => {
  if (confirmed) return;
  fractionPart = button.dataset.part;
  confirmed = false;
  render();
});
document.addEventListener('keydown', event => {
  if ($('picker').open || $('settings').open || $('detail').open || $('all-results').open || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === 'Enter' || event.key === '=') { event.preventDefault(); key('='); }
  else if (/^[\d.\-]$/.test(event.key) || ['Backspace', 'Delete'].includes(event.key)) { event.preventDefault(); key(event.key); }
});
document.addEventListener('paste', event => {
  if ($('picker').open || $('settings').open || $('detail').open || $('all-results').open) return;
  event.preventDefault();
  if (confirmed || !selectionValid()) return;
  const text = event.clipboardData.getData('text').trim().replace(/−/g, '-');
  if (category.id === 'length' && source === 'in' && parseFraction(text) !== null) {
    const match = /^(-)?(?:(\d+)\s+)?(\d+)\/(\d+)$/.exec(text);
    if ([match[2] || '', match[3], match[4]].some(part => part.length > 15)) return;
    resetInputs(); fractionMode = true; fractionNegative = !!match[1];
    [fraction.whole, fraction.numerator, fraction.denominator] = [match[2] || '', match[3], match[4]];
    render(); return;
  }
  if (fractionActive()) return;
  if (parseValue(text) !== null && text.replace(/[-.]/g, '').length <= 15) { raw = text; confirmed = false; render(); }
});
const wheelState = new WeakMap();
function updatePickerReady() {
  $('picker-done').disabled = confirmed;
  $('picker-done').setAttribute('aria-busy', String([...document.querySelectorAll('.wheel')].some(wheel => {
    const state = wheelState.get(wheel);
    return state && (state.moving || state.touching);
  })));
}
function populate(wheel, options, selected, onSelect) {
  const previous = wheelState.get(wheel);
  if (previous) clearTimeout(previous.timer);
  const state = { options, index: selected, highlighted: selected, onSelect, timer: null, moving: !!previous?.touching, touching: !!previous?.touching };
  wheelState.set(wheel, state);
  wheel.replaceChildren(...options.map((label, index) => {
    const option = document.createElement('div');
    option.id = `${wheel.id}-${index}`; option.role = 'option'; option.textContent = label;
    option.setAttribute('aria-selected', String(index === selected));
    option.addEventListener('click', () => select(wheel, index));
    return option;
  }));
  for (const option of wheel.children) {
    let size = parseFloat(getComputedStyle(option).fontSize);
    while (option.scrollWidth > option.clientWidth && size > 14) option.style.fontSize = `${--size}px`;
  }
  wheel.setAttribute('aria-activedescendant', `${wheel.id}-${selected}`);
  wheel.scrollTop = selected * 44;
  updatePickerReady();
}
function highlight(wheel, index) {
  const state = wheelState.get(wheel);
  index = Math.max(0, Math.min(state.options.length - 1, index));
  if (index === state.highlighted) return;
  state.highlighted = index;
  [...wheel.children].forEach((option, i) => option.setAttribute('aria-selected', String(i === index)));
  wheel.setAttribute('aria-activedescendant', `${wheel.id}-${index}`);
}
function scheduleSettlement(wheel) {
  const state = wheelState.get(wheel);
  clearTimeout(state.timer);
  state.moving = true;
  state.timer = setTimeout(() => settleWheel(wheel), 160);
  updatePickerReady();
}
function settleWheel(wheel) {
  const state = wheelState.get(wheel);
  clearTimeout(state.timer);
  if (!state.moving || state.touching) return;
  const index = Math.max(0, Math.min(state.options.length - 1, Math.round(wheel.scrollTop / 44)));
  if (Math.abs(wheel.scrollTop - index * 44) > 1) { scheduleSettlement(wheel); return; }
  highlight(wheel, index);
  state.moving = false;
  if (index !== state.index) { state.index = index; state.onSelect(index); }
  updatePickerReady();
}
function select(wheel, index) {
  const state = wheelState.get(wheel);
  index = Math.max(0, Math.min(state.options.length - 1, index));
  wheel.scrollTo({ top: index * 44, behavior: 'instant' });
  highlight(wheel, index);
  scheduleSettlement(wheel);
}
for (const wheel of document.querySelectorAll('.wheel')) {
  wheel.addEventListener('scroll', () => {
    const state = wheelState.get(wheel);
    const index = Math.round(wheel.scrollTop / 44);
    highlight(wheel, index);
    if (!state.moving && !state.touching && index === state.index && Math.abs(wheel.scrollTop - index * 44) < 0.5) return;
    scheduleSettlement(wheel);
  });
  wheel.addEventListener('scrollend', () => settleWheel(wheel));
  wheel.addEventListener('touchstart', () => {
    const state = wheelState.get(wheel);
    state.touching = true;
    state.moving = true;
    clearTimeout(state.timer);
    updatePickerReady();
  }, { passive: true });
  for (const type of ['touchend', 'touchcancel']) wheel.addEventListener(type, event => {
    wheelState.get(wheel).touching = event.targetTouches.length > 0;
    scheduleSettlement(wheel);
  }, { passive: true });
  wheel.addEventListener('keydown', event => {
    const state = wheelState.get(wheel);
    const target = { ArrowDown: state.highlighted + 1, ArrowUp: state.highlighted - 1, Home: 0, End: state.options.length - 1 }[event.key];
    if (target !== undefined) { event.preventDefault(); select(wheel, target); }
  });
}
let draftCategory, draftSource, draftTarget, draftFractionMode, draftPressureReference;
function updatePickerOptions() {
  $('inch-mode').hidden = draftCategory.id !== 'length' || draftSource !== 'in';
  $('pressure-reference').hidden = draftCategory.id !== 'pressure';
  for (const button of document.querySelectorAll('[data-mode]')) button.setAttribute('aria-pressed', String((button.dataset.mode === 'fraction') === draftFractionMode));
  for (const button of document.querySelectorAll('[data-reference]')) button.setAttribute('aria-pressed', String(button.dataset.reference === draftPressureReference));
}
function unitWheel() {
  if (draftSource === draftTarget && !sameUnitAllowed(draftCategory, draftSource, draftFractionMode)) draftTarget = '';
  const from = [{ id: '', label: '未選択' }, ...draftCategory.units];
  const to = from.filter(unit => !unit.id || unit.id !== draftSource || sameUnitAllowed(draftCategory, draftSource, draftFractionMode));
  populate($('unit-wheel'), from.map(unit => unit.label), from.findIndex(unit => unit.id === draftSource), index => {
    draftTarget = to[Math.max(0, Math.min(to.length - 1, Math.round($('target-wheel').scrollTop / 44)))].id;
    draftSource = from[index].id; unitWheel();
  });
  populate($('target-wheel'), to.map(unit => unit.label), to.findIndex(unit => unit.id === draftTarget), index => { draftTarget = to[index].id; });
  updatePickerOptions();
}
function openPicker(focus) {
  if (confirmed) return;
  draftCategory = category; draftSource = source; draftTarget = target;
  draftFractionMode = fractionMode; draftPressureReference = pressureReference;
  $('picker').showModal();
  populate($('category-wheel'), categories.map(item => item.name), categories.indexOf(category), index => {
    draftCategory = categories[index]; draftSource = ''; draftTarget = ''; unitWheel();
  });
  unitWheel();
  $(focus).focus();
}
$('selection-open').addEventListener('click', () => openPicker('category-wheel'));
$('value').addEventListener('click', () => { if (!confirmed) render(); });
$('picker').addEventListener('close', () => {
  for (const wheel of document.querySelectorAll('.wheel')) {
    const state = wheelState.get(wheel);
    clearTimeout(state.timer); state.moving = false; state.touching = false;
  }
  updatePickerReady();
});
$('picker-done').addEventListener('click', () => {
  if (confirmed || !$('picker').open) return;
  // Snapshot all visible choices before source/category settlement rebuilds other wheels.
  const choices = ['category-wheel','unit-wheel','target-wheel'].map(id => {
    const wheel = $(id), state = wheelState.get(wheel);
    const index = Math.max(0, Math.min(state.options.length - 1, Math.round(wheel.scrollTop / 44)));
    clearTimeout(state.timer); state.moving = false; state.touching = false;
    wheel.scrollTo({ top:index * 44, behavior:'instant' });
    return { index, label:state.options[index] };
  });
  const nextCategory = categories[choices[0].index];
  const unitId = choice => nextCategory === draftCategory ? draftCategory.units.find(unit => unit.label === choice.label)?.id || '' : '';
  const nextSource = unitId(choices[1]), nextTarget = unitId(choices[2]);
  draftSource = nextSource;
  draftTarget = nextTarget === nextSource && !sameUnitAllowed(nextCategory, nextSource, draftFractionMode) ? '' : nextTarget;
  draftCategory = nextCategory;
  if (category !== draftCategory || source !== draftSource || target !== draftTarget || fractionMode !== draftFractionMode) resetInputs();
  if (pressureReference !== draftPressureReference) confirmed = false;
  category = draftCategory; source = draftSource; target = draftTarget;
  fractionMode = draftFractionMode; pressureReference = draftPressureReference;
  $('picker').close(); rebuild();
});
$('settings-open').addEventListener('click', () => $('settings').showModal());
$('settings-close').addEventListener('click', () => $('settings').close());
$('result-open').addEventListener('click', () => { $('all-results').showModal(); scheduleFit(); });
$('all-results-close').addEventListener('click', () => $('all-results').close());
$('precision-open').addEventListener('click', () => $('precision-info').showModal());
$('precision-close').addEventListener('click', () => $('precision-info').close());
$('detail-close').addEventListener('click', () => $('detail').close());
$('detail').addEventListener('click', event => {
  const rect = $('detail').getBoundingClientRect();
  if (event.target === $('detail') && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) $('detail').close();
});
const resizeObserver = new ResizeObserver(scheduleFit);
for (const element of [$('results'), $('result-open'), document.querySelector('.input-panel')]) resizeObserver.observe(element);
document.fonts.ready.then(scheduleFit);
let viewportFrame;
function syncViewport() {
  if (document.documentElement.dataset.embedded === 'maintenance') return;
  cancelAnimationFrame(viewportFrame);
  viewportFrame = requestAnimationFrame(() => {
    const viewport = window.visualViewport, height = viewport?.height || innerHeight;
    document.documentElement.style.setProperty('--viewport-top', `${viewport?.offsetTop || 0}px`);
    document.documentElement.style.setProperty('--viewport-height', `${height}px`);
    document.querySelector('main').classList.toggle('compact', height <= 520);
    document.querySelector('main').classList.toggle('tiny', height <= 370);
    scheduleFit();
  });
}
window.visualViewport?.addEventListener('resize', syncViewport, { passive: true });
window.visualViewport?.addEventListener('scroll', syncViewport, { passive: true });
window.addEventListener('resize', syncViewport, { passive: true });
syncViewport();
rebuild();
if (parent !== window && document.documentElement.dataset.embedded === 'maintenance') {
  window.addEventListener('message', event => {
    if (event.source !== parent || event.origin !== location.origin) return;
    if (event.data?.type === 'maintenance-converter-settings') { if (!$('settings').open) $('settings').showModal(); return; }
    if (event.data?.type !== 'maintenance-converter') return;
    if (['auto', 'light', 'dark'].includes(event.data.appearance)) applyAppearance(event.data.appearance);
    if (!event.data.active) {
      cancelUnlock();
      for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
    }
  });
  parent.postMessage({ type:'converter-ready' }, location.origin);
} else if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
