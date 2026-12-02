"use strict";

const wrongbookKey = window.BIOCHEM_PREVIEW ? "biochem-rush.preview-wrongbook.v1" : "biochem-rush.wrongbook.v1";
const pixelLetters = {
  A: "01110/10001/10001/11111/10001/10001/10001",
  B: "11110/10001/10001/11110/10001/10001/11110",
  C: "01111/10000/10000/10000/10000/10000/01111",
  D: "11110/10001/10001/10001/10001/10001/11110",
  E: "11111/10000/10000/11110/10000/10000/11111",
  F: "11111/10000/10000/11110/10000/10000/10000",
  G: "01111/10000/10000/10111/10001/10001/01111",
  H: "10001/10001/10001/11111/10001/10001/10001",
  I: "11111/00100/00100/00100/00100/00100/11111",
  J: "00111/00010/00010/00010/10010/10010/01100",
  K: "10001/10010/10100/11000/10100/10010/10001",
  L: "10000/10000/10000/10000/10000/10000/11111",
  M: "10001/11011/10101/10101/10001/10001/10001",
  N: "10001/11001/10101/10011/10001/10001/10001",
  O: "01110/10001/10001/10001/10001/10001/01110",
  P: "11110/10001/10001/11110/10000/10000/10000",
  Q: "01110/10001/10001/10001/10101/10010/01101",
  R: "11110/10001/10001/11110/10100/10010/10001",
  S: "01111/10000/10000/01110/00001/00001/11110",
  T: "11111/00100/00100/00100/00100/00100/00100",
  U: "10001/10001/10001/10001/10001/10001/01110",
  V: "10001/10001/10001/10001/10001/01010/00100",
  W: "10001/10001/10001/10101/10101/10101/01010",
  X: "10001/10001/01010/00100/01010/10001/10001",
  Y: "10001/10001/01010/00100/00100/00100/00100",
  Z: "11111/00001/00010/00100/01000/10000/11111"
};

function pixelOptionLetter(letter) {
  const bitmap = pixelLetters[letter];
  if (!bitmap) return document.createTextNode(letter);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.classList.add("pixel-letter");
  svg.setAttribute("viewBox", "0 0 5 7");
  svg.setAttribute("shape-rendering", "crispEdges");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("fill", "currentColor");
  path.setAttribute("d", bitmap.split("/").flatMap((row, y) => [...row].flatMap((pixel, x) => pixel === "1" ? [`M${x} ${y}h1v1H${x}z`] : [])).join(""));
  svg.append(path);
  return svg;
}
let wrongbook = [];
let wrongbookSaved = true;
try {
  const saved = JSON.parse(localStorage.getItem(wrongbookKey) || "[]");
  if (Array.isArray(saved)) wrongbook = WrongbookData.dedupe(saved.filter(entry => entry && !entry.placeholder && !String(entry.id || "").startsWith("arithmetic-") && typeof entry.prompt === "string" && Array.isArray(entry.options) && Array.isArray(entry.answers) && Array.isArray(entry.selected)));
} catch { wrongbookSaved = false; }

function saveWrongbook() {
  if (window.BioChemSave) { window.BioChemSave.changed(); return; }
  try { localStorage.setItem(wrongbookKey, JSON.stringify(wrongbook)); }
  catch { wrongbookSaved = false; }
}

function startQuiz() {
  if (state.quiz && !state.quiz.finished) return;
  if (state.selected.length !== balance.modules_per_day || state.dayRemaining === 0) return;
  const costs = reservedResources();
  if (Object.entries(costs).some(([name, amount]) => amount > state.resources[name])) return;
  // Construct first, then charge once. Selection is only a reservation until now.
  const counts = state.selected.map(code => balance.modules[code].questions);
  const questions = QuestionBank.forSchedule(state.selected, counts, window.BIOCHEM_QUESTION_BANK, WrongbookData.scheduleSubjects, Math.random, state.questionAttempts);
  const session = QuizEngine.create(questions, state.selected, counts);
  session.mode = "daily";
  session.day = state.dayRemaining;
  session.rewards = {};
  state.quiz = session;
  for (const [name, amount] of Object.entries(costs)) state.resources[name] -= amount;
  setQuizMode("daily");
  document.querySelector(".game").hidden = true;
  document.querySelector("#study-page").hidden = false;
  document.querySelector("#study-day").textContent = String(session.day).padStart(2, "0");
  renderQuestion();
  window.scrollTo({ top: 0 });
}

function renderProgress() {
  const session = state.quiz;
  const current = QuizEngine.moduleIndex(session);
  const list = document.querySelector("#study-modules");
  list.replaceChildren();
  session.modules.forEach((code, index) => {
    const item = document.createElement("li");
    item.className = index <= current ? "reached" : "";
    item.setAttribute("aria-label", `第 ${index + 1} 个模块${index === current ? "，当前模块" : index < current ? "，已完成" : "，未开始"}`);
    if (index === current) item.setAttribute("aria-current", "step");
    list.append(item);
  });
  document.querySelector("#quiz-progress-fill").style.width = `${current / (session.modules.length - 1) * 100}%`;
}

function renderQuestion() {
  const session = state.quiz;
  const question = session.questions[session.index];
  const moduleIndex = QuizEngine.moduleIndex(session);
  document.querySelector("#correct-count").textContent = session.correct;
  document.querySelector("#incorrect-count").textContent = session.incorrect;
  document.querySelector("#quiz-module-label").textContent = `${shortNames[session.modules[moduleIndex]]} · ${question.type === "single" ? "单选题" : "多选题"}`;
  document.querySelector("#quiz-question-count").textContent = `${session.index + 1} / ${session.questions.length}`;
  document.querySelector("#study-title").textContent = question.prompt;
  const images = question.images || (question.image ? [question.image] : []);
  const imageGroup = document.querySelector("#study-question-images");
  imageGroup.replaceChildren();
  images.forEach((source, index) => {
    const image = document.createElement("img");
    image.className = "question-image";
    image.src = source;
    image.alt = images.length > 1 ? `题目配图 ${index + 1}` : "题目配图";
    imageGroup.append(image);
  });
  imageGroup.hidden = !images.length;
  const fieldset = document.querySelector("#quiz-options");
  fieldset.replaceChildren();
  const legend = document.createElement("legend");
  legend.className = "sr-only";
  legend.textContent = question.type === "single" ? "选择一个答案" : "选择所有正确答案";
  fieldset.append(legend);
  question.options.forEach((text, index) => {
    const label = document.createElement("label");
    label.className = "quiz-option";
    const input = document.createElement("input");
    input.type = question.type === "single" ? "radio" : "checkbox";
    input.name = "answer";
    input.value = index;
    input.checked = session.selected.includes(index);
    const circle = document.createElement("span");
    circle.className = "option-circle";
    const letter = String.fromCharCode(65 + index);
    circle.append(pixelOptionLetter(letter));
    const accessibleLetter = document.createElement("span");
    accessibleLetter.className = "sr-only";
    accessibleLetter.textContent = `选项 ${letter}`;
    circle.append(accessibleLetter);
    const value = document.createElement("span");
    value.className = "option-text";
    value.textContent = text;
    const marker = document.createElement("span");
    marker.className = "option-marker sr-only";
    input.addEventListener("change", () => {
      QuizEngine.choose(session, index, input.checked);
      document.querySelector("#submit-answer").disabled = !session.selected.length;
    });
    label.append(input, circle, value, marker);
    fieldset.append(label);
  });
  document.querySelector("#quiz-feedback").textContent = "";
  document.querySelector("#quiz-feedback").hidden = true;
  document.querySelector("#quiz-feedback").className = "quiz-feedback";
  document.querySelector("#submit-answer").disabled = session.submitted || !session.selected.length;
  document.querySelector("#next-question").disabled = !session.submitted;
  document.querySelector("#next-question").textContent = session.index === session.questions.length - 1 ? (session.mode === "challenge" ? "完成试炼" : "完成日程") : "下一题";
  renderProgress();
  if (session.mode === "challenge") renderChallengeRate();
  if (session.submitted) paintSubmittedQuestion();
  document.querySelector("#study-title").focus({ preventScroll: true });
}

function paintSubmittedQuestion() {
  const session = state.quiz;
  const question = session.questions[session.index];
  const result = session.results[session.index];
  document.querySelectorAll(".quiz-option").forEach((option, index) => {
    option.querySelector("input").disabled = true;
    option.querySelector("input").checked = session.selected.includes(index);
    const right = question.answers.includes(index);
    const wrong = session.selected.includes(index) && !right;
    option.classList.toggle("correct", right);
    option.classList.toggle("incorrect", wrong);
    option.querySelector(".option-marker").textContent = right ? "✓ 正确答案" : wrong ? "× 选择有误" : "";
  });
  const feedback = document.querySelector("#quiz-feedback");
  feedback.hidden = false;
  const answer = question.answers.map(index => String.fromCharCode(65 + index)).join("、");
  feedback.textContent = result.correct ? "回答正确！" : `回答错误 · 正确答案：${answer} · 已加入错题本`;
  feedback.className = `quiz-feedback ${result.correct ? "feedback-correct" : "feedback-incorrect"}`;
}

function submitQuestion() {
  const session = state.quiz;
  if (!session) return;
  const result = QuizEngine.submit(session);
  if (!result) return;
  const question = session.questions[session.index];
  state.questionAttempts.set(question.id, (state.questionAttempts.get(question.id) || 0) + 1);
  document.querySelectorAll(".quiz-option").forEach((option, index) => {
    option.querySelector("input").disabled = true;
    const correctOption = question.answers.includes(index);
    const wrongSelected = session.selected.includes(index) && !correctOption;
    option.classList.toggle("correct", correctOption);
    option.classList.toggle("incorrect", wrongSelected);
    option.querySelector(".option-marker").textContent = correctOption ? "✓ 正确答案" : wrongSelected ? "× 选择有误" : "";
  });
  if (!result.correct) {
    wrongbook = WrongbookData.upsert(wrongbook, { ...question, subject: WrongbookData.subjectFor(question, result.module, QuizEngine.moduleQuestionIndex(session)), selected: [...session.selected], module: result.module, mode: session.mode, day: session.day, recordedAt: new Date().toISOString() });
    saveWrongbook();
  }
  if (result.moduleCompleted && session.mode !== "challenge") {
    // QuizEngine.submit rejects re-submission, so rewards cannot be duplicated.
    for (const [name, amount] of Object.entries(balance.modules[result.module].reward)) {
      state.resources[name] += amount;
      session.rewards[name] = (session.rewards[name] || 0) + amount;
    }
  }
  document.querySelector("#correct-count").textContent = session.correct;
  document.querySelector("#incorrect-count").textContent = session.incorrect;
  const answer = question.answers.map(index => String.fromCharCode(65 + index)).join("、");
  const feedback = document.querySelector("#quiz-feedback");
  feedback.hidden = false;
  feedback.textContent = result.correct ? "回答正确！" : `回答错误 · 正确答案：${answer} · 已加入错题本`;
  feedback.className = `quiz-feedback ${result.correct ? "feedback-correct" : "feedback-incorrect"}`;
  document.querySelector("#submit-answer").disabled = true;
  document.querySelector("#next-question").disabled = false;
  if (session.mode === "challenge") renderChallengeRate();
}

function showDaySummary(session) {
  showMessage("今日学习完成", "");
  dialog.classList.add("is-day-summary");
  const days = document.createElement("strong");
  days.className = "summary-number summary-days";
  days.dataset.dayRemaining = "";
  days.textContent = state.dayRemaining;
  const heading = document.createElement("span");
  heading.textContent = "距离试炼还有";
  const unit = document.createElement("span");
  unit.textContent = "天";
  document.querySelector("#dialog-title").replaceChildren(heading, days, unit);
  const summary = document.querySelector("#day-summary-template").content.cloneNode(true);
  summary.querySelector("[data-day-correct]").textContent = session.correct;
  summary.querySelector("[data-day-incorrect]").textContent = session.incorrect;
  summary.querySelector(".day-encouragement").textContent = state.dayRemaining === 0
    ? "积累已就绪，向下一次进化出发。"
    : session.correct >= session.incorrect ? "每一次学习，都在为进化积蓄力量。" : "今天的失误，也是下一次进化的养分。";
  document.querySelector("#dialog-content").replaceChildren(summary);
}

function finishDay() {
  const session = state.quiz;
  if (session.daySettled) return;
  session.daySettled = true;
  state.dayRemaining = Math.max(0, state.dayRemaining - 1);
  state.selected = [];
  document.querySelector("#study-page").hidden = true;
  document.querySelector(".game").hidden = false;
  render();
  showDaySummary(session);
  if (state.dayRemaining === 0) {
    dialog.dataset.action = "challenge";
    document.querySelector("#dialog-done").textContent = state.level === 1 && !state.firstTrialIntroSeen ? "继续" : "进入试炼";
  }
  window.scrollTo({ top: 0 });
}

document.querySelector("#submit-answer").addEventListener("click", submitQuestion);
document.querySelector("#next-question").addEventListener("click", () => {
  if (!state.quiz || !QuizEngine.next(state.quiz)) return;
  if (state.quiz.finished) {
    if (state.quiz.mode === "challenge") finishChallenge();
    else finishDay();
  }
  else renderQuestion();
});
