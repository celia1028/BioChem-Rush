"use strict";

(function (root) {
  function shuffle(questions, random = Math.random) {
    const result = questions.slice();
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  function normalizeFill(value) {
    return String(value ?? "").normalize("NFKC").trim().toLocaleLowerCase().replace(/\s+/g, " ");
  }

  function grade(question, response) {
    if (question.type === "fill") {
      const values = Array.isArray(response) ? response : [];
      return values.length === question.answers.length && question.answers.every(
        (accepted, index) => accepted.some(answer => normalizeFill(answer) === normalizeFill(values[index]))
      );
    }
    const selected = Array.isArray(response) ? [...new Set(response)].sort((a, b) => a - b) : [];
    return selected.length === question.answers.length && selected.every((value, index) => value === question.answers[index]);
  }

  function answerText(question) {
    if (question.type === "fill") return question.answers.map(group => group[0]).join("；");
    return question.answers.map(index => `${String.fromCharCode(65 + index)}. ${question.options[index]}`).join("；");
  }

  const api = { shuffle, normalizeFill, grade, answerText };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.BioChemFreeEngine = api;
})(typeof window !== "undefined" ? window : globalThis);
