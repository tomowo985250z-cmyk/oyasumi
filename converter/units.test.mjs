import assert from 'node:assert/strict';
import { categories, convert, parseValue, parseFraction, formatInput, formatValue, formatDetail } from './units.mjs';
// Independently tabulated base-unit references (N·m, Pa, m, kg, °C, mm/s, L).
const references = {
  torque: { 'in-lb': 0.1129848290276167, 'ft-lb': 1.3558179483314004, 'in-oz': 0.007061551814226043, 'N·m': 1, 'cN·m': 0.01, 'kgf·cm': 0.0980665, 'kgf·m': 9.80665 },
  pressure: { psi: 6894.757293168361, inHg: 3386.389, 'inH₂O': 249.0889, Pa: 1, kPa: 1000, MPa: 1000000, bar: 100000, 'kgf/cm²': 98066.5, hPa: 100, mmHg: 133.3224, 'mmH₂O': 9.80665 },
  length: { in: 0.0254, ft: 0.3048, mil: 0.0000254, mm: 0.001, cm: 0.01, m: 1, 'μm': 0.000001 },
  mass: { lb: 0.45359237, oz: 0.028349523125, kg: 1, g: 0.001, mg: 0.000001 },
  volume: { 'US gal': 3.785411784, 'US qt': 0.946352946, 'US pt': 0.473176473, 'US fl oz': 0.0295735295625, L: 1, mL: 0.001 },
  vibration: { IPS: 25.4, 'mm/s': 1, 'cm/s': 10, 'm/s': 1000 },
};
const near = (actual, expected, floor = 1e-300) => assert.ok(Math.abs(actual - expected) <= 2e-12 * Math.max(floor, Math.abs(expected)), `${actual} != ${expected}`);
assert.deepEqual(categories.map(category => category.name), ['トルク', '圧力', '寸法', '質量', '液体容量', '温度', '振動速度']);
let pairs = 0;
for (const category of categories) {
  if (category.id === 'temperature') continue;
  assert.deepEqual(category.units.map(unit => unit.id), Object.keys(references[category.id]));
  for (const from of category.units) for (const to of category.units) {
    for (const input of [0, 1, -123.4567890123, 1e-9, 1e-24, -1e-24, 987654321.12345]) {
      const result = convert(input, category.id, from.id, to.id);
      near(result, input * references[category.id][from.id] / references[category.id][to.id]);
      near(convert(result, category.id, to.id, from.id), input);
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
assert.equal(convert(0, 'pressure', 'psi', 'Pa'), 0);
assert.throws(() => convert(1, 'pressure', 'psig', 'Pa'), RangeError);
assert.throws(() => convert(1, 'pressure', 'psia', 'Pa'), RangeError);
for (const [fahrenheit, celsius] of [[-459.67, -273.15], [-40, -40], [-4, -20], [0, -17.77777777777778], [32, 0], [212, 100]]) {
  near(convert(fahrenheit, 'temperature', '°F', '°C'), celsius, 1);
  near(convert(celsius, 'temperature', '°C', '°F'), fahrenheit, 1);
}
assert.deepEqual(categories.find(category => category.id === 'temperature').units.map(unit => unit.id), ['°F', '°C']);
near(convert(1, 'volume', 'US pt', 'US fl oz'), 16);
near(convert(1, 'mass', 'lb', 'oz'), 16);
near(convert(1, 'vibration', 'IPS', 'mm/s'), 25.4);
assert.equal(convert(0, 'pressure', 'psi', 'kPa'), 0); // Never assumes atmosphere.
near(convert(12, 'torque', 'in-lb', 'ft-lb'), 1);
near(convert(1, 'length', 'ft', 'in'), 12);
assert.equal(convert(1.23456789012345, 'length', 'in', 'in'), 1.23456789012345);
for (const text of ['', '-', '.', '1e3', 'Infinity', '1,000', '1.2.3']) assert.equal(parseValue(text), null);
assert.equal(parseValue('-0.25'), -0.25);
for (const [text, inches, millimeters] of [['1/8', 0.125, 3.175], ['3/16', 0.1875, 4.7625], ['7/16', 0.4375, 11.1125], ['1 1/4', 1.25, 31.75], ['-1 1/4', -1.25, -31.75], ['0/8', 0, 0], ['1/999999999999999', 1 / 999999999999999, 25.4 / 999999999999999]]) {
  assert.equal(parseFraction(text), inches);
  near(convert(parseFraction(text), 'length', 'in', 'mm'), millimeters);
  near(convert(millimeters, 'length', 'mm', 'in'), inches);
}
for (const text of ['', '1/', '/8', '1/0', '1/00', '1 1/0', '1.5/2', '1/-2', '1 2 3/4', '9007199254740992/1']) assert.equal(parseFraction(text), null);
assert.equal(formatValue(-0), '0');
assert.equal(formatValue(1e15), '表示範囲外');
assert.equal(formatValue(1e-9), '0.000000001');
assert.equal(formatValue(-1e-24), '−1e−24');
assert.equal(formatValue(1 / 3), '≈0.3333');
assert.equal(formatValue(1.23456789012345), '≈1.235');
assert.equal(formatValue(1e100), '表示範囲外');
assert.equal(formatValue(1e-100), '1e−100');
for (const value of [Number.MIN_VALUE, 1e-100, 1e-24, -1e-24, -0.123456789012345, 123456789012345, Number.MAX_VALUE]) {
  const text = formatValue(value);
  assert.ok(Number(text.replace(/[≈,]/g, '').replace(/−/g, '-')) !== 0);
  assert.ok(!text.includes('…'));
  if (text !== '表示範囲外') assert.equal(text.startsWith('≈'), Number(text.replace(/≈/g, '').replace(/−/g, '-')) !== value);
  const detail = formatDetail(value);
  assert.ok(detail.startsWith('≈') === (Number(detail.replace(/[≈,]/g, '').replace(/−/g, '-')) !== value));
}
for (const [input, display] of [['', ''], ['-', '−'], ['.5', '0.5'], ['-.5', '−0.5'], ['1234567.8900', '1,234,567.8900'], ['-1234567', '−1,234,567'], ['0', '0']]) assert.equal(formatInput(input), display);
assert.throws(() => convert(Number.MIN_VALUE, 'length', 'mm', 'm'), RangeError);
assert.throws(() => convert(Infinity, 'length', 'in', 'm'), RangeError);
assert.throws(() => convert(Number.MAX_VALUE, 'length', 'm', 'mm'), RangeError);
assert.throws(() => convert(1, 'length', 'in', 'kg'), RangeError);
console.log(`PASS ${pairs} unit pairs; inverse conversions, aliases, inch fractions, zero denominator, tiny values, negative temperatures, invalid/overflow handling`);

assert.equal(formatDetail(1 / 3), '≈0.33333333');
assert.equal(formatDetail(1.23456789012345), '≈1.2345679');
assert.equal(formatDetail(-0.123456789), '≈−0.12345679');
assert.equal(formatDetail(123456789.123), '≈123,456,790');
assert.equal(formatDetail(0.009525), '0.009525');
assert.equal(formatDetail(-0), '0');

for (const value of [1.23, -0.00123, 100, 1e-24]) {
  assert.ok(!formatValue(value).includes('≈'));
  assert.ok(!/\.\d*0(?:e|$)/.test(formatValue(value)));
}
for (const [value, display] of [[1.2344, '≈1.234'], [1.2345, '≈1.235'], [-1.2344, '≈−1.234'], [-1.2345, '≈−1.235'], [999.9995, '≈1000'], [0.0004999, '0.0004999'], [0.0005, '0.0005'], [-0.0005, '−0.0005'], [-0.0004, '−0.0004'], [1234567.8912, '表示範囲外'], [4.7625, '≈4.763'], [0.375, '0.375']]) assert.equal(formatValue(value), display);
console.log('PASS three-decimal rounding, half boundaries, tiny nonzero values, negative values; eight-digit detail precision');
for (const [fraction, display] of [['3/16', '≈4.763'], ['7/16', '≈11.113'], ['-3/16', '≈−4.763']]) {
  const value = convert(parseFraction(fraction), 'length', 'in', 'mm');
  assert.equal(formatValue(value), display);
}
assert.equal(formatValue(1.23449999999999), '≈1.234');

for (const sign of [1, -1]) {
  for (const [value, display] of [[999999, '999999'], [999999.9994, '999999.999'], [999999.99949, '999999.999'], [999999.9995, '表示範囲外'], [999999.9996, '表示範囲外'], [1000000, '表示範囲外']]) {
    assert.equal(formatValue(sign * value), display === '表示範囲外' ? display : (value === 999999.9994 || value === 999999.99949 ? '≈' : '') + (sign < 0 ? '−' : '') + display);
  }
  assert.notEqual(formatDetail(sign * 1000000), '表示範囲外');
}
console.log('PASS positive/negative six-integer-digit limits after rounding, carry boundaries, unrestricted details');

const smallCases = [[0.009525, '0.009525'], [0.03125, '0.03125'], [0.0095249, '≈0.009525'], [0.0095251, '≈0.009525'], [0.03124999999999, '≈0.03125'], [0.9994, '0.9994'], [0.9995, '0.9995'], [0.99995, '≈1'], [0.00012345, '≈0.0001235'], [0.0009995, '0.0009995'], [1.2345e-24, '≈1.235e−24'], [9.995e-24, '9.995e−24'], [9.9995e-24, '≈1e−23'], [Number.MIN_VALUE, '4.941e−324']];
for (const sign of [1, -1]) for (const [value, expected] of smallCases) {
  assert.equal(formatValue(sign * value), expected.replace(/^≈?/, prefix => prefix + (sign < 0 ? '−' : '')), `${sign * value}`);
}
for (const category of categories) for (const unit of category.units) {
  for (const value of [0, -0, ...smallCases.map(([value]) => value), 1.2345, -1.2345]) {
    // Same-unit conversion isolates display rounding in every supported category/unit.
    assert.equal(formatValue(convert(value, category.id, unit.id, unit.id)), formatValue(value));
    assert.equal(formatDetail(convert(value, category.id, unit.id, unit.id)), formatDetail(value));
  }
}
assert.equal(formatValue(convert(parseFraction('3/16'), 'length', 'in', 'm')), '≈0.004763');
assert.equal(formatValue(convert(parseFraction('-3/16'), 'length', 'in', 'm')), '≈−0.004763');
console.log('PASS all-category small-value four-significant-digit rounding, signs, zero, subnormals, half/carry boundaries, fractions and eight-digit detail precision');

assert.equal(formatValue(convert(parseFraction('3/8'), 'length', 'in', 'm')), '0.009525');
assert.equal(formatValue(convert(parseFraction('-3/8'), 'length', 'in', 'm')), '−0.009525');
assert.equal(formatValue(0), '0');
assert.equal(formatValue(1.23), '1.23');
assert.equal(formatValue(0.12345), '≈0.1235');
console.log('PASS exact 3/8 in = 0.009525 m without approximation marker, trimmed zeros, rounded-only markers');
