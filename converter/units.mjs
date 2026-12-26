// Independent conversion model: no DOM, storage, or rounded intermediate values.
const inch = 0.0254;
const foot = 0.3048;
const pound = 0.45359237;
const gravity = 9.80665;
const force = pound * gravity;
const unit = (id, factor) => ({ id, factor });
export const categories = [
  { id: 'torque', name: 'トルク', units: [unit('in-lb', force * inch), unit('ft-lb', force * foot), unit('N·m', 1), unit('kgf·cm', gravity / 100), unit('kgf·m', gravity)] },
  // psig preserves the input's gauge reference; no atmospheric offset is assumed.
  { id: 'pressure', name: '圧力', units: [unit('psi', force / (inch * inch)), unit('psig', force / (inch * inch)), unit('inHg', 3386.389), unit('kPa', 1000), unit('MPa', 1000000), unit('bar', 100000), unit('kgf/cm²', gravity * 10000), unit('hPa', 100), unit('mbar', 100)] },
  { id: 'length', name: '寸法', units: [unit('in', inch), unit('ft', foot), unit('mil', inch / 1000), unit('mm', 0.001), unit('cm', 0.01), unit('m', 1)] },
  { id: 'mass', name: '質量', units: [unit('lb', pound), unit('oz', pound / 16), unit('kg', 1), unit('g', 0.001)] },
  { id: 'volume', name: '液体容量', units: [unit('US gal', 3.785411784), unit('US pt', 3.785411784 / 8), unit('US fl oz', 3.785411784 / 128), unit('L', 1), unit('mL', 0.001)] },
  { id: 'temperature', name: '温度', units: [unit('°F', null), unit('°C', null)] },
  { id: 'vibration', name: '振動速度', units: [unit('IPS', 25.4), unit('mm/s', 1)] },
];
export function convert(value, categoryId, fromId, toId) {
  const category = categories.find(item => item.id === categoryId);
  const from = category?.units.find(item => item.id === fromId);
  const to = category?.units.find(item => item.id === toId);
  if (!Number.isFinite(value) || !from || !to) throw new RangeError('Invalid conversion');
  if (fromId === toId) return value;
  const result = categoryId === 'temperature'
    ? (fromId === '°F' ? (value - 32) * 5 / 9 : value * 9 / 5 + 32)
    : value * (from.factor / to.factor);
  if (!Number.isFinite(result)) throw new RangeError('Conversion overflow');
  return result;
}
export function parseValue(text) {
  if (!/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}
const formatter = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 12, useGrouping: false });
export function formatValue(value) {
  if (Object.is(value, -0)) value = 0;
  if (value !== 0 && (Math.abs(value) < 1e-6 || Math.abs(value) >= 1e12)) return value.toExponential(11).replace(/\.?0+e/, 'e');
  return formatter.format(value);
}
