import { categories, convert, parseValue, parseFraction, formatValue } from './units.mjs';
const $ = id => document.getElementById(id);
let category = categories[0];
let source = category.units[0].id;
let raw = '';
let rows = [];
let fractionMode = false;
let fractionPart = 'numerator';
let fractionNegative = false;
const fraction = { whole: '', numerator: '', denominator: '' };
let pressureReference = 'unspecified';
const pressureReferences = { unspecified: '基準未指定', gauge: 'ゲージ圧', absolute: '絶対圧' };
const fractionActive = () => category.id === 'length' && source === 'in' && fractionMode;
function fractionValue() {
  const sign = fractionNegative ? '-' : '';
  if (!fraction.numerator && !fraction.denominator) return fraction.whole ? parseValue(sign + fraction.whole) : null;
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
function fitNumbers() {
  for (const element of [$('value'), ...document.querySelectorAll('.fraction-digit'), ...rows.map(row => row.number)]) {
    if (!element.getClientRects().length) continue;
    element.style.fontSize = '';
    let size = parseFloat(getComputedStyle(element).fontSize);
    const available = element.clientWidth;
    if (element.tagName === 'INPUT') {
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');
      while (size > 14) {
        context.font = `${getComputedStyle(element).fontWeight} ${size}px ${getComputedStyle(element).fontFamily}`;
        if (context.measureText(element.value || '0').width <= available - 4) break;
        element.style.fontSize = `${--size}px`;
      }
    } else {
      const label = element.previousElementSibling;
      size = Math.min(size, Math.max(14, (element.parentElement.clientHeight - label.offsetHeight - 12) / 1.2));
      element.style.fontSize = `${size}px`;
      const minimum = element.classList.contains('fraction-digit') ? 8 : 14;
      while (element.scrollWidth > available && size > minimum) element.style.fontSize = `${--size}px`;
    }
  }
}
function render() {
  $('value').value = raw;
  const active = fractionActive();
  $('inch-mode').hidden = category.id !== 'length' || source !== 'in';
  $('pressure-reference').hidden = category.id !== 'pressure';
  for (const button of document.querySelectorAll('[data-reference]')) button.setAttribute('aria-pressed', String(button.dataset.reference === pressureReference));
  const sourceDisplay = category.id === 'pressure' && source === 'psi' ? { unspecified: 'psi', gauge: 'psig', absolute: 'psia' }[pressureReference] : source;
  $('unit-name').textContent = sourceDisplay;
  $('input-unit').textContent = category.id === 'pressure' ? sourceDisplay : category.units.find(unit => unit.id === source).label;
  $('results').setAttribute('aria-label', category.id === 'pressure' ? `換算結果：${pressureReferences[pressureReference]}` : '換算結果');
  $('value').hidden = active;
  $('fraction-inputs').hidden = !active;
  $('fraction-sign').hidden = !fractionNegative;
  document.querySelector('[data-key="."]').disabled = active;
  for (const button of document.querySelectorAll('[data-mode]')) button.setAttribute('aria-pressed', String((button.dataset.mode === 'fraction') === fractionMode));
  for (const button of document.querySelectorAll('[data-part]')) {
    button.setAttribute('aria-pressed', String(button.dataset.part === fractionPart));
    $(button.dataset.part + '-value').textContent = fraction[button.dataset.part] || (button.dataset.part === 'whole' ? '0' : '—');
  }
  const value = active ? fractionValue() : parseValue(raw);
  let error = false;
  for (const row of rows) {
    row.element.classList.toggle('source', row.id === source);
    try { row.number.textContent = value === null ? '—' : formatValue(convert(value, category.id, source, row.id)); }
    catch { row.number.textContent = '範囲外'; error = true; }
  }
  $('status').textContent = error ? '換算可能な数値範囲を超えています' : active && fraction.denominator && Number(fraction.denominator) === 0 ? '分母に0は使えません' : category.id === 'pressure' ? `結果の圧力基準：${pressureReferences[pressureReference]}（大気圧補正なし）` : active && value === null ? '欄を選び、整数部・分子・分母を入力' : value === null ? '数値を入力してください' : '表示は最大12桁の有効数字';
  fitNumbers();
}
function rebuild() {
  $('category-name').textContent = category.name;
  rows = category.units.map(unit => {
    const element = document.createElement('div');
    element.className = 'result-row';
    const label = document.createElement('span');
    label.className = 'unit';
    label.textContent = unit.id === 'oz' ? 'oz（質量）' : unit.id === 'US fl oz' ? 'US fl oz（液量）' : unit.label;
    const number = document.createElement('span');
    number.className = 'number';
    element.append(label, number);
    return { id: unit.id, element, number };
  });
  $('results').replaceChildren(...rows.map(row => row.element));
  render();
}
function key(key) {
  if (fractionActive()) {
    if (key === 'AC' || key === 'Delete') { Object.keys(fraction).forEach(part => { fraction[part] = ''; }); fractionNegative = false; fractionPart = 'numerator'; }
    else if (key === 'Backspace') fraction[fractionPart] = fraction[fractionPart].slice(0, -1);
    else if (key === 'sign' || key === '-') fractionNegative = !fractionNegative;
    else if (/^\d$/.test(key) && fraction[fractionPart].length < 15) fraction[fractionPart] = fraction[fractionPart] === '0' ? key : fraction[fractionPart] + key;
    render(); return;
  }
  if (key === 'AC' || key === 'Delete') raw = '';
  else if (key === 'Backspace') raw = raw.slice(0, -1);
  else if (key === 'sign' || key === '-') raw = raw.startsWith('-') ? raw.slice(1) : '-' + raw;
  else if (key === '.' && !raw.includes('.')) raw += raw === '' || raw === '-' ? '0.' : '.';
  else if (/^\d$/.test(key) && raw.replace(/[-.]/g, '').length < 15) raw = raw === '0' ? key : raw === '-0' ? '-' + key : raw + key;
  render();
}
document.querySelector('.keypad').addEventListener('click', event => {
  const button = event.target.closest('[data-key]');
  if (button) key(button.dataset.key);
});
$('inch-mode').addEventListener('click', event => {
  const button = event.target.closest('[data-mode]');
  if (button) { fractionMode = button.dataset.mode === 'fraction'; render(); }
});
$('pressure-reference').addEventListener('click', event => {
  const button = event.target.closest('[data-reference]');
  if (button) { pressureReference = button.dataset.reference; render(); }
});
$('fraction-inputs').addEventListener('click', event => {
  const button = event.target.closest('[data-part]');
  if (button) { fractionPart = button.dataset.part; render(); }
});
document.addEventListener('keydown', event => {
  if ($('picker').open || $('settings').open || event.ctrlKey || event.metaKey || event.altKey) return;
  if (/^[\d.\-]$/.test(event.key) || ['Backspace', 'Delete'].includes(event.key)) { event.preventDefault(); key(event.key); }
});
document.addEventListener('paste', event => {
  if ($('picker').open || $('settings').open) return;
  event.preventDefault();
  const text = event.clipboardData.getData('text').trim().replace(/−/g, '-');
  if (category.id === 'length' && source === 'in' && parseFraction(text) !== null) {
    const match = /^(-)?(?:(\d+)\s+)?(\d+)\/(\d+)$/.exec(text);
    if ([match[2] || '', match[3], match[4]].some(part => part.length > 15)) return;
    fractionMode = true; fractionNegative = !!match[1];
    [fraction.whole, fraction.numerator, fraction.denominator] = [match[2] || '', match[3], match[4]];
    render(); return;
  }
  if (fractionActive()) return;
  if (parseValue(text) !== null && text.replace(/[-.]/g, '').length <= 15) { raw = text; render(); }
});
const wheelState = new WeakMap();
function populate(wheel, options, selected, onSelect) {
  const previous = wheelState.get(wheel);
  if (previous) clearTimeout(previous.timer);
  const state = { options, index: selected, onSelect, timer: null };
  wheelState.set(wheel, state);
  wheel.replaceChildren(...options.map((label, index) => {
    const option = document.createElement('div');
    option.id = `${wheel.id}-${index}`; option.role = 'option'; option.textContent = label;
    option.setAttribute('aria-selected', String(index === selected));
    option.addEventListener('click', () => select(wheel, index, true));
    return option;
  }));
  for (const option of wheel.children) {
    let size = parseFloat(getComputedStyle(option).fontSize);
    while (option.scrollWidth > option.clientWidth && size > 14) option.style.fontSize = `${--size}px`;
  }
  wheel.setAttribute('aria-activedescendant', `${wheel.id}-${selected}`);
  wheel.scrollTop = selected * 44;
}
function select(wheel, index, scroll = false) {
  const state = wheelState.get(wheel);
  index = Math.max(0, Math.min(state.options.length - 1, index));
  if (scroll) wheel.scrollTo({ top: index * 44, behavior: 'instant' });
  if (index === state.index) return;
  state.index = index;
  [...wheel.children].forEach((option, i) => option.setAttribute('aria-selected', String(i === index)));
  wheel.setAttribute('aria-activedescendant', `${wheel.id}-${index}`);
  state.onSelect(index);
}
for (const wheel of document.querySelectorAll('.wheel')) {
  wheel.addEventListener('scroll', () => {
    const state = wheelState.get(wheel);
    clearTimeout(state.timer);
    state.timer = setTimeout(() => select(wheel, Math.round(wheel.scrollTop / 44)), 100);
  });
  wheel.addEventListener('keydown', event => {
    const state = wheelState.get(wheel);
    const target = { ArrowDown: state.index + 1, ArrowUp: state.index - 1, Home: 0, End: state.options.length - 1 }[event.key];
    if (target !== undefined) { event.preventDefault(); select(wheel, target, true); }
  });
}
let draftCategory, draftSource;
function unitWheel() {
  populate($('unit-wheel'), draftCategory.units.map(unit => unit.label), draftCategory.units.findIndex(unit => unit.id === draftSource), index => { draftSource = draftCategory.units[index].id; });
}
function openPicker(focus) {
  draftCategory = category; draftSource = source;
  $('picker').showModal();
  populate($('category-wheel'), categories.map(item => item.name), categories.indexOf(category), index => {
    draftCategory = categories[index]; draftSource = draftCategory.units[0].id; unitWheel();
  });
  unitWheel();
  $(focus).focus();
}
$('category-open').addEventListener('click', () => openPicker('category-wheel'));
$('unit-open').addEventListener('click', () => openPicker('unit-wheel'));
$('picker-done').addEventListener('click', () => {
  // Commit the current wheel positions even if tapped before scroll debounce.
  select($('category-wheel'), Math.round($('category-wheel').scrollTop / 44));
  select($('unit-wheel'), Math.round($('unit-wheel').scrollTop / 44));
  category = draftCategory; source = draftSource;
  $('picker').close(); rebuild();
});
$('settings-open').addEventListener('click', () => $('settings').showModal());
$('settings-close').addEventListener('click', () => $('settings').close());
new ResizeObserver(fitNumbers).observe($('results'));
document.fonts.ready.then(fitNumbers);
rebuild();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
