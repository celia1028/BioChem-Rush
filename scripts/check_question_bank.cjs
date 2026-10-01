const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const questionBank = require('../question-bank.js');
const wrongbook = require('../wrongbook-data.js');
const bank = require('../data/questions/all.js');
const balance = require('../data/balance-v1.json');
const counts = {...Object.fromEntries(Object.entries(balance.modules).map(([code, data]) => [code, data.questions])), ...balance.trial.module_questions};
assert.deepEqual(Object.values(balance.modules).map(data => data.questions), [1,2,5,3,2,2,2,3]);
assert.equal(Object.values(balance.trial.module_questions).reduce((sum, n) => sum+n, 0), balance.trial.questions);
assert.deepEqual(Object.keys(bank), wrongbook.subjects);
const ids = new Set();
let count = 0, imageCount = 0, twoChoiceCount = 0;
for (const [subject, questions] of Object.entries(bank)) {
  assert.deepEqual(questions, require(`../data/questions/${subject}.json`));
  assert(questions.length >= 20, subject);
  for (const q of questions) {
    assert(!ids.has(q.id), q.id);
    ids.add(q.id); count++;
    assert.equal(q.subject, subject);
    assert(['single', 'multiple'].includes(q.type));
    assert(q.prompt && q.explanation);
    assert([2, 4, 5].includes(q.options.length), q.id);
    assert(q.options.every(x => typeof x === 'string' && x.trim()));
    assert(q.answers.length && new Set(q.answers).size === q.answers.length);
    assert(q.answers.every(a => Number.isInteger(a) && a >= 0 && a < q.options.length));
    assert.equal(q.type === 'single', q.answers.length === 1);
    assert(!q.placeholder && !q.id.startsWith('arithmetic-'));
    const images = q.images || (q.image ? [q.image] : []);
    if (images.length) imageCount++;
    for (const image of images) assert(fs.existsSync(path.join(__dirname, '..', image)), `${q.id}: ${image}`);
    if (q.options.length === 2) twoChoiceCount++;
    assert(!/见上一题/.test(q.explanation), q.id);
  }
}
assert.equal(count, 1276);
assert.equal(imageCount, 18);
assert.equal(twoChoiceCount, 35);
assert.deepEqual(require('../data/questions/糖类.js'), bank['糖类']);
assert.deepEqual(bank['糖类'].map(q => q.id), Array.from({length:57}, (_,i) => `sugar-${String(i+1).padStart(3,'0')}`));
for (const [code, subjects] of Object.entries(wrongbook.scheduleSubjects)) {
  const draw = questionBank.forSchedule([code, code, code, code], [counts[code],counts[code],counts[code],counts[code]], bank, wrongbook.scheduleSubjects);
  assert.equal(draw.length, counts[code]*4);
  assert.equal(new Set(draw.map(q => q.id)).size, draw.length);
  for (let index = 0; index < 4; index++) {
    const block = draw.slice(index*counts[code], (index+1)*counts[code]);
    const total = subjects.reduce((sum, subject) => sum+bank[subject].length, 0);
    for (const subject of subjects) {
      const target = counts[code]*bank[subject].length/total;
      const actualCount = block.filter(q => q.subject === subject).length;
      assert(actualCount >= Math.floor(target) && actualCount <= Math.ceil(target), `${code} ${subject}: proportional allocation`);
    }
    const actual = new Set(block.map(q => q.subject));
    assert.deepEqual(actual, new Set(subjects), `${code} block ${index}`);
  }
}
const mixed = questionBank.forSchedule(['1A','2A','1C','2D'], [1,2,5,3], bank, wrongbook.scheduleSubjects);
assert.equal(mixed.length, 11);
assert.equal(new Set(mixed.map(q => q.id)).size, 11);
const first = { ...bank['糖类'][0], selected:[0], day:7 };
const again = { ...bank['糖类'][0], selected:[2], day:6 };
assert.deepEqual(wrongbook.upsert([first], again), [again]);

for (const roll of [0, 0.999999]) {
  const batch = questionBank.forSchedule(['1C'], [5], bank, wrongbook.scheduleSubjects, () => roll);
  assert.equal(batch.filter(q => q.subject === '蛋白质').length, roll === 0 ? 4 : 3);
}

// Simulate the reference seven-day route through all 15 trials. Mark each
// question after its answer, as the page does when a player submits it.
const attempts = new Map();
let seed = 419;
const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
for (let round = 0; round < 15; round++) {
  for (const day of balance.example_schedule) {
    const quantities = day.map(code => counts[code]);
    const drawn = questionBank.forSchedule(day, quantities, bank, wrongbook.scheduleSubjects, random, attempts);
    assert.equal(drawn.length, quantities.reduce((sum, value) => sum + value, 0));
    assert.equal(new Set(drawn.map(q => q.id)).size, drawn.length, 'No duplicate within a day');
    for (const question of drawn) attempts.set(question.id, (attempts.get(question.id) || 0) + 1);
  }
  const trialCodes = ['DNA', 'RNA', 'PRO', 'REG'];
  const drawn = questionBank.forSchedule(trialCodes, trialCodes.map(code => counts[code]), bank, wrongbook.scheduleSubjects, random, attempts);
  assert.equal(new Set(drawn.map(q => q.id)).size, balance.trial.questions);
  for (const question of drawn) attempts.set(question.id, (attempts.get(question.id) || 0) + 1);
}
assert.equal(attempts.size, ids.size - 4, 'The reference campaign reaches all but four ordinary questions');
for (const [code, subjects] of Object.entries(wrongbook.scheduleSubjects)) {
  const uses = subjects.flatMap(subject => bank[subject].map(question => (attempts.get(question.id) || 0)));
  assert(Math.max(...uses) - Math.min(...uses) <= 1, `${code} spreads repeat attempts evenly`);
}
const tiny = { test: Array.from({length: 4}, (_, index) => ({id:`tiny-${index}`})) };
const tinySubjects = {T:['test']};
const tinyAttempts = new Map();
const firstPass = questionBank.forSchedule(['T'], [2], tiny, tinySubjects, random, tinyAttempts);
assert.equal(tinyAttempts.size, 0, 'Drawing does not count unanswered questions');
for (const question of firstPass) tinyAttempts.set(question.id, 1);
const secondPass = questionBank.forSchedule(['T'], [2], tiny, tinySubjects, random, tinyAttempts);
assert.equal(new Set([...firstPass, ...secondPass].map(question => question.id)).size, 4, 'Unseen questions come before repeats');
console.log(`PASS: ${count} real questions, 17 subjects, unique daily draws, near-complete 15-round reference coverage, even repeats, duplicate mistake IDs.`);
