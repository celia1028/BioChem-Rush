const assert = require('node:assert/strict');
const engine = require('../quiz-engine.js');
const draw = require('../question-bank.js');
const bank = require('../data/questions/all.js');
const mapping = require('../wrongbook-data.js').scheduleSubjects;
const balance = require('../data/balance-v1.json');
const modules = ['2B', '1B', '1C', '1D'];
const questions = draw.forSchedule(modules, 5, bank, mapping);
const s = engine.create(questions, modules);
function wrongAnswers(q) {
  const extra = q.options.findIndex((_, index) => !q.answers.includes(index));
  return extra >= 0 ? [extra] : q.answers.slice(0, -1);
}
assert.equal(engine.next(s), false);
assert.equal(engine.submit(s), null);
let rewardCount = 0;
const stock = { ...balance.initial_resources };
for (const code of modules) for (const [name, cost] of Object.entries(balance.modules[code].cost)) stock[name] -= cost;
assert(Object.values(stock).every(value => value >= 0));
for (let i = 0; i < 20; i++) {
  const q = questions[i];
  const choices = i === 1 ? wrongAnswers(q) : q.answers;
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
const multi = bank['糖类'].find(q => q.type === 'multiple' && q.answers.length < q.options.length);
for (const chosen of [multi.answers, multi.answers.slice(0, -1), [...multi.answers, multi.options.findIndex((_, i) => !multi.answers.includes(i))]]) {
  const t = engine.create([multi], ['1A'], 1);
  chosen.forEach(index => engine.choose(t, index));
  assert.equal(engine.submit(t).correct, chosen.length === multi.answers.length && chosen.every(index => multi.answers.includes(index)));
}
const t = engine.create([multi], ['1A'], 1);
engine.choose(t, 0); engine.choose(t, 0, false);
assert.deepEqual(t.selected, []);
assert.equal(engine.submit(t), null);
console.log('PASS: real 20-question schedule, exact single/multiple grading, locks, 4 module boundaries, single settlement and inventory totals.');
