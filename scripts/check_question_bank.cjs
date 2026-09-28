const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const questionBank = require('../question-bank.js');
const wrongbook = require('../wrongbook-data.js');
const placeholders = require('../data/placeholder-questions.js');
const questions = require('../data/questions/糖类.json');
assert.deepEqual(require('../data/questions/糖类.js'), questions, 'Browser script must match editable JSON');
assert.equal(questions.length, 57);
assert.deepEqual(questions.map(q => q.id), Array.from({length:57}, (_,i) => `sugar-${String(i+1).padStart(3,'0')}`));
assert.equal(new Set(questions.map(q => q.id)).size, questions.length);
assert.equal(questions.filter(q => q.image).length, 3);
assert.equal(questions.filter(q => q.options.length === 5).length, 20);
for (const q of questions) {
  assert.equal(q.subject, '糖类');
  assert(['single','multiple'].includes(q.type));
  assert(q.prompt && q.explanation);
  assert(q.answers.length && new Set(q.answers).size === q.answers.length);
  assert(q.answers.every(answer => Number.isInteger(answer) && answer >= 0 && answer < q.options.length));
  assert.equal(q.type === 'single', q.answers.length === 1);
  if (q.image) assert(fs.existsSync(path.join(__dirname, '..', q.image)));
}
for (const modules of [['1A','1A','1A','1A'], ['1A','2A','1A','1B'], ['2A','1B','1C','1D']]) {
  const drawn = questionBank.forSchedule(modules, 5, questions, placeholders);
  assert.equal(drawn.length, 20);
  assert.equal(new Set(drawn.map(q => q.id)).size, 20);
  modules.forEach((module, index) => {
    assert(drawn.slice(index*5, index*5+5).every(q => module === '1A' ? q.subject === '糖类' : q.placeholder));
  });
}
const original = { ...questions[0], selected:[0], day:7 };
const again = { ...questions[0], selected:[2], day:6 };
assert.deepEqual(wrongbook.upsert([original], again), [again]);
assert.deepEqual(wrongbook.dedupe([original, again]), [again]);
console.log('PASS: 57 questions, images and five-option answers, unique daily draws, repeated-mistake deduplication.');
