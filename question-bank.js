/* Assemble one 20-question day without repeating a question ID. */
(function (root) {
  "use strict";
  function shuffled(items, random = Math.random) {
    const result = [...items];
    for (let index = result.length - 1; index > 0; index--) {
      const other = Math.floor(random() * (index + 1));
      [result[index], result[other]] = [result[other], result[index]];
    }
    return result;
  }
  function forSchedule(modules, perModule, official, placeholders, random = Math.random) {
    const used = new Set();
    const realPool = shuffled(official, random);
    const testPool = shuffled(placeholders, random);
    const result = [];
    for (const code of modules) {
      const pool = code === '1A' ? realPool : testPool;
      const available = pool.filter(question => !used.has(question.id));
      if (available.length < perModule) throw new Error(`Not enough unique questions for ${code}`);
      for (const question of available.slice(0, perModule)) {
        used.add(question.id);
        result.push(question);
      }
    }
    return result;
  }
  const api = { forSchedule };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.QuestionBank = api;
})(typeof window !== 'undefined' ? window : globalThis);
