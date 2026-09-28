const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const questionBank = require('../question-bank.js');
const wrongbook = require('../wrongbook-data.js');
const bank = require('../data/questions/all.js');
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
  const draw = questionBank.forSchedule([code, code, code, code], 5, bank, wrongbook.scheduleSubjects);
  assert.equal(draw.length, 20);
  assert.equal(new Set(draw.map(q => q.id)).size, 20);
  for (let index = 0; index < 4; index++) {
    const actual = new Set(draw.slice(index*5, index*5+5).map(q => q.subject));
    assert.deepEqual(actual, new Set(subjects), `${code} block ${index}`);
  }
}
const mixed = questionBank.forSchedule(['1A','2A','1C','2D'], 5, bank, wrongbook.scheduleSubjects);
assert.equal(new Set(mixed.map(q => q.id)).size, 20);
const first = { ...bank['糖类'][0], selected:[0], day:7 };
const again = { ...bank['糖类'][0], selected:[2], day:6 };
assert.deepEqual(wrongbook.upsert([first], again), [again]);
console.log(`PASS: ${count} real questions, 17 subjects, 18 image questions, unique 20-question draws, duplicate mistake IDs.`);
