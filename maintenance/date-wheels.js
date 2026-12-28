(() => {
  'use strict';
  const states = [], parts = [], accentDelay = 140;
  let writing = false, owner, reporting = false, lastActive = false;
  const enabled = () => document.getElementById('date-panel').dataset.startConfirmed === 'true';
  function report() {
    if (reporting) return; reporting = true;
    queueMicrotask(() => { reporting = false; const active = states.some(state => state.held || state.node.dataset.active === 'true'); if (active !== lastActive) { lastActive = active; document.dispatchEvent(new CustomEvent('maintenance-date-wheel', { detail:{ active } })); } });
  }
  function position(state) {
    if (!state.height) return;
    state.target = state.value * state.height;
    state.node.scrollTop = state.target;
  }
  function sync(part) {
    const value = String(Math.max(0, Math.min(99, Number(part.input.value) || 0))).padStart(2, '0');
    part.input.value = value; part.node.dataset.filled = String(Number(value) > 0);
    part.digits.forEach((state, index) => { state.value = Number(value[index]); state.node.setAttribute('aria-valuenow', state.value); position(state); });
  }
  function resetOthers(part) {
    if (owner && owner.part !== part) owner = null;
    for (const other of parts) if (other !== part) {
      other.input.value = '00';
      other.digits.forEach(digit => { digit.held = false; clear(digit); });
      sync(other);
    }
  }
  function write(state, value, force = false) {
    if (state.value === value && !force) return;
    resetOthers(state.part);
    state.value = value; state.node.setAttribute('aria-valuenow', value);
    const part = state.part; part.input.value = part.digits.map(digit => digit.value).join('');
    part.node.dataset.filled = String(Number(part.input.value) > 0);
    writing = true; part.input.dispatchEvent(new Event('change', { bubbles:true })); writing = false;
  }
  function clear(state) { clearTimeout(state.timer); state.node.dataset.active = 'false'; }
  function activate(state) {
    if (!enabled()) return;
    if (owner && owner !== state) return;
    for (const other of states) if (other !== state) clear(other);
    state.node.dataset.active = 'true'; clearTimeout(state.timer);
    state.timer = setTimeout(() => settle(state), accentDelay);
    report();
  }
  function settle(state) {
    if (state.held) return;
    if (state.height && state.node.clientHeight) write(state, Math.max(0, Math.min(9, Math.round(state.node.scrollTop / state.height))));
    position(state); clear(state); report();
  }
  for (const node of document.querySelectorAll('#date-panel .date-part')) {
    const part = { node, input:node.querySelector('input'), digits:[] }, pair = document.createElement('div');
    pair.className = 'date-digit-pair'; parts.push(part);
    for (const [index, place] of ['十の位','一の位'].entries()) {
      const wheel = document.createElement('div'); wheel.className = 'date-digit-wheel'; wheel.tabIndex = 0;
      wheel.dataset.place = index === 0 ? 'tens' : 'ones';
      wheel.setAttribute('role','spinbutton'); wheel.setAttribute('aria-label', `${node.querySelector('span').textContent}、${place}`);
      wheel.setAttribute('aria-valuemin','0'); wheel.setAttribute('aria-valuemax','9');
      for (let digit = 0; digit < 10; digit++) { const item = document.createElement('div'); item.className = 'date-digit-item'; item.textContent = digit; item.setAttribute('aria-hidden','true'); wheel.append(item); }
      const state = { node:wheel, part, value:0, height:0, held:false, target:null }; states.push(state); part.digits.push(state); pair.append(wheel);
      wheel.addEventListener('pointerdown', event => {
        if (!enabled()) { event.preventDefault(); return; }
        if (!event.isPrimary || event.button !== 0) return;
        for (const other of states) if (other !== state) { other.held = false; settle(other); }
        owner = state; state.held = true; state.pointer = event.pointerId; state.target = null; activate(state);
      });
      wheel.addEventListener('scroll', () => {
        if (!enabled()) { position(state); return; }
        if (!state.height || !wheel.clientHeight) return;
        if (state.target !== null && Math.abs(wheel.scrollTop - state.target) < .5) { state.target = null; return; }
        state.target = null;
        write(state, Math.max(0, Math.min(9, Math.round(wheel.scrollTop / state.height)))); activate(state);
      }, { passive:true });
      wheel.addEventListener('scrollend', () => settle(state));
      wheel.addEventListener('keydown', event => {
        if (!enabled()) { event.preventDefault(); return; }
        let value;
        if (/^\d$/.test(event.key)) value = Number(event.key);
        else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') value = Math.max(0, Math.min(9, state.value + (event.key === 'ArrowUp' ? 1 : -1)));
        else if (event.key === 'Home' || event.key === 'End') value = event.key === 'Home' ? 0 : 9;
        else if (event.key === 'Enter') { event.preventDefault(); const next = states[states.indexOf(state) + 1]; next ? next.node.focus() : wheel.blur(); return; }
        else return;
        event.preventDefault(); write(state, value, true); position(state); activate(state);
      });
    }
    node.append(pair); sync(part);
    part.input.addEventListener('change', () => { if (!writing) { resetOthers(part); sync(part); } });
  }
  for (const type of ['pointerup','pointercancel']) document.addEventListener(type, event => {
    if (owner?.pointer !== event.pointerId) return;
    const previous = owner; previous.held = false; owner = null; activate(previous);
  }, true);
  const resize = new ResizeObserver(entries => {
    for (const entry of entries) {
      const state = states.find(state => state.node === entry.target), height = state.node.clientHeight;
      if (!height) continue;
      state.height = height; state.node.style.setProperty('--digit-height', height + 'px'); position(state);
    }
  });
  states.forEach(state => resize.observe(state.node));
  function stopAll() { owner = null; states.forEach(state => { state.held = false; settle(state); }); }
  document.addEventListener('pointerdown', event => {
    if (!document.getElementById('date-panel').hidden && !event.target.closest('.date-digit-wheel')) stopAll();
  }, true);
  window.addEventListener('blur', stopAll);
  document.addEventListener('maintenance-date-reset', () => {
    owner = null; lastActive = false; states.forEach(state => { state.held = false; clear(state); }); parts.forEach(sync); report();
  });
  document.addEventListener('click', event => {
    if (!event.target.closest('#date-clear')) return;
    owner = null; states.forEach(state => { state.held = false; clear(state); }); parts.forEach(sync);
  });
})();
