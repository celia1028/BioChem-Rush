const assert = require('node:assert/strict');
const engine = require('../quiz-engine.js');
const questions = require('../data/placeholder-questions.js');
const balance = require('../data/balance-v1.json');
const evaluateArithmetic = text => {
  const expression = text.replaceAll('×', '*').replaceAll('÷', '/').replaceAll('−', '-');
  assert.match(expression, /^[\d\s+*/()-]+$/);
  return Function(`return (${expression})`)();
};
assert.equal(questions.length, 20);
for (const q of questions) {
  assert.equal(q.options.length, 4);
  const expected = q.type === 'single'
    ? q.options.map(Number).map((value, index) => value === evaluateArithmetic(q.prompt.split('=')[0]) ? index : -1).filter(index => index >= 0)
    : q.options.map((text, index) => evaluateArithmetic(text) === Number(q.prompt.match(/\d+/)[0]) ? index : -1).filter(index => index >= 0);
  assert.deepEqual(q.answers, expected, q.id);
}
const modules = ['2B', '1B', '1C', '1D'];
const s = engine.create(questions, modules);
assert.equal(engine.next(s), false);
assert.equal(engine.submit(s), null);
let rewardCount = 0;
const stock = { ...balance.initial_resources };
for (const code of modules) for (const [name, cost] of Object.entries(balance.modules[code].cost)) stock[name] -= cost;
assert(Object.values(stock).every(value => value >= 0));
for (let i = 0; i < 20; i++) {
  const q = questions[i];
  const choices = i === 1 ? [0] : q.answers;
  for (const index of choices) engine.choose(s, index);
  assert.equal(Math.floor(s.index / 5), Math.floor(i / 5));
  const result = engine.submit(s);
  assert.equal(result.correct, i !== 1);
  assert.equal(engine.submit(s), null, 'No double scoring or double reward');
  engine.choose(s, 3);
  assert.deepEqual(s.selected, choices, 'Cannot edit after submission');
  if (result.moduleCompleted) {
    rewardCount++;
    for (const [name, amount] of Object.entries(balance.modules[result.module].reward)) stock[name] += amount;
  }
  assert(engine.next(s));
}
assert.equal(s.correct, 19);
assert.equal(s.incorrect, 1);
assert.equal(s.results.length, 20);
assert.equal(rewardCount, 4);
assert.equal(stock.ATP, 112);
assert.equal(stock.脂肪酸, 2);
assert.equal(stock.氨基酸, 1);
assert.equal(stock.核苷酸, 2);
assert.equal(s.finished, true);
assert.equal(engine.next(s), false);
assert.equal(engine.submit(s), null);
const multi = questions[2];
for (const [chosen, expected] of [[[0], false], [[0,1,2,3], false], [[0,1,3], true], [[0,2], false]]) {
  const t = engine.create([multi], ['1A'], 1);
  chosen.forEach(index => engine.choose(t, index));
  assert.equal(engine.submit(t).correct, expected);
}
const t = engine.create([multi], ['1A'], 1);
engine.choose(t, 0); engine.choose(t, 0, false);
assert.deepEqual(t.selected, []);
assert.equal(engine.submit(t), null);
console.log('PASS: 20 arithmetic answers, single/multiple exact-match grading, missing/extra answers, locks, 4 module boundaries, single settlement and inventory totals.');
