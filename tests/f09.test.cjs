// Run: node --test tests/f09.test.cjs
// Executes the entire active script.js with a minimal event/DOM adapter.
// This is logic/event regression coverage, not a browser layout test.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function app() {
  const elements = [];
  function element(id = '', dataset = {}, classes = '') {
    const listeners = new Map();
    const tokens = new Set(classes.split(' ').filter(Boolean));
    const el = {
      id, dataset, value: '', innerHTML: '', textContent: '', hidden: false, checked: false,
      classList: {
        add: (...xs) => xs.forEach(x => tokens.add(x)),
        remove: (...xs) => xs.forEach(x => tokens.delete(x)),
        contains: x => tokens.has(x),
        toggle(x, force = !tokens.has(x)) { force ? tokens.add(x) : tokens.delete(x); return force; }
      },
      setAttribute(name, value) { this[name] = value; },
      removeAttribute(name) { delete this[name]; },
      addEventListener(type, fn) { if (!listeners.has(type)) listeners.set(type, []); listeners.get(type).push(fn); },
      dispatch(type) { for (const fn of listeners.get(type) || []) fn({ target: el }); },
      querySelector: () => null, querySelectorAll: () => [],
      closest: () => null
    };
    elements.push(el);
    return el;
  }
  const ids = ['baseline', 'acute', 'tryptaseOutput', 'calcTryptase', 'lang-en', 'lang-de', 'resetBtn',
    'flowOutput', 'flowPrompt', 'flowSafety', 'acuteOutput', 'acutePrompt', 'acuteImmediateOutput',
    'switchOutput', 'icmCard', 'gbcaCard', 'nihrOutput', 'view-hsr', 'view-changes',
    'hsr-tab-guidance', 'hsr-tab-acute', 'hsr-tab-switch', 'hsr-tab-tryptase', 'hsr-tab-nihr'];
  ids.forEach(id => element(id));
  // Use the actual active HTML's segment and navigation controls.
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  for (const match of html.matchAll(/<button\b([^>]*)>/g)) {
    const attrs = Object.fromEntries([...match[1].matchAll(/([\w-]+)="([^"]*)"/g)].map(m => [m[1], m[2]]));
    if (!attrs['data-seg'] && !attrs['data-hsr-tab'] && !attrs['data-main-nav']) continue;
    const data = Object.fromEntries(Object.entries(attrs).filter(([k]) => k.startsWith('data-'))
      .map(([k, v]) => [k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase()), v]));
    element('', data, attrs.class || '');
  }
  function query(selector) {
    if (/[ >,]/.test(selector)) return []; // Presentation-only descendants are not mounted.
    return elements.filter(el => {
      for (const m of selector.matchAll(/\.([\w-]+)/g)) if (!el.classList.contains(m[1])) return false;
      for (const m of selector.matchAll(/\[data-([\w-]+)(?:="([^"]*)")?\]/g)) {
        const key = m[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        if (!(key in el.dataset) || (m[2] !== undefined && el.dataset[key] !== m[2])) return false;
      }
      return selector.startsWith('.') || selector.startsWith('[data-');
    });
  }
  const get = id => elements.find(el => el.id === id) || null;
  let ready;
  const document = {
    body: element(), documentElement: {},
    getElementById: get, querySelectorAll: query, querySelector: s => query(s)[0] || null,
    addEventListener(type, fn) { if (type === 'DOMContentLoaded') ready = fn; }
  };
  const source = fs.readFileSync(process.env.F09_SCRIPT || path.join(__dirname, '../script.js'), 'utf8');
  const numericReads = [];
  const Numeric = value => { if (typeof value === 'string') numericReads.push(value); return Number(value); };
  Numeric.isFinite = Number.isFinite;
  vm.runInNewContext(source, { document, window: { requestAnimationFrame: fn => fn() }, console, Number: Numeric });
  ready();
  return {
    get, numericReads, click: id => get(id).dispatch('click'),
    input(id, value, event = 'input') { get(id).value = value; if (event) get(id).dispatch(event); },
    calculate(baseline, acute) { this.input('baseline', baseline); this.input('acute', acute); this.click('calcTryptase'); },
    choose(seg, value) {
      const control = elements.find(el => el.dataset.seg === seg && el.dataset.value === value);
      assert.ok(control, `missing real HTML control ${seg}/${value}`); control.dispatch('click');
    },
    tab(name) { elements.find(el => el.dataset.hsrTab === name).dispatch('click'); },
    get output() { return get('tryptaseOutput').innerHTML; },
    get status() { return get('tryptaseOutput').dataset.state; }
  };
}

const positive = 'The result is suggestive of an IHR.';
const negative = 'The result does not show an acute-over-baseline elevation';
function expectResult(a, significant) {
  assert.equal(a.status, 'result');
  assert.ok(a.output.includes(significant ? positive : negative), a.output);
  assert.ok(!a.output.includes(significant ? negative : positive), a.output);
}
function expectNeutral(a) {
  assert.ok(a.status === undefined || a.status === 'pending');
  assert.ok(!a.output.includes('ng/mL</div>'));
  assert.ok(!a.output.includes(positive) && !a.output.includes(negative));
  assert.ok(a.output.includes('baseline tryptase value.') || a.output.includes('Baseline-Tryptasewert.'));
}

const cases = [
  ['1.1', '3.32', true], ['2.2', '4.64', true], ['5', '8', true],
  ['1.1', '3.319999999999999999999999999999', false],
  ['1.1', '3.320000000000000000000000000001', true],
  ['2.2', '4.639999999999999999999999999999', false],
  ['2.2', '4.640000000000000000000000000001', true],
  ['5', '7.999999999999999999999999999999', false],
  ['5', '8.000000000000000000000000000001', true],
  ['1.234567890123456789', '3.4814814681481481468', true],
  ['1.234567890123456789', '3.4814814681481481467', false],
  ['1.234567890123456789', '3.4814814681481481469', true],
  ['1.100000000000000000000000000001', '3.32', false],
  ['0', '0', false], ['0', '2', true], ['0', '1.99999999999999999999', false],
  ['0', '2.00000000000000000001', true], ['-0', '2', true], ['5', '0', false],
  ['1', '4', true], ['5', '15', true], ['5', '6', false], ['10', '13', false], ['10', '15', true],
  ['1.1e0', '3.32e0', true], ['11e-1', '332e-2', true], ['.5', '2.6', true],
  ['001.1000', '003.32000', true], ['1e2', '122', true],
  ['1e308', '1.2e308', false], // The exact threshold still includes +2.
  ['1e308', '1.2000000000000001e308', true], ['1.7e308', '1.79e308', false],
  ['1e-400', '2', false], ['0', '1e-400', false],
  ['1e-1000000000', '2.00000000000000000001', true],
  ['1e-1000000000', '2', false], ['0e-1000000000', '2', true],
  ['0', '1e-1000000000', false],
  // Preserve existing Number-based validation, including signed-zero underflow.
  ['-1e-1000000000', '2', true], ['-1e-1000000000', '1', false]
];
for (const [b, a, significant] of cases) test(`decimal comparison ${b} / ${a}`, () => {
  const ui = app(); ui.calculate(b, a); expectResult(ui, significant);
});
test('300 generated boundary assertions using an independent scaled-integer oracle', () => {
  const ui = app();
  const format = (coefficient, places) => {
    const digits = coefficient.toString().padStart(places + 1, '0');
    return places ? `${digits.slice(0, -places)}.${digits.slice(-places)}` : digits;
  };
  for (let i = 1; i <= 100; i++) {
    const places = i % 31;
    const coefficient = BigInt(i) * 12345678901234567890123456789n + 17n;
    const baseline = format(coefficient, places);
    const thresholdUnits = 12n * coefficient + 20n * 10n ** BigInt(places);
    for (const delta of [-1n, 0n, 1n]) {
      ui.calculate(baseline, format(thresholdUnits + delta, places + 1));
      expectResult(ui, delta >= 0n);
    }
  }
});
for (const [b, a] of [['', ''], ['', '3'], ['1', ''], [' ', '3'], ['-1', '3'], ['1', '-3'],
  ['NaN', '3'], ['1', 'NaN'], ['Infinity', '3'], ['1', 'Infinity'], ['-Infinity', '3'], ['1e309', '3'], ['1', '1e309']]) {
  test(`invalid inputs ${JSON.stringify([b, a])}`, () => {
    const ui = app(); ui.calculate(b, a);
    assert.equal(ui.status, 'invalid'); assert.ok(ui.output.includes('Please enter valid numeric values.'));
    ui.click('lang-de'); assert.equal(ui.status, 'invalid'); assert.ok(ui.output.includes('Bitte gültige Zahlenwerte eingeben.'));
    ui.click('lang-en'); assert.equal(ui.status, 'invalid'); assert.ok(ui.output.includes('Please enter valid numeric values.'));
  });
}
test('initial/default state survives both language directions', () => {
  const ui = app(); expectNeutral(ui); ui.click('lang-de'); expectNeutral(ui); ui.click('lang-en'); expectNeutral(ui);
});
test('unsubmitted nonempty inputs are not calculated by EN -> DE -> EN', () => {
  const ui = app(); ui.input('baseline', '5'); ui.input('acute', '15'); expectNeutral(ui);
  ui.click('lang-de'); expectNeutral(ui); ui.click('lang-en'); expectNeutral(ui);
});
test('submitted DE result translates to EN without recalculation', () => {
  const ui = app(); ui.click('lang-de'); ui.calculate('1.1', '3.32');
  assert.ok(ui.output.includes('Das Ergebnis ist hinweisend auf eine IHR.'));
  // Count raw input conversion independently of numeric display formatting.
  ui.numericReads.length = 0;
  ui.click('lang-en'); expectResult(ui, true); assert.ok(ui.output.includes('3.32 ng/mL'));
  assert.deepEqual(ui.numericReads, [], 'language switching must render the submitted snapshot');
});
for (const id of ['baseline', 'acute']) for (const event of ['input', 'change']) {
  test(`${id} ${event} invalidates a submitted result and remains pending across languages`, () => {
    const ui = app(); ui.calculate('5', '15'); expectResult(ui, true);
    ui.input(id, '6', event); expectNeutral(ui);
    ui.click('lang-de'); expectNeutral(ui); ui.click('lang-en'); expectNeutral(ui);
    ui.input('baseline', '5'); ui.input('acute', '6'); ui.click('calcTryptase'); expectResult(ui, false);
  });
}
test('programmatically changed input cannot make a saved result appear current on render', () => {
  const ui = app(); ui.calculate('5', '15'); ui.input('acute', '6', null); ui.click('lang-de'); expectNeutral(ui);
});
test('correcting invalid input requires an explicit calculation', () => {
  const ui = app(); ui.calculate('-1', '4'); ui.input('baseline', '1'); expectNeutral(ui);
  ui.click('lang-de'); expectNeutral(ui); ui.click('lang-en'); expectNeutral(ui);
  ui.click('calcTryptase'); expectResult(ui, true);
});
for (const start of ['result', 'invalid', 'pending']) test(`global reset clears ${start} state and inputs`, () => {
  const ui = app(); ui.calculate(start === 'invalid' ? '-1' : '5', '15');
  if (start === 'pending') ui.input('acute', '6');
  ui.click('resetBtn'); assert.equal(ui.get('baseline').value, ''); assert.equal(ui.get('acute').value, '');
  expectNeutral(ui); ui.click('lang-de'); expectNeutral(ui); ui.click('lang-en'); expectNeutral(ui);
});
test('F02/F05/F07/F11 selections and navigation do not submit pending F09 inputs', () => {
  const ui = app(); ui.input('baseline', '5'); ui.input('acute', '15');
  ui.choose('situation', 'elective'); ui.choose('reaction', 'mild');
  assert.ok(ui.get('flowOutput').innerHTML.length > 100);
  ui.choose('acuteSeverity', 'moderate'); assert.equal(ui.get('acuteOutput').innerHTML, '');
  ui.choose('acutePattern', 'moderate_urticaria'); assert.ok(ui.get('acuteOutput').innerHTML.length > 100);
  ui.choose('cmtype', 'icm'); ui.choose('icm', 'A'); assert.ok(ui.get('switchOutput').innerHTML.length > 100);
  ui.choose('nihrSeverity', 'mild'); ui.choose('nihrCmtype', 'icm'); ui.choose('nihrCulpritKnown', 'known');
  assert.ok(ui.get('nihrOutput').innerHTML.length > 100); expectNeutral(ui);
  for (const tab of ['switch', 'nihr', 'tryptase']) { ui.tab(tab); expectNeutral(ui); }
  ui.click('lang-de'); expectNeutral(ui); ui.click('lang-en'); expectNeutral(ui);
  ui.click('calcTryptase'); expectResult(ui, true);
  ui.choose('cmtype', 'gbca'); ui.choose('gbca', 'A'); expectResult(ui, true);
  ui.click('resetBtn'); expectNeutral(ui); assert.equal(ui.get('nihrOutput').innerHTML, '');
  assert.ok(ui.get('switchOutput').innerHTML.includes('Select contrast type'));
});
