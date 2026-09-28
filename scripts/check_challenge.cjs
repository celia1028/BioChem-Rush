const assert = require('node:assert/strict');
const quiz = require('../quiz-engine.js');
const trial = require('../challenge-engine.js');
const config = require('../data/balance-v1.json');
const bank = require('../data/questions/all.js');
const draw = require('../question-bank.js');
const mapping = require('../wrongbook-data.js').scheduleSubjects;
const questions = draw.forSchedule(['DNA', 'RNA', 'PRO', 'REG'], 5, bank, mapping);
function wrongAnswers(q) {
  const extra = q.options.findIndex((_, i) => !q.answers.includes(i));
  return extra >= 0 ? [extra] : q.answers.slice(0, -1);
}
function readyState() {
  return { resources: Object.fromEntries(Object.entries(config.initial_resources).map(([name, amount]) => [name, amount + (config.trial.cost[name] || 0)])), dayRemaining: 0, yeastCount: 1, selected: [], quiz: null };
}
for (const correctCount of [0, 14, 15, 20]) {
  const state = readyState();
  const before = { ...state.resources };
  const session = trial.begin(state, config, questions);
  assert(session);
  const afterPayment = { ...state.resources };
  assert.equal(trial.begin(state, config, questions), null);
  assert.deepEqual(state.resources, afterPayment, 'No double entry cost');
  assert.equal(trial.settle(state, config), null, 'No early settlement');
  for (let index = 0; index < 20; index++) {
    const q = questions[index];
    const answers = index < correctCount ? q.answers : wrongAnswers(q);
    answers.forEach(answer => quiz.choose(session, answer));
    quiz.submit(session);
    quiz.next(session);
  }
  const result = trial.settle(state, config);
  assert.equal(result.passed, correctCount >= 15);
  assert.equal(result.percent, correctCount * 5);
  assert.equal(state.yeastCount, correctCount >= 15 ? 2 : 1);
  assert.equal(state.dayRemaining, 7);
  for (const [name, initial] of Object.entries(before)) {
    const cost = config.trial.cost[name] || 0;
    assert.equal(state.resources[name], initial - cost + (correctCount < 15 ? cost / 2 : 0), name);
  }
  const once = JSON.stringify(state);
  assert.equal(trial.settle(state, config), null);
  assert.equal(JSON.stringify(state), once, 'No double refund or duplicate yeast');
}
const poor = readyState();
poor.resources.维生素 = 0;
const poorBefore = JSON.stringify(poor);
assert.deepEqual(trial.shortfall(poor.resources, config.trial.cost), {维生素:4});
assert.equal(trial.begin(poor, config, questions), null);
assert.equal(JSON.stringify(poor), poorBefore, 'Insufficient funds do not mutate state');
const early = readyState(); early.dayRemaining = 1;
assert.equal(trial.begin(early, config, questions), null);
console.log('PASS: 0/14/15/20 correct boundaries, entry cost, 50% refund, yeast upgrade, next round, insufficient funds and duplicate settlement guards.');
