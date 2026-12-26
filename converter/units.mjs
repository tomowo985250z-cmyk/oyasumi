// Independent conversion model: no DOM, storage, or rounded intermediate values.
const inch = 0.0254;
const foot = 0.3048;
const pound = 0.45359237;
const gravity = 9.80665;
const force = pound * gravity;
const unit = (id, factor, aliases = []) => ({ id, factor, aliases, label: [id, ...aliases].join(' / ') });
export const categories = [
  { id: 'torque', name: 'トルク', units: [unit('in-lb', force * inch), unit('ft-lb', force * foot), unit('in-oz', force * inch / 16), unit('N·m', 1), unit('cN·m', 0.01, ['N·cm']), unit('kgf·cm', gravity / 100), unit('kgf·m', gravity)] },
  // Pressure references are preserved, never inferred or offset by atmosphere.
  { id: 'pressure', name: '圧力', units: [unit('psi', force / (inch * inch)), unit('inHg', 3386.389), unit('inH₂O', 249.0889), unit('Pa', 1), unit('kPa', 1000), unit('MPa', 1000000), unit('bar', 100000), unit('kgf/cm²', gravity * 10000), unit('hPa', 100, ['mbar']), unit('mmHg', 133.3224), unit('mmH₂O', gravity)] },
  { id: 'length', name: '寸法', units: [unit('in', inch), unit('ft', foot), unit('mil', inch / 1000), unit('mm', 0.001), unit('cm', 0.01), unit('m', 1), unit('μm', 0.000001)] },
  { id: 'mass', name: '質量', units: [unit('lb', pound), unit('oz', pound / 16), unit('kg', 1), unit('g', 0.001), unit('mg', 0.000001)] },
  { id: 'volume', name: '液体容量', units: [unit('US gal', 3.785411784), unit('US qt', 3.785411784 / 4), unit('US pt', 3.785411784 / 8), unit('US fl oz', 3.785411784 / 128), unit('L', 1), unit('mL', 0.001, ['cc', 'cm³'])] },
  { id: 'temperature', name: '温度', units: [unit('°F', null), unit('°C', null)] },
  { id: 'vibration', name: '振動速度', units: [unit('IPS', 25.4), unit('mm/s', 1), unit('cm/s', 10), unit('m/s', 1000)] },
];
export function convert(value, categoryId, fromId, toId) {
  const category = categories.find(item => item.id === categoryId);
  const from = category?.units.find(item => item.id === fromId || item.aliases.includes(fromId));
  const to = category?.units.find(item => item.id === toId || item.aliases.includes(toId));
  if (!Number.isFinite(value) || !from || !to) throw new RangeError('Invalid conversion');
  if (from === to) return value;
  const result = categoryId === 'temperature'
    ? (fromId === '°F' ? (value - 32) * 5 / 9 : value * 9 / 5 + 32)
    : value * (from.factor / to.factor);
  if (!Number.isFinite(result) || (categoryId !== 'temperature' && value !== 0 && result === 0)) throw new RangeError('Conversion outside numeric range');
  return result;
}
export function parseValue(text) {
  if (!/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}
export function parseFraction(text) {
  const match = /^(-)?(?:(\d+)\s+)?(\d+)\/(\d+)$/.exec(text.trim());
  if (!match) return null;
  const [whole, numerator, denominator] = [Number(match[2] || 0), Number(match[3]), Number(match[4])];
  if (![whole, numerator, denominator].every(Number.isSafeInteger) || denominator === 0) return null;
  return (match[1] ? -1 : 1) * (whole + numerator / denominator);
}
export function formatInput(text) {
  if (!text) return '';
  const negative = text.startsWith('-');
  const [integer, decimal] = (negative ? text.slice(1) : text).split('.');
  const digits = (integer || (decimal !== undefined ? '0' : '')).replace(/^0+(?=\d)/, '');
  return (negative ? '−' : '') + digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (decimal === undefined ? '' : '.' + decimal);
}
const formatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3, useGrouping: false });
const smallFormatter = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 4, useGrouping: false });
export function formatValue(value) {
  if (Object.is(value, -0)) value = 0;
  const small = Math.abs(value) > 0 && Math.abs(value) < 1;
  const [mantissa, exponent] = small ? Math.abs(value).toExponential().split('e') : [];
  // Resolve binary arithmetic noise at a display rounding boundary only.
  const scaled = small ? Number(mantissa) * 1000 : Math.abs(value) * 1000;
  const half = Math.floor(scaled) + .5;
  const boundary = scaled < Number.MAX_SAFE_INTEGER / 2 && Math.abs(scaled - half) <= Number.EPSILON * Math.max(1, scaled) * 2;
  const rounded = boundary ? (small
    ? Number(`${Math.sign(value) * (Math.floor(scaled) + 1) / 1000}e${exponent}`)
    : Math.sign(value) * (Math.floor(scaled) + 1) / 1000) : value;
  let text = (small ? smallFormatter : formatter).format(rounded);
  if (Math.abs(Number(text)) >= 1000000) return '表示範囲外';
  if (small && Math.ceil(-Math.log10(Math.abs(value))) > 20) text = rounded.toExponential(3).replace(/\.?0+e/, 'e');
  // Ignore floating-point conversion noise, e.g. 3/8 in -> 0.009524999999999999 m.
  const approximate = Math.abs(Number(text) - value) > Number.EPSILON * Math.max(Math.abs(value), Math.abs(Number(text))) * 2;
  return (approximate ? '≈' : '') + text.replace(/-/g, '−');
}
const detailFormatter = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 12, useGrouping: true });
export function formatDetail(value) {
  if (Object.is(value, -0)) value = 0;
  let text = detailFormatter.format(value);
  // Prefer ordinary decimals; use scientific notation only for very long values.
  if (text.length > 28) text = value.toExponential(11).replace(/\.?0+e/, 'e');
  const rounded = Number(text.replace(/,/g, '')) !== value;
  return (rounded ? '≈' : '') + text.replace(/-/g, '−');
}
