const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const questionBank = require('../question-bank.js');
const wrongbook = require('../wrongbook-data.js');
const bank = require('../data/questions/all.js');
const balance = require('../data/balance-v1.json');
const campaign = require('../data/reference-campaign.json');
const counts = {...Object.fromEntries(Object.entries(balance.modules).map(([code, data]) => [code, data.questions])), ...balance.trial.module_questions};
assert.deepEqual(Object.values(balance.modules).map(data => data.questions), [3,4,3,3,2,4,3]);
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
const mixed = questionBank.forSchedule(['1A','2A','1C','2D'], [3,2,4,3], bank, wrongbook.scheduleSubjects);
assert.equal(mixed.length, 12);
assert.equal(new Set(mixed.map(q => q.id)).size, 12);
const first = { ...bank['糖类'][0], selected:[0], day:7 };
const again = { ...bank['糖类'][0], selected:[2], day:6 };
assert.deepEqual(wrongbook.upsert([first], again), [again]);

for (const roll of [0, 0.999999]) {
  const batch = questionBank.forSchedule(['1C'], [5], bank, wrongbook.scheduleSubjects, () => roll);
  assert.equal(batch.filter(q => q.subject === '蛋白质').length, roll === 0 ? 4 : 3);
}

// Simulate the reference seven-day routes through all 14 trials. Mark each
// question after its answer, as the page does when a player submits it.
const attempts = new Map();
let presentations = 0;
let seed = 419;
const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
assert.equal(campaign.length, balance.trial.max_level - 1);
for (const week of campaign) {
  for (const day of week) {
    const quantities = day.map(code => counts[code]);
    const drawn = questionBank.forSchedule(day, quantities, bank, wrongbook.scheduleSubjects, random, attempts);
    assert.equal(drawn.length, quantities.reduce((sum, value) => sum + value, 0));
    assert.equal(new Set(drawn.map(q => q.id)).size, drawn.length, 'No duplicate within a day');
    presentations += drawn.length;
    for (const question of drawn) attempts.set(question.id, (attempts.get(question.id) || 0) + 1);
  }
  const trialCodes = ['DNA', 'RNA', 'PRO', 'REG'];
  const drawn = questionBank.forSchedule(trialCodes, trialCodes.map(code => counts[code]), bank, wrongbook.scheduleSubjects, random, attempts);
  assert.equal(new Set(drawn.map(q => q.id)).size, balance.trial.questions);
  presentations += drawn.length;
  for (const question of drawn) attempts.set(question.id, (attempts.get(question.id) || 0) + 1);
}
assert.equal(attempts.size, ids.size, 'The playable reference campaign reaches every question');
assert.equal(campaign.flat(2).filter(code => code === '2C').length, 18);
assert.equal(18 * balance.modules['2C'].questions - bank['维生素'].length, 8);
assert.equal(presentations, 1541);
assert.equal(presentations - attempts.size, 265);
const repeatsByModule = {};
for (const [code, subjects] of Object.entries(wrongbook.scheduleSubjects)) {
  const uses = subjects.flatMap(subject => bank[subject].map(question => (attempts.get(question.id) || 0)));
  assert(Math.max(...uses) - Math.min(...uses) <= 1, `${code} spreads repeat attempts evenly`);
  const selections = code in balance.modules
    ? campaign.flat(2).filter(entry => entry === code).length
    : balance.trial.max_level - 1;
  const bankSize = subjects.reduce((sum, subject) => sum + bank[subject].length, 0);
  const repeats = selections * counts[code] - bankSize;
  assert(repeats >= 0, `${code}: ${repeats} repeats`);
  repeatsByModule[code] = repeats;
}
assert.deepEqual(repeatsByModule, {
  '1A': 38, '1C': 3, '1D': 37, '2A': 66,
  '2B': 67, '2C': 8, '2D': 34,
  DNA: 2, RNA: 1, PRO: 0, REG: 9,
});
const tiny = { test: Array.from({length: 4}, (_, index) => ({id:`tiny-${index}`})) };
const tinySubjects = {T:['test']};
const tinyAttempts = new Map();
const firstPass = questionBank.forSchedule(['T'], [2], tiny, tinySubjects, random, tinyAttempts);
assert.equal(tinyAttempts.size, 0, 'Drawing does not count unanswered questions');
for (const question of firstPass) tinyAttempts.set(question.id, 1);
const secondPass = questionBank.forSchedule(['T'], [2], tiny, tinySubjects, random, tinyAttempts);
assert.equal(new Set([...firstPass, ...secondPass].map(question => question.id)).size, 4, 'Unseen questions come before repeats');
console.log(`PASS: ${count} real questions, 17 subjects, 14-round reference coverage ${attempts.size}/${ids.size}, ${presentations - attempts.size} repeats, unique daily draws and duplicate mistake IDs.`);
