/* Draw questions with the fewest prior attempts; keep a day free of duplicates. */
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
  function subjectCounts(sizes, count, random) {
    const total = sizes.reduce((sum, size) => sum + size, 0);
    const quotas = sizes.map(size => count * size / total);
    const counts = quotas.map(Math.floor);
    let remaining = count - counts.reduce((sum, value) => sum + value, 0);
    const active = sizes.filter(size => size > 0).length;
    if (count >= active) {
      // Small module blocks still represent each subject at least once.
      sizes.forEach((size, index) => {
        if (size > 0 && counts[index] === 0) { counts[index] = 1; remaining--; }
      });
      while (remaining < 0) {
        const donor = counts.findIndex(value => value > 1);
        counts[donor]--;
        remaining++;
      }
    }
    const fractions = quotas.map((quota, index) => Math.max(0, quota - counts[index]));
    while (remaining-- > 0) {
      let ticket = random() * fractions.reduce((sum, value) => sum + value, 0);
      const index = fractions.findIndex(value => (ticket -= value) < 0);
      const chosen = index >= 0 ? index : fractions.findLastIndex(value => value > 0);
      counts[chosen]++;
      fractions[chosen] = 0;
    }
    return counts;
  }
  function forSchedule(modules, quantities, banks, scheduleSubjects, random = Math.random, timesAnswered = new Map()) {
    const counts = Array.isArray(quantities) ? quantities : modules.map(() => quantities);
    if (counts.length !== modules.length) throw new Error('Question counts do not match modules');
    const used = new Set();
    const result = [];
    modules.forEach((code, moduleIndex) => {
      const subjects = scheduleSubjects[code];
      const count = counts[moduleIndex];
      if (!subjects?.length || !Number.isInteger(count) || count < subjects.length) {
        throw new Error(`Invalid question schedule for ${code}`);
      }
      const available = subjects.map(subject => {
        if (!banks[subject]?.length) throw new Error(`Missing question bank for ${code} / ${subject}`);
        return banks[subject].filter(question => !used.has(question.id));
      });
      if (available.reduce((sum, pool) => sum + pool.length, 0) < count) {
        throw new Error(`Not enough unique questions for ${code}`);
      }
      const levels = [...new Set(available.flat().map(question => timesAnswered.get(question.id) || 0))].sort((a, b) => a - b);
      const block = [];
      for (const level of levels) {
        if (block.length === count) break;
        const pools = available.map(pool => pool.filter(question => (timesAnswered.get(question.id) || 0) === level));
        const sizes = pools.map(pool => pool.length);
        const take = Math.min(count - block.length, sizes.reduce((sum, size) => sum + size, 0));
        const allocated = subjectCounts(sizes, take, random);
        pools.forEach((pool, index) => {
          for (const question of shuffled(pool, random).slice(0, allocated[index])) {
            used.add(question.id);
            block.push(question);
          }
        });
      }
      result.push(...shuffled(block, random));
    });
    return result;
  }
  const api = { forSchedule };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.QuestionBank = api;
})(typeof window !== 'undefined' ? window : globalThis);
