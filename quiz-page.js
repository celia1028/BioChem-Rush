"use strict";

const wrongbookKey = "biochem-rush.wrongbook.v1";
let wrongbook = [];
let wrongbookSaved = true;
try {
  const saved = JSON.parse(localStorage.getItem(wrongbookKey) || "[]");
  if (Array.isArray(saved)) wrongbook = saved.filter(entry => entry && typeof entry.prompt === "string" && Array.isArray(entry.options) && Array.isArray(entry.answers) && Array.isArray(entry.selected));
} catch { wrongbookSaved = false; }

function saveWrongbook() {
  try { localStorage.setItem(wrongbookKey, JSON.stringify(wrongbook)); }
  catch { wrongbookSaved = false; }
}

function startQuiz() {
  if (state.quiz && !state.quiz.finished) return;
  if (state.selected.length !== balance.modules_per_day || state.dayRemaining === 0) return;
  const costs = reservedResources();
  if (Object.entries(costs).some(([name, amount]) => amount > state.resources[name])) return;
  // Construct first, then charge once. Selection is only a reservation until now.
  const session = QuizEngine.create(window.BIOCHEM_QUESTIONS, state.selected, balance.questions_per_module);
  session.day = state.dayRemaining;
  session.rewards = {};
  state.quiz = session;
  for (const [name, amount] of Object.entries(costs)) state.resources[name] -= amount;
  document.querySelector(".game").hidden = true;
  document.querySelector("#study-page").hidden = false;
  document.querySelector("#study-day").textContent = String(session.day).padStart(2, "0");
  renderQuestion();
  window.scrollTo({ top: 0 });
}

function renderProgress() {
  const session = state.quiz;
  const current = Math.floor(session.index / session.perModule);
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
  const moduleIndex = Math.floor(session.index / session.perModule);
  document.querySelector("#correct-count").textContent = session.correct;
  document.querySelector("#incorrect-count").textContent = session.incorrect;
  document.querySelector("#quiz-module-label").textContent = `${session.modules[moduleIndex]} · ${shortNames[session.modules[moduleIndex]]} · ${question.type === "single" ? "单选题" : "多选题"}`;
  document.querySelector("#quiz-question-count").textContent = `${session.index + 1} / ${session.questions.length}`;
  document.querySelector("#study-title").textContent = question.prompt;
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
    const circle = document.createElement("span");
    circle.className = "option-circle";
    circle.textContent = String.fromCharCode(65 + index);
    const value = document.createElement("span");
    value.className = "option-text";
    value.textContent = text;
    const marker = document.createElement("span");
    marker.className = "option-marker";
    input.addEventListener("change", () => {
      QuizEngine.choose(session, index, input.checked);
      document.querySelector("#submit-answer").disabled = !session.selected.length;
    });
    label.append(input, circle, value, marker);
    fieldset.append(label);
  });
  document.querySelector("#quiz-feedback").textContent = question.type === "multiple" ? "请选择所有正确选项，少选或多选都计为答错。" : "选择答案后，点击提交。";
  document.querySelector("#quiz-feedback").className = "quiz-feedback";
  document.querySelector("#submit-answer").disabled = true;
  document.querySelector("#next-question").disabled = true;
  document.querySelector("#next-question").textContent = session.index === session.questions.length - 1 ? "完成日程" : "下一题";
  renderProgress();
  document.querySelector("#study-title").focus({ preventScroll: true });
}

function submitQuestion() {
  const session = state.quiz;
  if (!session) return;
  const result = QuizEngine.submit(session);
  if (!result) return;
  const question = session.questions[session.index];
  document.querySelectorAll(".quiz-option").forEach((option, index) => {
    option.querySelector("input").disabled = true;
    const correctOption = question.answers.includes(index);
    const wrongSelected = session.selected.includes(index) && !correctOption;
    option.classList.toggle("correct", correctOption);
    option.classList.toggle("incorrect", wrongSelected);
    option.querySelector(".option-marker").textContent = correctOption ? "✓ 正确答案" : wrongSelected ? "× 选择有误" : "";
  });
  if (!result.correct) {
    wrongbook.push({ ...question, selected: [...session.selected], module: result.module, day: session.day, recordedAt: new Date().toISOString() });
    saveWrongbook();
  }
  if (result.moduleCompleted) {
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
  feedback.textContent = result.correct ? "回答正确！" : `回答错误 · 正确答案：${answer} · 已加入错题本`;
  feedback.className = `quiz-feedback ${result.correct ? "feedback-correct" : "feedback-incorrect"}`;
  document.querySelector("#submit-answer").disabled = true;
  document.querySelector("#next-question").disabled = false;
}

function finishDay() {
  const session = state.quiz;
  state.dayRemaining = Math.max(0, state.dayRemaining - 1);
  state.selected = [];
  document.querySelector("#study-page").hidden = true;
  document.querySelector(".game").hidden = false;
  render();
  showMessage("今日学习完成", `答对 ${session.correct} 题，答错 ${session.incorrect} 题。获得：${resourceList(session.rewards)}。${state.dayRemaining ? `距离试炼还有 ${state.dayRemaining} 天。` : "本轮 7 天学习已完成，试炼页面待接入。"}`);
  window.scrollTo({ top: 0 });
}

function openWrongbook() {
  document.querySelector("#dialog-title").textContent = "错题本";
  document.querySelector("#dialog-kicker").textContent = `${wrongbook.length} 道错题`;
  const content = document.querySelector("#dialog-content");
  content.replaceChildren();
  if (!wrongbook.length) {
    const empty = document.createElement("p");
    empty.textContent = "还没有错题。答错的题目会自动记录在这里。";
    content.append(empty);
  }
  [...wrongbook].reverse().forEach(entry => {
    const card = document.createElement("article");
    card.className = "wrongbook-entry";
    const title = document.createElement("h2");
    title.textContent = entry.prompt;
    const meta = document.createElement("p");
    meta.className = "wrongbook-meta";
    meta.textContent = `${entry.module} · DAY ${entry.day}${entry.placeholder ? " · 口算占位题" : ""}`;
    const options = document.createElement("p");
    options.textContent = entry.options.map((text, index) => `${String.fromCharCode(65 + index)}. ${text}`).join("　");
    const answer = document.createElement("p");
    answer.textContent = `你的答案：${entry.selected.map(index => String.fromCharCode(65 + index)).join("、")}；正确答案：${entry.answers.map(index => String.fromCharCode(65 + index)).join("、")}`;
    card.append(meta, title, options, answer);
    content.append(card);
  });
  if (!wrongbookSaved) {
    const note = document.createElement("p");
    note.textContent = "浏览器存储暂不可用，本次新增的错题仅保留在当前页面。";
    content.append(note);
  }
  dialog.showModal();
}

document.querySelector("#submit-answer").addEventListener("click", submitQuestion);
document.querySelector("#next-question").addEventListener("click", () => {
  if (!state.quiz || !QuizEngine.next(state.quiz)) return;
  if (state.quiz.finished) finishDay();
  else renderQuestion();
});
