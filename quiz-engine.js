/* DOM-independent answer state, shared by the page and regression checks. */
(function (root) {
  "use strict";
  const api = {
    create(questions, modules, perModule = 5) {
      if (questions.length !== modules.length * perModule) throw new Error("Question count does not match schedule");
      return { questions, modules: [...modules], perModule, index: 0, selected: [], submitted: false, finished: false, correct: 0, incorrect: 0, results: [] };
    },
    choose(session, index, checked = true) {
      if (session.submitted || session.finished) return;
      const question = session.questions[session.index];
      if (!Number.isInteger(index) || index < 0 || index >= question.options.length) return;
      if (question.type === "single") session.selected = [index];
      else session.selected = checked ? [...new Set([...session.selected, index])] : session.selected.filter(value => value !== index);
    },
    submit(session) {
      if (session.finished || session.submitted || !session.selected.length) return null;
      const question = session.questions[session.index];
      const correct = session.selected.length === question.answers.length && question.answers.every(index => session.selected.includes(index));
      const result = { questionId: question.id, selected: [...session.selected], correct, module: session.modules[Math.floor(session.index / session.perModule)] };
      session.results.push(result);
      session[correct ? "correct" : "incorrect"] += 1;
      session.submitted = true;
      return { ...result, moduleCompleted: (session.index + 1) % session.perModule === 0 };
    },
    next(session) {
      if (!session.submitted || session.finished) return false;
      if (session.index === session.questions.length - 1) {
        session.finished = true;
      } else {
        session.index += 1;
        session.selected = [];
        session.submitted = false;
      }
      return true;
    }
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.QuizEngine = api;
})(typeof window !== "undefined" ? window : globalThis);
