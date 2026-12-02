"use strict";

Object.assign(shortNames, {
  DNA: "DNA 生物合成", RNA: "RNA 生物合成",
  PRO: "蛋白质生物合成", REG: "基因表达调控"
});

function setQuizMode(mode) {
  renderLevelCharacters();
  const challenge = mode === "challenge";
  const page = document.querySelector("#study-page");
  page.classList.toggle("is-challenge", challenge);
  page.setAttribute("aria-label", challenge ? "试炼页面" : "答题页面");
  for (const selector of ["#challenge-growth", ".challenge-offspring", "#challenge-status"]) {
    document.querySelector(selector).hidden = !challenge;
  }
  const percent = balance.trial.pass_percent;
  document.querySelector("#challenge-status").textContent = state.level >= balance.trial.max_level
    ? `已达满级 Lv.${balance.trial.max_level}` : `正确率达到${percent}%（至少答对${balance.trial.pass_correct_answers}题）即可升级`;
  const tick = document.querySelector(".challenge-growth-tick");
  tick.style.setProperty("--threshold", `${percent}%`);
  tick.querySelector("span").textContent = `${percent}%`;
}

function advanceToChallenge() {
  if (state.dayRemaining !== 0 || state.level >= balance.trial.max_level) return;
  if (state.quiz && !state.quiz.finished) return;
  const missing = ChallengeEngine.shortfall(state.resources, balance.trial.cost);
  if (Object.keys(missing).length) {
    state.dayRemaining = balance.days_per_round;
    state.selected = [];
    render();
    showMessage("本次试炼已跳过", `进入试炼还缺少：${resourceList(missing)}。物资已保留，进入下一轮 ${balance.days_per_round} 天。`);
    return;
  }
  startChallenge();
}

function startChallenge() {
  const session = ChallengeEngine.begin(state, balance, QuestionBank.forSchedule(ChallengeEngine.modules, ChallengeEngine.modules.map(code => balance.trial.module_questions[code]), window.BIOCHEM_QUESTION_BANK, WrongbookData.scheduleSubjects, Math.random, state.questionAttempts));
  if (!session) return;
  setQuizMode("challenge");
  document.querySelector(".game").hidden = true;
  document.querySelector("#study-page").hidden = false;
  renderQuestion();
  window.scrollTo({ top: 0 });
}

function renderChallengeRate() {
  const session = state.quiz;
  // Accuracy uses the full trial length, including unanswered questions.
  const percent = session.correct / session.questions.length * 100;
  document.querySelector("#challenge-growth-fill").style.setProperty("--accuracy", `${percent}%`);
  document.querySelector("#challenge-percentage").textContent = `${Number(percent.toFixed(1))}%`;
  const meter = document.querySelector(".challenge-growth-track");
  meter.setAttribute("aria-valuenow", percent);
  meter.setAttribute("aria-valuetext", `答对 ${session.correct} / ${session.questions.length} 题，正确率 ${percent}%`);
}

function finishChallenge() {
  const previousLevel = state.level;
  const result = ChallengeEngine.settle(state, balance);
  if (!result) return;
  document.querySelector("#study-page").hidden = true;
  document.querySelector(".game").hidden = false;
  render();
  const rate = Number(result.percent.toFixed(1));
  const message = result.passed
    ? `答对 ${result.correct} / ${result.total} 题，正确率 ${rate}%。${result.levelGained ? `升级至 Lv.${state.level}！` : `已达满级 Lv.${state.level}。`}`
    : `答对 ${result.correct} / ${result.total} 题，正确率 ${rate}%，本次未升级。返还 ${balance.trial.failure_refund_percent}% 入场物资：${resourceList(result.refund)}。`;
  showMessage(result.passed ? "试炼通过" : "试炼未通过", `${message}${state.campaignComplete ? "本局已通关。" : `进入下一轮 ${balance.days_per_round} 天。`}`);
  if (result.levelGained) showLevelEvolution(previousLevel, state.level);
  window.scrollTo({ top: 0 });
}

function showLevelEvolution(previousLevel, nextLevel) {
  const scene = document.querySelector("#level-evolution-template").content.firstElementChild.cloneNode(true);
  scene.setAttribute("aria-label", `角色从 Lv.${previousLevel} 升级至 Lv.${nextLevel}`);
  setLevelCharacter(scene.querySelector(".evolution-from"), previousLevel);
  setLevelCharacter(scene.querySelector(".evolution-to"), nextLevel);
  scene.querySelector("figcaption").textContent = `Lv.${previousLevel} → Lv.${nextLevel}`;
  document.querySelector("#dialog-content").prepend(scene);
  // Start the transformation only after both sprites are ready. The level is already settled and saved independently.
  Promise.all([...scene.querySelectorAll("img")].map(image => image.decode ? image.decode().catch(() => {}) : Promise.resolve())).then(() => {
    if (scene.isConnected && dialog.open) scene.classList.add("is-playing");
  });
}
