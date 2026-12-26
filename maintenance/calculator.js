(() => {
  'use strict';
  const $ = id => document.getElementById(id), active = () => document.querySelector('main').dataset.mode === 'calculator';
  let expression = '', evaluated = false, answer = { n:0n, d:1n }, carry = null, resultRequested = false;
  const limit = 1000000000000000n;
  function fraction(text) { const [whole, rest = ''] = text.split('.'); return { n:BigInt((whole || '0') + rest), d:10n ** BigInt(rest.length) }; }
  function operate(a, b, op) {
    if (op === '/' && b.n === 0n) throw Error('0では割れません');
    if (op === '+') return { n:a.n * b.d + b.n * a.d, d:a.d * b.d };
    if (op === '-') return { n:a.n * b.d - b.n * a.d, d:a.d * b.d };
    const value = op === '*' ? { n:a.n * b.n, d:a.d * b.d } : { n:a.n * b.d, d:a.d * b.n };
    if (value.d < 0n) { value.n = -value.n; value.d = -value.d; } return value;
  }
  function evaluate(text) {
    const values = [], ops = []; let rest = text;
    while (rest) {
      const match = /^(-?)(\d+(?:\.\d*)?)/.exec(rest);
      if (!match) throw Error('数値を入力してください');
      let value = values.length === 0 && carry ? { ...carry.value } : fraction(match[2]);
      if (!(values.length === 0 && carry) && match[1]) value.n = -value.n;
      values.push(value); rest = rest.slice(match[0].length);
      if (rest) { if (!/^[+*/-]/.test(rest)) throw Error('式を確認してください'); ops.push(rest[0]); rest = rest.slice(1); if (!rest) throw Error('数値を入力してください'); }
    }
    for (let index = 0; index < ops.length;) {
      if (ops[index] === '*' || ops[index] === '/') { values.splice(index, 2, operate(values[index], values[index + 1], ops[index])); ops.splice(index, 1); }
      else index++;
    }
    return values.reduce((value, item, index) => index ? operate(value, item, ops[index - 1]) : item, { n:0n, d:1n });
  }
  function display(value) {
    const n = value.n < 0n ? -value.n : value.n, d = value.d;
    if (n >= limit * d) throw Error('結果は整数部15桁までです');
    let decimals = 15 - (n / d).toString().length;
    if (n && n < d) { let scaled = n, zeros = 0; while (scaled < d && zeros < 30) { scaled *= 10n; zeros++; } if (scaled < d) throw Error('結果が小さすぎます'); decimals = Math.min(30, 14 + zeros); }
    const scale = 10n ** BigInt(decimals), rounded = (n * scale * 2n + d) / (2n * d);
    if (rounded >= limit * scale) throw Error('結果は整数部15桁までです');
    const whole = rounded / scale, rest = (rounded % scale).toString().padStart(decimals, '0').replace(/0+$/, '');
    return (value.n < 0n && rounded ? '−' : '') + whole + (rest ? '.' + rest : '');
  }
  function render(message = '') {
    if (!active()) return;
    $('result').dataset.confirmed = 'false';
    const formula = expression.replace(/\*/g, ' × ').replace(/\//g, ' ÷ ').replace(/\+/g, ' + ').replace(/-/g, ' − ') + (evaluated ? ' =' : '');
    $('expression').textContent = formula; $('expression').title = formula; $('result-meta').textContent = '';
    try {
      const preview = expression.replace(/[+*/-]+$/, '');
      const operand = !evaluated && !resultRequested && !/[+*/-]$/.test(expression) ? expression.match(/(?:^|[+*/-])(-?\d+(?:\.\d*)?)$/)?.[1] : null;
      const value = operand ? null : evaluated ? answer : preview ? evaluate(preview) : { n:0n, d:1n };
      $('result').textContent = operand ? operand.replace('-', '−') : display(value); $('result').dataset.negative = String(operand ? operand.startsWith('-') : value.n < 0n); $('error').textContent = message;
      $('result').dataset.confirmed = String(evaluated && !message);
    } catch (error) { $('result').textContent = '—'; $('result').dataset.negative = 'false'; $('error').textContent = error.message; }
    document.dispatchEvent(new Event('maintenance-fit'));
  }
  function key(key) {
    let message = '';
    resultRequested = key === '=' || /^[+*/-]$/.test(key);
    if (key === 'clear') { expression = ''; evaluated = false; carry = null; }
    else if (key === 'backspace') { expression = expression.slice(0, -1); evaluated = false; if (carry && !expression.startsWith(carry.prefix)) carry = null; }
    else if (key === '=') {
      if (!expression || /[+*/-]$/.test(expression) || evaluated) return;
      try { answer = evaluate(expression); display(answer); evaluated = true; } catch (error) { message = error.message; }
    } else if (/^[+*/-]$/.test(key)) {
      if (evaluated) { const prefix = display(answer).replace('−', '-'); expression = prefix; carry = { prefix, value:{ ...answer } }; evaluated = false; }
      if (!expression || expression === '-') expression = key === '-' ? '-' : '';
      else if (/[+*/-]$/.test(expression)) { if (key === '-' && /[*/]$/.test(expression)) expression += '-'; else expression = expression.replace(/[+*/-]+$/, key); }
      else expression += key;
    } else if (/^(?:[0-9.]|00)$/.test(key)) {
      if (evaluated) { expression = ''; evaluated = false; carry = null; }
      const operand = expression.split(/[+*/-]/).at(-1);
      if (key === '.' && operand.includes('.')) return;
      if (/\d/.test(key) && operand.replace('.', '').length + key.length > 15) { render('入力は15桁までです'); return; }
      expression += key === '.' && !operand ? '0.' : key;
    }
    if (expression.length > 240) { expression = expression.slice(0, 240); message = '式が長すぎます'; }
    render(message);
  }
  document.addEventListener('calculator-render', () => render());
  document.addEventListener('click', event => { const button = event.target.closest('[data-calc-key]'); if (button && active()) key(button.dataset.calcKey); });
  document.addEventListener('keydown', event => {
    if (!active() || $('settings').open || event.target.closest('#settings-open') || event.target instanceof HTMLSelectElement || event.ctrlKey || event.metaKey || event.altKey) return;
    const value = event.key === 'Enter' ? '=' : event.key === 'Backspace' ? 'backspace' : event.key === 'Escape' || event.key === 'Delete' ? 'clear' : event.key;
    if (/^[0-9.+*/=-]$/.test(value) || value === 'backspace' || value === 'clear') { event.preventDefault(); key(value); }
  });
})();
