"use strict";

const balance = window.BIOCHEM_BALANCE;
const dialog = document.querySelector("#detail-dialog");
const moduleButtons = [...document.querySelectorAll(".module")];
const groupTabs = [...document.querySelectorAll('[role="tab"]')];
const state = { group: 1, selected: [], resources: {}, level: 1, dayRemaining: 7, campaignComplete: false, storyActive: false, firstTrialIntroSeen: false, quiz: null, questionAttempts: new Map() };
const shortNames = {
  "1A": "糖类和脂肪", "1C": "蛋白质与氨基酸", "1D": "核酸与核苷酸",
  "2A": "糖代谢", "2B": "脂代谢", "2C": "维生素", "2D": "酶与代谢调控"
};
const moduleIcons = {
  "1A": ["grapes", "butter"], "1C": ["milk", "egg"], "1D": ["dna"],
  "2A": ["grapes"], "2B": ["butter"], "2C": ["lemon"], "2D": ["enzyme"]
};
const shortResources = { "糖代谢酶系": "糖酶", "脂代谢酶系": "脂酶" };

function showMessage(title, message) {
  delete dialog.dataset.action;
  dialog.classList.remove("is-day-summary");
  document.querySelector("#dialog-done").textContent = "返回主页";
  document.querySelector("#dialog-title").textContent = title;
  document.querySelector("#dialog-kicker").textContent = "BIOCHEM RUSH";
  const paragraph = document.createElement("p");
  paragraph.textContent = message;
  document.querySelector("#dialog-content").replaceChildren(paragraph);
  dialog.showModal();
}

function resourceList(resources, short = false) {
  return Object.entries(resources).map(([name, value]) => `${value} ${short ? shortResources[name] || name : name}`).join(" + ");
}

// Selection reserves existing stock. Planned rewards cannot fund later modules.
function reservedResources() {
  const reserved = Object.fromEntries(Object.keys(state.resources).map(name => [name, 0]));
  for (const code of state.selected) {
    for (const [name, cost] of Object.entries(balance.modules[code].cost)) reserved[name] += cost;
  }
  return reserved;
}

function missingResources(code, reserved) {
  return Object.entries(balance.modules[code].cost)
    .filter(([name, cost]) => state.resources[name] - reserved[name] < cost)
    .map(([name, cost]) => `${name}缺 ${cost - (state.resources[name] - reserved[name])}`);
}

function render() {
  renderLevelMeter();
  renderLevelCharacters();
  document.querySelector("#day").textContent = String(state.dayRemaining).padStart(2, "0");
  document.querySelector(".day-panel").setAttribute("aria-label", `距离试炼还有 ${state.dayRemaining} 天`);
  const reserved = reservedResources();
  const full = state.selected.length === balance.modules_per_day;
  document.querySelectorAll("[data-resource]").forEach(element => {
    const name = element.dataset.resource;
    const owned = state.resources[name];
    const available = owned - reserved[name];
    const required = balance.trial.cost[name];
    if (element.hasAttribute("data-trial-resource")) {
      element.textContent = `${owned}/${required}`;
      element.setAttribute("aria-label", `${name}：当前拥有 ${owned}，进入试炼需要 ${required}`);
      element.title = `${name}：当前拥有 ${owned}，试炼需要 ${required}；日程预留 ${reserved[name]}，可用 ${available}`;
    } else {
      element.textContent = available;
      element.title = `${name}：库存 ${owned}，日程预留 ${reserved[name]}，可用 ${available}`;
    }
  });
  document.querySelector("#selection-count").textContent = `${state.selected.length} / ${balance.modules_per_day}`;
  document.querySelectorAll(".module-records li").forEach((slot, index) => {
    const code = state.selected[index];
    slot.replaceChildren();
    slot.classList.toggle("filled", Boolean(code));
    slot.setAttribute("aria-label", code ? `第 ${index + 1} 格，${balance.modules[code].name}` : `第 ${index + 1} 格，尚未选择`);
    slot.title = code ? balance.modules[code].name : "尚未选择";
    if (code) {
      const icons = document.createElement("span");
      icons.className = "record-icons";
      icons.setAttribute("aria-hidden", "true");
      for (const icon of moduleIcons[code]) {
        const image = document.createElement("img");
        image.src = `assets/icons/${icon}.svg`;
        image.alt = "";
        image.width = 32;
        image.height = 32;
        icons.append(image);
      }
      const name = document.createElement("span");
      name.className = "record-name";
      name.textContent = shortNames[code];
      slot.append(icons, name);
    }
  });
  groupTabs.forEach((tab, index) => {
    tab.setAttribute("aria-selected", String(index + 1 === state.group));
    tab.tabIndex = index + 1 === state.group ? 0 : -1;
  });
  const moduleGrid = document.querySelector("#module-grid");
  moduleGrid.setAttribute("aria-labelledby", `group-${state.group}`);
  moduleGrid.classList.toggle("has-merged-module", state.group === 1);
  moduleButtons.forEach(button => {
    const code = `${state.group}${button.dataset.letter}`;
    const module = balance.modules[code];
    button.hidden = !module;
    if (!module) {
      button.disabled = true;
      delete button.dataset.code;
      return;
    }
    const missing = missingResources(code, reserved);
    button.dataset.code = code;
    button.disabled = state.storyActive || state.campaignComplete || full || missing.length > 0 || state.dayRemaining === 0;
    button.setAttribute("aria-label", `添加 ${module.name}`);
    button.querySelector(".module-name").textContent = shortNames[code];
    button.querySelector(".module-cost").textContent = missing.length && !full
      ? missing.join(" · ") : `消耗 ${resourceList(module.cost, true)}`;
    button.title = `${module.name}\n消耗：${resourceList(module.cost)}\n答完获得：${resourceList(module.reward)}${missing.length ? `\n当前可用资源不足：${missing.join("，")}` : ""}`;
  });
  const gameOver = !Object.keys(balance.modules).some(code => !missingResources(code, Object.fromEntries(Object.keys(state.resources).map(name => [name, 0]))).length);
  document.querySelector("#reset-schedule").disabled = state.storyActive || (!state.campaignComplete && (state.dayRemaining === 0 || (state.selected.length === 0 && !gameOver)));
  document.querySelector("#campaign-home").disabled = state.storyActive;
  document.querySelector("#reset-schedule").textContent = state.campaignComplete || (gameOver && state.dayRemaining > 0) ? "重新开始" : "重置模块";
  document.querySelector("#start-schedule").disabled = state.storyActive || state.campaignComplete || (state.dayRemaining > 0 && !full);
  document.querySelector("#start-schedule").textContent = state.campaignComplete ? "已通关" : state.dayRemaining === 0 ? "进入试炼" : "开始日程";
  const hasNextOption = Object.keys(balance.modules).some(code => !missingResources(code, reserved).length);
  document.querySelector("#schedule-hint").textContent = state.storyActive ? "" : state.campaignComplete ? "已达到 Lv.15，本局通关。" : state.dayRemaining === 0 ? "本轮学习完成，可以进入试炼。" : gameOver ? "物资不足以进入任何模块，本次游戏结束。" : full ? `日程已排好 · 共 ${state.selected.reduce((sum, code) => sum + balance.modules[code].questions, 0)} 题`
    : !hasNextOption ? "可用资源不足以排满日程，请重置后重新安排。"
      : state.selected.length ? `还可选择 ${balance.modules_per_day - state.selected.length} 个`
        : "";
}

function selectGroup(group, focus = false) {
  state.group = group;
  render();
  if (focus) groupTabs[group - 1].focus();
}

groupTabs.forEach((tab, index) => {
  tab.addEventListener("click", () => selectGroup(index + 1));
  tab.addEventListener("keydown", event => {
    if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      selectGroup(event.key === "Home" ? 1 : event.key === "End" ? 2 : state.group === 1 ? 2 : 1, true);
    }
  });
});
moduleButtons.forEach(button => button.addEventListener("click", () => {
  const code = button.dataset.code;
  if (!balance || !code || state.selected.length >= balance.modules_per_day || missingResources(code, reservedResources()).length) return;
  state.selected.push(code);
  render();
}));
document.querySelector("#reset-schedule").addEventListener("click", () => {
  if (document.querySelector("#reset-schedule").textContent === "重新开始") {
    state.resources = { ...balance.initial_resources };
    state.dayRemaining = balance.days_per_round;
    state.level = 1;
    state.campaignComplete = false;
    state.quiz = null;
    state.questionAttempts = new Map();
  }
  state.selected = [];
  render();
  groupTabs[state.group - 1].focus();
});
function enterChallengeWithIntro() {
  if (state.level === 1 && !state.firstTrialIntroSeen && window.StoryIntro?.startFirstTrial) {
    window.StoryIntro.startFirstTrial(advanceToChallenge);
  } else advanceToChallenge();
}
document.querySelector("#start-schedule").addEventListener("click", () => state.dayRemaining === 0 ? enterChallengeWithIntro() : startQuiz());
document.querySelector('[data-mark="c"]').addEventListener("click", () => openWrongbook());
dialog.addEventListener("close", () => {
  const action = dialog.dataset.action;
  delete dialog.dataset.action;
  document.querySelector("#dialog-done").textContent = "返回主页";
  if (action === "challenge") enterChallengeWithIntro();
});
document.querySelector("#dialog-done").addEventListener("click", () => dialog.close());

function setLevelCharacter(character, level) {
  if (character.dataset.level === String(level)) return;
  // Each 96px frame lasts 100ms in the supplied sprites; Lv.2 and Lv.10 have different counts.
  const frameCount = level === 2 ? 5 : level === 10 ? 3 : 4;
  character.dataset.level = level;
  character.setAttribute("aria-label", `Lv.${level} 角色`);
  character.style.setProperty("--character-frame-count", frameCount);
  character.style.setProperty("--character-duration", `${frameCount * 100}ms`);
  const image = character.querySelector("img");
  image.width = frameCount * 96;
  image.src = `assets/characters/Lv${level}.png`;
}

function renderLevelCharacters() {
  const inTrial = state.quiz?.mode === "challenge" && !state.quiz.finished;
  document.querySelectorAll("[data-level-character]").forEach(character => {
    const level = inTrial && character.hasAttribute("data-trial-target")
      ? Math.min(state.level + 1, balance.trial.max_level) : state.level;
    setLevelCharacter(character, level);
  });
}

function renderLevelMeter() {
  const maximum = balance.trial.max_level;
  const meter = document.querySelector(".thermometer");
  meter.setAttribute("aria-valuemax", maximum);
  meter.setAttribute("aria-valuenow", state.level);
  meter.setAttribute("aria-valuetext", `等级 Lv.${state.level}，满级 Lv.${maximum}`);
  document.querySelector(".thermometer-fill").style.height = `${(state.level - 1) / (maximum - 1) * 100}%`;
  document.querySelector("#level-value").textContent = state.level;
  document.querySelector("#level-label").textContent = `Lv.${state.level}`;
  document.querySelectorAll(".thermometer-ticks span").forEach((tick, index) => {
    tick.textContent = Math.round(maximum - index * (maximum - 1) / 3);
  });
}

if (balance) {
  state.resources = { ...balance.initial_resources };
  const day = String(balance.days_per_round).padStart(2, "0");
  document.querySelector("#day").textContent = day;
  document.querySelector("#study-day").textContent = day;
  document.querySelector(".day-panel").setAttribute("aria-label", `距离试炼还有 ${balance.days_per_round} 天`);
  render();
} else {
  [...moduleButtons, ...groupTabs].forEach(button => { button.disabled = true; });
  showMessage("资源暂时无法载入", "请确认 data 文件夹与主页文件放在一起，再重新打开主页。");
}
