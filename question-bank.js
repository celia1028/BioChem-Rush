/* Assemble a schedule from its subject banks without repeating a question ID. */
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
  function forSchedule(modules, perModule, banks, scheduleSubjects, random = Math.random) {
    const used = new Set();
    const result = [];
    for (const code of modules) {
      const subjects = scheduleSubjects[code];
      if (!subjects?.length || !Number.isInteger(perModule) || perModule < subjects.length) {
        throw new Error(`Invalid question schedule for ${code}`);
      }
      // Combined modules always include both subjects; shuffle which gets the extra question.
      const priority = shuffled(subjects, random);
      const block = [];
      for (let index = 0; index < priority.length; index++) {
        const subject = priority[index];
        const count = Math.floor(perModule / subjects.length) + (index < perModule % subjects.length ? 1 : 0);
        const available = shuffled(banks[subject] || [], random).filter(question => !used.has(question.id));
        if (available.length < count) throw new Error(`Not enough unique questions for ${code} / ${subject}`);
        for (const question of available.slice(0, count)) {
          used.add(question.id);
          block.push(question);
        }
      }
      result.push(...shuffled(block, random));
    }
    return result;
  }
  const api = { forSchedule };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.QuestionBank = api;
})(typeof window !== 'undefined' ? window : globalThis);
