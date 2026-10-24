"use strict";

const assert = require("node:assert/strict");
const chapters = require("../data/free-questions.js");
const engine = require("../free-engine.js");

assert.equal(chapters.length, 44);
const ids = new Set();
let total = 0;
for (const [index, chapter] of chapters.entries()) {
  assert.equal(chapter.number, index + 1);
  assert.ok(chapter.title && chapter.questions.length);
  const kinds = new Set();
  for (const question of chapter.questions) {
    assert.ok(!ids.has(question.id), `duplicate ID ${question.id}`);
    ids.add(question.id);
    kinds.add(question.type);
    assert.ok(question.explanation && ["基础", "进阶"].includes(question.difficulty));
    const right = question.type === "fill" ? question.answers.map(aliases => aliases[0]) : question.answers;
    assert.equal(engine.grade(question, right), true, question.id);
    assert.ok(engine.answerText(question));
    total++;
  }
  assert.ok(kinds.has("fill") && (kinds.has("single") || kinds.has("multiple")), chapter.title);
}
assert.equal(total, 2238);

const single = { type: "single", options: ["A", "B", "C"], answers: [1] };
const multiple = { type: "multiple", options: ["A", "B", "C"], answers: [0, 2] };
const fill = { type: "fill", answers: [["Wöhler", "维勒"], ["ATP", "三磷酸腺苷"]] };
assert.equal(engine.grade(single, [0]), false);
assert.equal(engine.grade(multiple, [0]), false);
assert.equal(engine.grade(multiple, [0, 1, 2]), false);
assert.equal(engine.grade(multiple, [2, 0]), true);
assert.equal(engine.grade(fill, [" 维勒 ", " atp "]), true);
assert.equal(engine.grade(fill, ["Wöhler", ""]), false);
assert.equal(engine.grade(fill, ["维勒"]), false);
const source = [1, 2, 3, 4];
assert.deepEqual(engine.shuffle(source, () => 0), [2, 3, 4, 1]);
assert.deepEqual(source, [1, 2, 3, 4]);

console.log(`Free mode bank and grading OK: ${chapters.length} chapters, ${total} questions.`);
