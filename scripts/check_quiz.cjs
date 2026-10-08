const assert = require('node:assert/strict');
const engine = require('../quiz-engine.js');
const draw = require('../question-bank.js');
const bank = require('../data/questions/all.js');
const mapping = require('../wrongbook-data.js').scheduleSubjects;
const balance = require('../data/balance-v1.json');
const modules = ['2B', '1A', '1C', '1D'];
const counts = modules.map(code => balance.modules[code].questions);
const questions = draw.forSchedule(modules, counts, bank, mapping);
const s = engine.create(questions, modules, counts);
const ends = counts.map((_, index) => counts.slice(0, index + 1).reduce((sum, n) => sum + n, 0));
assert.throws(() => engine.create(questions, modules, [1, 2]));
assert.throws(() => engine.create(questions, modules, [4, 4, 0, 6]));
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
for (let i = 0; i < questions.length; i++) {
  const q = questions[i];
  const choices = i === 1 ? wrongAnswers(q) : q.answers;
  for (const index of choices) engine.choose(s, index);
  assert.equal(engine.moduleIndex(s), ends.findIndex(end => i < end));
  const start = engine.moduleIndex(s) > 0 ? ends[engine.moduleIndex(s) - 1] : 0;
  assert.equal(engine.moduleQuestionIndex(s), i - start);
  const result = engine.submit(s);
  assert.equal(result.correct, i !== 1);
  assert.equal(result.moduleCompleted, ends.includes(i + 1));
  assert.equal(result.module, modules[ends.findIndex(end => i < end)]);
  assert.equal(engine.submit(s), null, 'No double scoring or double reward');
  engine.choose(s, 3);
  assert.deepEqual(s.selected, choices, 'Cannot edit after submission');
  if (result.moduleCompleted) {
    rewardCount++;
    for (const [name, amount] of Object.entries(balance.modules[result.module].reward)) stock[name] += amount;
  }
  assert(engine.next(s));
}
assert.equal(s.correct, questions.length - 1);
assert.equal(s.incorrect, 1);
assert.equal(s.results.length, questions.length);
assert.equal(rewardCount, 4);
assert.equal(stock.ATP, 85);
assert.equal(stock.葡萄糖, 20);
assert.equal(stock.脂肪酸, 10);
assert.equal(stock.氨基酸, 10);
assert.equal(stock.核苷酸, 5);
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
console.log('PASS: variable-length real schedule, exact single/multiple grading, locks, 4 module boundaries, single settlement and inventory totals.');

const repeated = engine.create(bank['糖类'].slice(0,8), ['1A','1A','1A','1A'], [2,2,2,2]);
const boundaries = [];
for (let index=0; index<8; index++) {
  repeated.questions[index].answers.forEach(answer => engine.choose(repeated, answer));
  if (engine.submit(repeated).moduleCompleted) boundaries.push(index+1);
  engine.next(repeated);
}
assert.deepEqual(boundaries, [2,4,6,8]);
