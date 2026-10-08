/* Resource-flow lower bounds for a 14-trial, 392-selection successful run. */
const assert = require('node:assert/strict');
const balance = require('../data/balance-v1.json');
const campaign = require('../data/reference-campaign.json');
const banks = require('../data/questions/all.js');
const subjects = require('../wrongbook-data.js').scheduleSubjects;

const trials = balance.trial.max_level - 1;
const choices = trials * balance.days_per_round * balance.modules_per_day;
const codes = Object.keys(balance.modules);
const mappedSubjects = Object.values(subjects).flat();
assert.equal(new Set(mappedSubjects).size, mappedSubjects.length, 'Module subject banks must be disjoint');
assert.deepEqual([...new Set(mappedSubjects)].sort(), Object.keys(banks).sort());
const net = (code, resource) => (balance.modules[code].reward[resource] || 0) - (balance.modules[code].cost[resource] || 0);
const trialCost = resource => trials * (balance.trial.cost[resource] || 0);
const initial = resource => balance.initial_resources[resource] || 0;
const ceilNeeded = (amount, yieldPerChoice) => {
  assert(yieldPerChoice > 0);
  return Math.max(0, Math.ceil(amount / yieldPerChoice));
};

// These are the production links used in the proof. Stop if a future balance
// change adds another source or sink; then the bounds need a new derivation.
const flows = {
  '葡萄糖': {'1A': 1, '2A': -1},
  '脂肪酸': {'1A': 1, '2B': -1},
  '氨基酸': {'1C': 1},
  '核苷酸': {'1D': 1},
  '维生素': {'2C': 1},
  '糖代谢酶系': {'2A': -1, '2D': 1},
  '脂代谢酶系': {'2B': -1, '2D': 1},
};
assert.deepEqual(Object.keys(balance.initial_resources).filter(name => name !== 'ATP').sort(), Object.keys(flows).sort());
for (const [resource, signs] of Object.entries(flows)) {
  const actual = Object.fromEntries(codes.filter(code => net(code, resource)).map(code => [code, Math.sign(net(code, resource))]));
  assert.deepEqual(actual, signs, `${resource}: update the resource-flow proof`);
}

const fixed = {
  '1C': ceilNeeded(trialCost('氨基酸') - initial('氨基酸'), net('1C', '氨基酸')),
  '1D': ceilNeeded(trialCost('核苷酸') - initial('核苷酸'), net('1D', '核苷酸')),
  '2C': ceilNeeded(trialCost('维生素') - initial('维生素'), net('2C', '维生素')),
};
const otherAtp = Math.max(...codes.filter(code => code !== '2A' && code !== '2B').map(code => net(code, 'ATP')));
const lower = Object.fromEntries(codes.map(code => [code, Infinity]));
let relaxedPairs = 0;
for (let sugarRuns = 0; sugarRuns <= choices; sugarRuns++) {
  for (let fatRuns = 0; fatRuns <= choices - sugarRuns; fatRuns++) {
    const required = {
      ...fixed,
      '1A': Math.max(
        ceilNeeded(trialCost('葡萄糖') - initial('葡萄糖') - net('2A', '葡萄糖') * sugarRuns, net('1A', '葡萄糖')),
        ceilNeeded(trialCost('脂肪酸') - initial('脂肪酸') - net('2B', '脂肪酸') * fatRuns, net('1A', '脂肪酸')),
      ),
      '2A': sugarRuns,
      '2B': fatRuns,
      '2D': Math.max(
        ceilNeeded(trialCost('糖代谢酶系') - initial('糖代谢酶系') - net('2A', '糖代谢酶系') * sugarRuns, net('2D', '糖代谢酶系')),
        ceilNeeded(trialCost('脂代谢酶系') - initial('脂代谢酶系') - net('2B', '脂代谢酶系') * fatRuns, net('2D', '脂代谢酶系')),
      ),
    };
    const minimumChoices = Object.values(required).reduce((sum, count) => sum + count, 0);
    if (minimumChoices > choices) continue;
    const baseAtp = codes.reduce((sum, code) => sum + required[code] * net(code, 'ATP'), 0);
    // Give every remaining choice the best possible ATP result. This is an
    // optimistic upper bound, so excluded pairs cannot pay for all trials.
    const mostPossibleAtp = initial('ATP') + baseAtp + (choices - minimumChoices) * otherAtp - trialCost('ATP');
    if (mostPossibleAtp < 0) continue;
    relaxedPairs++;
    for (const code of codes) lower[code] = Math.min(lower[code], required[code]);
  }
}
assert(relaxedPairs > 0, 'No aggregate 14-trial route exists');
const report = {};
let guaranteedDistinct = 0;
let referenceDistinct = 0;
let totalBank = 0;
for (const code of codes) {
  const bankSize = subjects[code].reduce((sum, name) => sum + banks[name].length, 0);
  const questionsPerChoice = balance.modules[code].questions;
  const selectionsToCover = Math.ceil(bankSize / questionsPerChoice);
  const guaranteed = Math.min(bankSize, lower[code] * questionsPerChoice);
  const referenceRuns = campaign.flat(2).filter(entry => entry === code).length;
  const reference = Math.min(bankSize, referenceRuns * questionsPerChoice);
  guaranteedDistinct += guaranteed;
  referenceDistinct += reference;
  totalBank += bankSize;
  report[code] = {minimumSelections: lower[code], selectionsToCover, bankSize, questionsPerChoice, guaranteedDistinct: guaranteed, referenceDistinct: reference, forcedRepeatPresentations: Math.max(0, lower[code] * questionsPerChoice - bankSize)};
}
for (const [code, questionCount] of Object.entries(balance.trial.module_questions)) {
  const bankSize = subjects[code].reduce((sum, name) => sum + banks[name].length, 0);
  const covered = Math.min(bankSize, trials * questionCount);
  guaranteedDistinct += covered;
  referenceDistinct += covered;
  totalBank += bankSize;
  report[code] = {appearances: trials, bankSize, questionsPerTrial: questionCount, distinct: covered};
}
assert.equal(trials, 14);
assert.equal(choices, 392);
assert.equal(campaign.length, trials);
assert.equal(campaign.flat(2).length, choices);
assert(report['2B'].minimumSelections > 0, 'Successful campaigns should still need 2B');
assert.equal(referenceDistinct, totalBank, 'Reference campaign should cover every subject bank');
assert.equal(guaranteedDistinct, 1233, 'Update the coverage baseline when the economy changes');
console.log(JSON.stringify({trials, choices, relaxedPairs, guaranteedDistinct, referenceDistinct, totalBank, coverageTargetMet: guaranteedDistinct / totalBank >= 0.995, modules: report}, null, 2));
