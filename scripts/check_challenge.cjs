const assert = require('node:assert/strict');
const quiz = require('../quiz-engine.js');
const trial = require('../challenge-engine.js');
const config = require('../data/balance-v1.json');
const bank = require('../data/questions/all.js');
const draw = require('../question-bank.js');
const mapping = require('../wrongbook-data.js').scheduleSubjects;
const counts = trial.modules.map(code => config.trial.module_questions[code]);
const questions = draw.forSchedule(trial.modules, counts, bank, mapping);
assert.equal(questions.length, config.trial.questions);
assert.equal(config.trial.pass_correct_answers, Math.ceil(config.trial.questions * config.trial.pass_percent / 100));
function wrongAnswers(q) {
  const extra = q.options.findIndex((_, i) => !q.answers.includes(i));
  return extra >= 0 ? [extra] : q.answers.slice(0, -1);
}
function readyState(level = 1) {
  return { resources: Object.fromEntries(Object.entries(config.initial_resources).map(([name, amount]) => [name, amount + (config.trial.cost[name] || 0)])), dayRemaining: 0, level, selected: [], quiz: null };
}
for (const correctCount of [0, config.trial.pass_correct_answers - 1, config.trial.pass_correct_answers, config.trial.questions]) {
  const state = readyState();
  const before = { ...state.resources };
  const session = trial.begin(state, config, questions);
  assert(session);
  assert.deepEqual(session.moduleEnds, [5,10,16,26]);
  const afterPayment = { ...state.resources };
  assert.equal(trial.begin(state, config, questions), null);
  assert.deepEqual(state.resources, afterPayment, 'No double entry cost');
  assert.equal(trial.settle(state, config), null, 'No early settlement');
  for (let index = 0; index < questions.length; index++) {
    const q = questions[index];
    const answers = index < correctCount ? q.answers : wrongAnswers(q);
    answers.forEach(answer => quiz.choose(session, answer));
    quiz.submit(session);
    quiz.next(session);
  }
  const result = trial.settle(state, config);
  assert.equal(result.passed, correctCount >= config.trial.pass_correct_answers);
  assert.equal(result.percent, correctCount / config.trial.questions * 100);
  assert.equal(state.level, correctCount >= config.trial.pass_correct_answers ? 2 : 1);
  assert.equal(result.levelGained, correctCount >= config.trial.pass_correct_answers ? 1 : 0);
  if (correctCount < config.trial.pass_correct_answers) assert.equal(result.refund.维生素, 2);
  assert.equal(state.dayRemaining, 7);
  assert.equal(state.campaignComplete, false);
  for (const [name, initial] of Object.entries(before)) {
    const cost = config.trial.cost[name] || 0;
    assert.equal(state.resources[name], initial - cost + (correctCount < config.trial.pass_correct_answers ? Math.floor(cost * config.trial.failure_refund_percent / 100) : 0), name);
  }
  const once = JSON.stringify(state);
  assert.equal(trial.settle(state, config), null);
  assert.equal(JSON.stringify(state), once, 'No double refund or duplicate level gain');
}
const capped = readyState(config.trial.max_level);
const cappedBefore = JSON.stringify(capped);
assert.equal(trial.begin(capped, config, questions), null, 'No fifteenth trial after reaching Lv.15');
assert.equal(JSON.stringify(capped), cappedBefore);
const finalTrial = readyState(config.trial.max_level - 1);
const finalSession = trial.begin(finalTrial, config, questions);
for (const q of questions) {
  q.answers.forEach(answer => quiz.choose(finalSession, answer));
  quiz.submit(finalSession);
  quiz.next(finalSession);
}
const finalResult = trial.settle(finalTrial, config);
assert.equal(finalResult.passed, true);
assert.equal(finalResult.levelGained, 1);
assert.equal(finalTrial.level, config.trial.max_level);
assert.equal(finalTrial.campaignComplete, true);
assert.equal(finalTrial.dayRemaining, 0);
const poor = readyState();
poor.resources.维生素 = 0;
const poorBefore = JSON.stringify(poor);
assert.deepEqual(trial.shortfall(poor.resources, config.trial.cost), {维生素:config.trial.cost.维生素});
assert.equal(trial.begin(poor, config, questions), null);
assert.equal(JSON.stringify(poor), poorBefore, 'Insufficient funds do not mutate state');
const early = readyState(); early.dayRemaining = 1;
assert.equal(trial.begin(early, config, questions), null);
console.log(`PASS: 0/${config.trial.pass_correct_answers - 1}/${config.trial.pass_correct_answers}/${config.trial.questions} correct boundaries, entry cost, 50% refund, Lv.15 campaign end, insufficient funds and duplicate settlement guards.`);
