import assert from 'node:assert/strict';
import { categories, convert, parseValue, formatValue } from './units.mjs';
// Independently tabulated base-unit references (N·m, Pa, m, kg, °C, m/s, L).
const references = {
  torque: { 'in-lb': 0.1129848290276167, 'ft-lb': 1.3558179483314004, 'N·m': 1, 'kgf·cm': 0.0980665, 'kgf·m': 9.80665 },
  pressure: { psi: 6894.757293168361, inHg: 3386.389, kPa: 1000, MPa: 1000000, hPa: 100 },
  length: { in: 0.0254, ft: 0.3048, mm: 0.001, cm: 0.01, m: 1 },
  mass: { lb: 0.45359237, kg: 1 },
  speed: { kt: 0.5144444444444445, 'ft/min': 0.00508, 'km/h': 0.2777777777777778, 'm/s': 1 },
  volume: { 'US gal': 3.785411784, L: 1 },
};
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) <= 2e-12 * Math.max(1, Math.abs(expected)), `${actual} != ${expected}`);
let pairs = 0;
for (const category of categories) {
  if (category.id === 'temperature') continue;
  for (const from of category.units) for (const to of category.units) {
    for (const input of [0, 1, -123.4567890123, 1e-9, 987654321.12345]) {
      const result = convert(input, category.id, from.id, to.id);
      near(result, input * references[category.id][from.id] / references[category.id][to.id]);
      near(convert(result, category.id, to.id, from.id), input);
    }
    pairs++;
  }
}
for (const [fahrenheit, celsius] of [[-459.67, -273.15], [-40, -40], [-4, -20], [0, -17.77777777777778], [32, 0], [212, 100]]) {
  near(convert(fahrenheit, 'temperature', '°F', '°C'), celsius);
  near(convert(celsius, 'temperature', '°C', '°F'), fahrenheit);
}
near(convert(12, 'torque', 'in-lb', 'ft-lb'), 1);
near(convert(1, 'length', 'ft', 'in'), 12);
assert.equal(convert(1.23456789012345, 'length', 'in', 'in'), 1.23456789012345);
for (const text of ['', '-', '.', '1e3', 'Infinity', '1,000', '1.2.3']) assert.equal(parseValue(text), null);
assert.equal(parseValue('-0.25'), -0.25);
assert.equal(formatValue(-0), '0');
assert.equal(formatValue(1e15), '1e+15');
assert.equal(formatValue(1e-9), '1e-9');
assert.throws(() => convert(Infinity, 'length', 'in', 'm'), RangeError);
assert.throws(() => convert(Number.MAX_VALUE, 'length', 'm', 'mm'), RangeError);
assert.throws(() => convert(1, 'length', 'in', 'kg'), RangeError);
console.log(`PASS ${pairs} linear unit pairs: formulas, inverse conversions, negative/zero values; Fahrenheit/Celsius both ways; formatting and invalid/overflow handling`);
