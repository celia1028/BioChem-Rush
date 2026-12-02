"use strict";

(function () {
  const chapters = window.BIOCHEM_FREE_QUESTIONS || [];
  const engine = window.BioChemFreeEngine;
  const pages = ["free-select-page", "free-library-page", "free-quiz-page"].map(id => document.getElementById(id));
  const questionById = new Map();
  const chapterById = new Map();
  chapters.forEach(chapter => chapter.questions.forEach(question => {
    questionById.set(question.id, question);
    chapterById.set(question.id, chapter);
  }));

  const favoriteKey = "biochem-rush.free-favorites.v1";
  const wrongKey = "biochem-rush.free-wrongbook.v1";
  let storageAvailable = true;
  function readSaved(key) {
    try {
      const value = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(value) ? value : [];
    } catch (_) {
      storageAvailable = false;
      return [];
    }
  }
  const favorites = new Set(readSaved(favoriteKey).filter(id => questionById.has(id)));
  const wrongbook = new Map(readSaved(wrongKey)
    .filter(entry => entry && questionById.has(entry.id))
    .map(entry => [entry.id, entry]));
  let deck = null;
  let position = 0;
  let correct = 0;
  let incorrect = 0;
  let submitted = false;
  let pendingResponse = null;
  let libraryKind = "favorites";

  const byId = id => document.getElementById(id);
  function el(tag, className, textValue) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (textValue !== undefined) node.textContent = textValue;
    return node;
  }
  function save(key, value) {
    if (window.BioChemSave) { window.BioChemSave.changed(); return; }
    try { localStorage.setItem(key, JSON.stringify(value)); }
    catch (_) { storageAvailable = false; }
    byId("free-storage-note").hidden = storageAvailable;
  }
  function showPage(page) {
    renderLevelCharacters();
    byId("start-page").hidden = true;
    pages.forEach(item => { item.hidden = item !== page; });
    window.scrollTo({ top: 0 });
  }
  function countText(count) { return `${count} 题`; }
  function updateCounts() {
    byId("free-favorite-count").textContent = countText(favorites.size);
    byId("free-wrong-count").textContent = countText(wrongbook.size);
  }
  function showSelect() {
    deck = null;
    pendingResponse = null;
    updateCounts();
    byId("free-storage-note").hidden = storageAvailable;
    showPage(byId("free-select-page"));
    byId("free-select-title").focus({ preventScroll: true });
  }
  function showHome() {
    pages.forEach(page => { page.hidden = true; });
    byId("start-page").hidden = false;
    window.scrollTo({ top: 0 });
    byId("free-mode").focus({ preventScroll: true });
  }

  function renderChapters() {
    const grid = byId("free-chapter-grid");
    grid.replaceChildren();
    chapters.forEach(chapter => {
      const button = el("button", "free-module");
      button.type = "button";
      button.setAttribute("aria-label", chapter.title);
      button.append(el("small", "free-chapter-number", `第 ${String(chapter.number).padStart(2, "0")} 章`));
      button.append(el("span", "free-chapter-title", chapter.title));
      button.append(el("small", "free-chapter-count", countText(chapter.questions.length)));
      button.addEventListener("click", () => startDeck({ kind: "chapter", number: chapter.number, title: chapter.title }));
      grid.append(button);
    });
  }

  function questionsFor(source) {
    if (source.kind === "chapter") return chapters[source.number - 1].questions;
    if (source.kind === "single") return [questionById.get(source.id)].filter(Boolean);
    const ids = source.kind === "favorites" ? [...favorites] : [...wrongbook.keys()];
    return ids.map(id => questionById.get(id)).filter(Boolean);
  }
  function startDeck(source) {
    pendingResponse = null;
    const questions = questionsFor(source);
    if (!questions.length) return;
    deck = { source, questions: engine.shuffle(questions) };
    position = 0;
    correct = 0;
    incorrect = 0;
    submitted = false;
    byId("free-quiz-title").textContent = source.title;
    byId("free-question-card").hidden = false;
    byId("free-finish-card").hidden = true;
    showPage(byId("free-quiz-page"));
    renderQuestion();
    byId("free-quiz-title").focus({ preventScroll: true });
  }
  function currentQuestion() { return deck.questions[position]; }

  function typeLabel(question) {
    return { single: "单选题", multiple: "多选题", fill: "填空题" }[question.type];
  }
  function renderChoice(question, area) {
    const fieldset = el("fieldset", "free-choices");
    fieldset.append(el("legend", "sr-only", "选择答案"));
    question.options.forEach((option, index) => {
      const label = el("label", "free-choice");
      const input = el("input");
      input.type = question.type === "single" ? "radio" : "checkbox";
      input.name = `free-answer-${question.id}`;
      input.value = String(index);
      input.addEventListener("change", updateSubmit);
      label.append(input, el("span", "free-choice-letter", String.fromCharCode(65 + index)), el("span", "free-choice-text", option));
      fieldset.append(label);
    });
    area.append(fieldset);
  }
  function renderFill(question, prompt) {
    const pieces = question.prompt.split("____");
    pieces.forEach((piece, index) => {
      prompt.append(document.createTextNode(piece));
      if (index < question.answers.length) {
        const input = el("input", "free-fill-input");
        input.type = "text";
        input.autocomplete = "off";
        input.setAttribute("aria-label", `第 ${index + 1} 空`);
        input.addEventListener("input", updateSubmit);
        prompt.append(input);
      }
    });
  }
  function renderStar() {
    const starred = favorites.has(currentQuestion().id);
    const button = byId("free-star");
    button.textContent = starred ? "★" : "☆";
    button.classList.toggle("is-starred", starred);
    button.setAttribute("aria-pressed", String(starred));
    button.setAttribute("aria-label", starred ? "取消收藏这道题" : "收藏这道题");
    button.title = starred ? "取消收藏" : "收藏这道题";
  }
  function renderQuestion() {
    const question = currentQuestion();
    submitted = false;
    byId("free-correct-count").textContent = String(correct);
    byId("free-incorrect-count").textContent = String(incorrect);
    byId("free-question-type").textContent = `${typeLabel(question)} · ${question.difficulty}`;
    byId("free-question-progress").textContent = `${position + 1} / ${deck.questions.length}`;
    byId("free-progress-fill").style.width = `${position / deck.questions.length * 100}%`;
    const prompt = byId("free-question-prompt");
    prompt.replaceChildren();
    const area = byId("free-answer-area");
    area.replaceChildren();
    if (question.type === "fill") renderFill(question, prompt);
    else {
      prompt.textContent = question.prompt;
      renderChoice(question, area);
    }
    byId("free-analysis").hidden = true;
    byId("free-answer-hint").textContent = question.type === "multiple" ? "选择所有正确选项" : "";
    byId("free-submit").disabled = true;
    byId("free-next").disabled = true;
    byId("free-next").textContent = position === deck.questions.length - 1 ? "查看成绩" : "下一题";
    renderStar();
    const firstInput = byId("free-question-card").querySelector("input");
    if (firstInput) firstInput.focus({ preventScroll: true });
  }
  function response() {
    const question = currentQuestion();
    if (question.type === "fill") return [...byId("free-question-prompt").querySelectorAll("input")].map(input => input.value.trim());
    return [...byId("free-answer-area").querySelectorAll("input:checked")].map(input => Number(input.value)).sort((a, b) => a - b);
  }
  function updateSubmit() {
    const values = response();
    byId("free-submit").disabled = submitted || !values.length || values.some(value => value === "");
  }
  function formatResponse(question, values) {
    if (question.type === "fill") return values.join("；");
    return values.length ? values.map(index => `${String.fromCharCode(65 + index)}. ${question.options[index]}`).join("；") : "未作答";
  }
  function markAnswer(question, values) {
    if (question.type === "fill") {
      [...byId("free-question-prompt").querySelectorAll("input")].forEach((input, index) => {
        input.disabled = true;
        const right = question.answers[index].some(answer => engine.normalizeFill(answer) === engine.normalizeFill(values[index]));
        input.classList.add(right ? "is-correct" : "is-incorrect");
      });
    } else {
      [...byId("free-answer-area").querySelectorAll(".free-choice")].forEach((label, index) => {
        const input = label.querySelector("input");
        input.disabled = true;
        if (question.answers.includes(index)) label.classList.add("is-correct");
        else if (values.includes(index)) label.classList.add("is-incorrect");
      });
    }
  }
  function submitQuestion() {
    if (submitted || byId("free-submit").disabled) return;
    const question = currentQuestion();
    const values = response();
    const right = engine.grade(question, values);
    submitted = true;
    if (right) correct++;
    else {
      incorrect++;
      wrongbook.set(question.id, { id: question.id, response: values, recordedAt: new Date().toISOString() });
      save(wrongKey, [...wrongbook.values()]);
    }
    byId("free-correct-count").textContent = String(correct);
    byId("free-incorrect-count").textContent = String(incorrect);
    byId("free-progress-fill").style.width = `${(position + 1) / deck.questions.length * 100}%`;
    markAnswer(question, values);
    byId("free-result-title").textContent = right ? "回答正确" : "回答错误";
    byId("free-result-title").className = right ? "is-correct" : "is-incorrect";
    byId("free-answer-summary").textContent = `正确答案：${engine.answerText(question)}`;
    byId("free-explanation").textContent = `解析：${question.explanation}`;
    byId("free-analysis").hidden = false;
    byId("free-answer-hint").textContent = right ? "已显示解析" : "已加入错题本";
    byId("free-submit").disabled = true;
    byId("free-next").disabled = false;
    byId("free-analysis").scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
  function nextQuestion() {
    if (!submitted) return;
    position++;
    if (position < deck.questions.length) { renderQuestion(); return; }
    byId("free-question-card").hidden = true;
    byId("free-finish-card").hidden = false;
    byId("free-finish-summary").textContent = `共 ${deck.questions.length} 题 · 答对 ${correct} 题 · 答错 ${incorrect} 题`;
    byId("free-restart").focus({ preventScroll: true });
  }
  function toggleFavorite() {
    const id = currentQuestion().id;
    if (favorites.has(id)) favorites.delete(id);
    else favorites.add(id);
    save(favoriteKey, [...favorites]);
    renderStar();
    updateCounts();
  }

  function renderLibrary() {
    const ids = libraryKind === "favorites" ? [...favorites] : [...wrongbook.keys()].reverse();
    const title = libraryKind === "favorites" ? "我的收藏" : "错题本";
    byId("free-library-title").textContent = title;
    byId("free-library-summary").textContent = ids.length ? `已收录 ${ids.length} 题。可查看解析，或随机刷这一组题。` : "这里还没有题目。";
    byId("free-library-practice").disabled = !ids.length;
    const list = byId("free-library-list");
    list.replaceChildren();
    ids.forEach(id => {
      const question = questionById.get(id);
      const chapter = chapterById.get(id);
      const details = el("details", "free-library-entry");
      details.append(el("summary", "", `第 ${chapter.number} 章 ${chapter.title} · ${typeLabel(question)} · ${question.difficulty} · ${question.prompt}`));
      const body = el("div", "free-library-detail");
      if (libraryKind === "wrong" && wrongbook.get(id)) body.append(el("p", "", `上次作答：${formatResponse(question, wrongbook.get(id).response || [])}`));
      body.append(el("p", "", `正确答案：${engine.answerText(question)}`));
      body.append(el("p", "", `解析：${question.explanation}`));
      const practice = el("button", "free-button", "练习此题");
      practice.type = "button";
      practice.addEventListener("click", () => startDeck({ kind: "single", id, title: `${chapter.title} · 单题练习` }));
      body.append(practice);
      const remove = el("button", "free-button free-button--quiet", libraryKind === "favorites" ? "取消收藏" : "移出错题本");
      remove.type = "button";
      remove.addEventListener("click", () => {
        if (libraryKind === "favorites") {
          favorites.delete(id);
          save(favoriteKey, [...favorites]);
        } else {
          wrongbook.delete(id);
          save(wrongKey, [...wrongbook.values()]);
        }
        updateCounts();
        renderLibrary();
        byId("free-library-title").focus({ preventScroll: true });
      });
      body.append(remove);
      details.append(body);
      list.append(details);
    });
  }
  function showLibrary(kind) {
    libraryKind = kind;
    renderLibrary();
    showPage(byId("free-library-page"));
    byId("free-library-title").focus({ preventScroll: true });
  }

  function resumeDeck() {
    if (!deck || position >= deck.questions.length) { showSelect(); return; }
    const values = pendingResponse || [];
    const wasSubmitted = submitted;
    byId("free-quiz-title").textContent = deck.source.title;
    byId("free-question-card").hidden = false;
    byId("free-finish-card").hidden = true;
    showPage(byId("free-quiz-page"));
    renderQuestion();
    const question = currentQuestion();
    if (question.type === "fill") [...byId("free-question-prompt").querySelectorAll("input")].forEach((input,i) => { input.value = values[i] || ""; });
    else [...byId("free-answer-area").querySelectorAll("input")].forEach(input => { input.checked = values.includes(Number(input.value)); });
    pendingResponse = null;
    submitted = wasSubmitted;
    updateSubmit();
    if (wasSubmitted) {
      const right = engine.grade(question, values);
      markAnswer(question, values);
      byId("free-result-title").textContent = right ? "回答正确" : "回答错误";
      byId("free-result-title").className = right ? "is-correct" : "is-incorrect";
      byId("free-answer-summary").textContent = `正确答案：${engine.answerText(question)}`;
      byId("free-explanation").textContent = `解析：${question.explanation}`;
      byId("free-analysis").hidden = false;
      byId("free-submit").disabled = true;
      byId("free-next").disabled = false;
      byId("free-progress-fill").style.width = `${(position + 1) / deck.questions.length * 100}%`;
    }
  }
  window.BioChemFreeProgress = {
    snapshot() {
      return { favorites: [...favorites], wrongbook: [...wrongbook.values()], session: deck && position < deck.questions.length ? { source: deck.source, questionIds: deck.questions.map(q => q.id), position, correct, incorrect, submitted, response: pendingResponse || response() } : null };
    },
    validate(value) {
      if (!value || !Array.isArray(value.favorites) || !Array.isArray(value.wrongbook) || value.favorites.length > questionById.size || value.wrongbook.length > questionById.size) throw new Error("无法读取自由模式记录");
      const saved = value.session;
      if (saved && (!Array.isArray(saved.questionIds) || saved.questionIds.some(id => !questionById.has(id)) || !Number.isInteger(saved.position) || saved.position < 0 || saved.position >= saved.questionIds.length || !Array.isArray(saved.response) || !Number.isInteger(saved.correct) || !Number.isInteger(saved.incorrect) || saved.correct < 0 || saved.incorrect < 0 || saved.correct + saved.incorrect !== saved.position + (saved.submitted ? 1 : 0) || !saved.source || typeof saved.source.title !== "string")) throw new Error("无法读取自由答题进度");
    },
    restore(value) {
      this.validate(value);
      favorites.clear();
      value.favorites.filter(id => questionById.has(id)).forEach(id => favorites.add(id));
      wrongbook.clear();
      value.wrongbook.filter(entry => entry && questionById.has(entry.id) && Array.isArray(entry.response)).forEach(entry => wrongbook.set(entry.id, entry));
      const saved = value.session;
      deck = saved ? { source: saved.source, questions: saved.questionIds.map(id => questionById.get(id)) } : null;
      position = saved?.position || 0;
      correct = saved?.correct || 0;
      incorrect = saved?.incorrect || 0;
      submitted = Boolean(saved?.submitted);
      pendingResponse = saved?.response || [];
      updateCounts();
    }
  };

  renderChapters();
  updateCounts();
  byId("free-mode").addEventListener("click", () => deck ? resumeDeck() : showSelect());
  byId("free-home").addEventListener("click", showHome);
  byId("free-favorites").addEventListener("click", () => showLibrary("favorites"));
  byId("free-wrongbook").addEventListener("click", () => showLibrary("wrong"));
  byId("free-library-back").addEventListener("click", showSelect);
  byId("free-library-practice").addEventListener("click", () => startDeck({ kind: libraryKind, title: libraryKind === "favorites" ? "我的收藏" : "错题本" }));
  byId("free-quiz-back").addEventListener("click", showSelect);
  byId("free-finish-back").addEventListener("click", showSelect);
  byId("free-restart").addEventListener("click", () => startDeck(deck.source));
  byId("free-star").addEventListener("click", toggleFavorite);
  byId("free-submit").addEventListener("click", submitQuestion);
  byId("free-next").addEventListener("click", nextQuestion);
})();
