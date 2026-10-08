/* Trial entry and settlement are independent from the page rendering. */
(function (root) {
  "use strict";
  const quiz = typeof module !== "undefined" && module.exports ? require('./quiz-engine.js') : root.QuizEngine;
  const modules = ['DNA', 'RNA', 'PRO', 'REG'];
  const api = {
    modules,
    shortfall(resources, cost) {
      return Object.fromEntries(Object.entries(cost).filter(([name, amount]) => (resources[name] || 0) < amount).map(([name, amount]) => [name, amount - (resources[name] || 0)]));
    },
    begin(state, config, questions) {
      if (state.dayRemaining !== 0 || state.level >= config.trial.max_level || (state.quiz && !state.quiz.finished)) return null;
      if (Object.keys(api.shortfall(state.resources, config.trial.cost)).length) return null;
      if (questions.length !== config.trial.questions) throw new Error('Trial question count mismatch');
      const session = quiz.create(questions, modules, modules.map(code => config.trial.module_questions[code]));
      session.mode = 'challenge';
      session.paidCost = { ...config.trial.cost };
      session.settled = false;
      session.rewards = {};
      session.day = 0;
      for (const [name, amount] of Object.entries(session.paidCost)) state.resources[name] -= amount;
      state.quiz = session;
      return session;
    },
    settle(state, config) {
      const session = state.quiz;
      if (!session || session.mode !== 'challenge' || !session.finished || session.settled) return null;
      const passed = session.correct >= config.trial.pass_correct_answers;
      const refund = {};
      const levelBefore = state.level;
      if (passed) state.level = Math.min(config.trial.max_level, state.level + config.trial.success_level_reward);
      else for (const [name, amount] of Object.entries(session.paidCost)) {
        refund[name] = Math.floor(amount * config.trial.failure_refund_percent / 100);
        state.resources[name] += refund[name];
      }
      session.settled = true;
      state.campaignComplete = state.level >= config.trial.max_level;
      state.dayRemaining = state.campaignComplete ? 0 : config.days_per_round;
      state.selected = [];
      return { passed, refund, levelGained: state.level - levelBefore, correct: session.correct, total: session.questions.length, percent: session.correct / session.questions.length * 100 };
    }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ChallengeEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
