import assert from 'node:assert/strict';
import { categories, convert, parseValue, formatValue, pressureBasis, canConvertPressure } from './units.mjs';
// Independently tabulated base-unit references (N·m, Pa, m, kg, °C, mm/s, L).
const references = {
  torque: { 'in-lb': 0.1129848290276167, 'ft-lb': 1.3558179483314004, 'in-oz': 0.007061551814226043, 'N·m': 1, 'cN·m': 0.01, 'kgf·cm': 0.0980665, 'kgf·m': 9.80665 },
  pressure: { psi: 6894.757293168361, psig: 6894.757293168361, psia: 6894.757293168361, inHg: 3386.389, 'inH₂O': 249.0889, Pa: 1, kPa: 1000, MPa: 1000000, bar: 100000, 'kgf/cm²': 98066.5, hPa: 100, mmHg: 133.3224, 'mmH₂O': 9.80665 },
  length: { in: 0.0254, ft: 0.3048, mil: 0.0000254, mm: 0.001, cm: 0.01, m: 1, 'μm': 0.000001 },
  mass: { lb: 0.45359237, oz: 0.028349523125, kg: 1, g: 0.001, mg: 0.000001 },
  volume: { 'US gal': 3.785411784, 'US qt': 0.946352946, 'US pt': 0.473176473, 'US fl oz': 0.0295735295625, L: 1, mL: 0.001 },
  vibration: { IPS: 25.4, 'mm/s': 1, 'cm/s': 10, 'm/s': 1000 },
};
const near = (actual, expected, floor = 1e-300) => assert.ok(Math.abs(actual - expected) <= 2e-12 * Math.max(floor, Math.abs(expected)), `${actual} != ${expected}`);
assert.deepEqual(categories.map(category => category.name), ['トルク', '圧力', '寸法', '質量', '液体容量', '温度', '振動速度']);
let pairs = 0;
let blocked = 0;
for (const category of categories) {
  if (category.id === 'temperature') continue;
  assert.deepEqual(category.units.map(unit => unit.id), Object.keys(references[category.id]));
  for (const from of category.units) for (const to of category.units) {
    if (category.id === 'pressure' && !canConvertPressure(from.id, to.id)) {
      for (const input of [0, 1, 1e-24]) assert.throws(() => convert(input, category.id, from.id, to.id), /Pressure reference/);
      blocked++; continue;
    }
    for (const input of [0, 1, -123.4567890123, 1e-9, 1e-24, -1e-24, 987654321.12345]) {
      const result = convert(input, category.id, from.id, to.id);
      near(result, input * references[category.id][from.id] / references[category.id][to.id]);
      // Generic units do not acquire an inferred reference on a new input.
      const inverse = category.id === 'pressure' && !canConvertPressure(to.id, from.id) ? 'psi' : from.id;
      near(convert(result, category.id, to.id, inverse), input);
    }
    pairs++;
  }
}
for (const [category, base, alias] of [['torque', 'cN·m', 'N·cm'], ['volume', 'mL', 'cc'], ['volume', 'mL', 'cm³'], ['pressure', 'hPa', 'mbar']]) {
  assert.equal(convert(1e-24, category, base, alias), 1e-24);
  assert.equal(convert(123.456789012345, category, alias, base), 123.456789012345);
  const units = categories.find(item => item.id === category).units;
  assert.equal(units.filter(unit => unit.id === base || unit.aliases.includes(alias)).length, 1);
}
assert.equal(pressureBasis('psi'), '基準不明');
assert.equal(pressureBasis('psig'), 'ゲージ圧');
assert.equal(pressureBasis('psia'), '絶対圧');
assert.equal(convert(0, 'pressure', 'psia', 'Pa'), 0);
assert.equal(canConvertPressure('psig', 'psia'), false);
assert.equal(canConvertPressure('psia', 'psig'), false);
for (const [fahrenheit, celsius] of [[-459.67, -273.15], [-40, -40], [-4, -20], [0, -17.77777777777778], [32, 0], [212, 100]]) {
  near(convert(fahrenheit, 'temperature', '°F', '°C'), celsius, 1);
  near(convert(celsius, 'temperature', '°C', '°F'), fahrenheit, 1);
}
assert.deepEqual(categories.find(category => category.id === 'temperature').units.map(unit => unit.id), ['°F', '°C']);
near(convert(1, 'volume', 'US pt', 'US fl oz'), 16);
near(convert(1, 'mass', 'lb', 'oz'), 16);
near(convert(1, 'vibration', 'IPS', 'mm/s'), 25.4);
assert.equal(convert(0, 'pressure', 'psig', 'kPa'), 0); // Never assumes atmosphere.
near(convert(12, 'torque', 'in-lb', 'ft-lb'), 1);
near(convert(1, 'length', 'ft', 'in'), 12);
assert.equal(convert(1.23456789012345, 'length', 'in', 'in'), 1.23456789012345);
for (const text of ['', '-', '.', '1e3', 'Infinity', '1,000', '1.2.3']) assert.equal(parseValue(text), null);
assert.equal(parseValue('-0.25'), -0.25);
assert.equal(formatValue(-0), '0');
assert.equal(formatValue(1e15), '1e+15');
assert.equal(formatValue(1e-9), '1e-9');
assert.equal(formatValue(-1e-24), '-1e-24');
assert.throws(() => convert(Infinity, 'length', 'in', 'm'), RangeError);
assert.throws(() => convert(Number.MAX_VALUE, 'length', 'm', 'mm'), RangeError);
assert.throws(() => convert(1, 'length', 'in', 'kg'), RangeError);
console.log(`PASS ${pairs} valid unit pairs, ${blocked} pressure-reference restrictions; inverse conversions, aliases, tiny values, negative temperatures, invalid/overflow handling`);
