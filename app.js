"use strict";

const balance = window.BIOCHEM_BALANCE;
const dialog = document.querySelector("#detail-dialog");
const moduleButtons = [...document.querySelectorAll(".module")];
const groupTabs = [...document.querySelectorAll('[role="tab"]')];
const state = { group: 1, selected: [], resources: {}, yeastCount: 1, dayRemaining: 7, quiz: null, questionAttempts: new Map() };
const shortNames = {
  "1A": "糖", "1B": "脂肪", "1C": "蛋白质与氨基酸", "1D": "核酸与核苷酸",
  "2A": "糖代谢", "2B": "脂代谢", "2C": "维生素", "2D": "酶与代谢调控"
};
const shortResources = { "糖代谢酶系": "糖酶", "脂代谢酶系": "脂酶" };

function showMessage(title, message) {
  delete dialog.dataset.action;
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
  renderYeastMeter();
  document.querySelector("#day").textContent = String(state.dayRemaining).padStart(2, "0");
  document.querySelector(".day-panel").setAttribute("aria-label", `距离试炼还有 ${state.dayRemaining} 天`);
  const reserved = reservedResources();
  const full = state.selected.length === balance.modules_per_day;
  document.querySelectorAll("[data-resource]").forEach(element => {
    const name = element.dataset.resource;
    element.textContent = state.resources[name] - reserved[name];
    element.title = `${name}：库存 ${state.resources[name]}，日程预留 ${reserved[name]}，可用 ${state.resources[name] - reserved[name]}`;
  });
  document.querySelector("#selection-count").textContent = `${state.selected.length} / ${balance.modules_per_day}`;
  document.querySelectorAll(".module-records li").forEach((slot, index) => {
    const code = state.selected[index];
    slot.replaceChildren();
    slot.classList.toggle("filled", Boolean(code));
    slot.setAttribute("aria-label", code ? `第 ${index + 1} 格，${code} ${balance.modules[code].name}` : `第 ${index + 1} 格，尚未选择`);
    slot.title = code ? balance.modules[code].name : "尚未选择";
    if (code) {
      const codeLabel = document.createElement("strong");
      codeLabel.textContent = code;
      const name = document.createElement("span");
      name.textContent = `${shortNames[code]} · ${balance.modules[code].questions} 题`;
      slot.append(codeLabel, name);
    }
  });
  groupTabs.forEach((tab, index) => {
    tab.setAttribute("aria-selected", String(index + 1 === state.group));
    tab.tabIndex = index + 1 === state.group ? 0 : -1;
  });
  document.querySelector("#module-grid").setAttribute("aria-labelledby", `group-${state.group}`);
  moduleButtons.forEach(button => {
    const code = `${state.group}${button.dataset.letter}`;
    const module = balance.modules[code];
    const missing = missingResources(code, reserved);
    button.dataset.code = code;
    button.disabled = full || missing.length > 0 || state.dayRemaining === 0;
    button.setAttribute("aria-label", `添加 ${code} ${module.name}`);
    button.querySelector(".module-name").textContent = shortNames[code];
    button.querySelector(".module-cost").textContent = missing.length && !full
      ? missing.join(" · ") : `消耗 ${resourceList(module.cost, true)} · ${module.questions} 题`;
    button.title = `${code} ${module.name} · ${module.questions} 题\n消耗：${resourceList(module.cost)}\n答完获得：${resourceList(module.reward)}${missing.length ? `\n当前可用资源不足：${missing.join("，")}` : ""}`;
  });
  const gameOver = !Object.keys(balance.modules).some(code => !missingResources(code, Object.fromEntries(Object.keys(state.resources).map(name => [name, 0]))).length);
  document.querySelector("#reset-schedule").disabled = state.dayRemaining === 0 || (state.selected.length === 0 && !gameOver);
  document.querySelector("#reset-schedule").textContent = gameOver && state.dayRemaining > 0 ? "重新开始" : "重置模块";
  document.querySelector("#start-schedule").disabled = state.dayRemaining > 0 && !full;
  document.querySelector("#start-schedule").textContent = state.dayRemaining === 0 ? "进入试炼" : "开始日程";
  const hasNextOption = Object.keys(balance.modules).some(code => !missingResources(code, reserved).length);
  document.querySelector("#schedule-hint").textContent = state.dayRemaining === 0 ? "本轮学习完成，可以进入试炼。" : gameOver ? "物资不足以进入任何模块，本次游戏结束。" : full ? `日程已排好 · 共 ${state.selected.reduce((sum, code) => sum + balance.modules[code].questions, 0)} 题 · 已预留 ${reserved.ATP} ATP`
    : !hasNextOption ? "可用资源不足以排满日程，请重置后重新安排。"
      : state.selected.length ? `还可选择 ${balance.modules_per_day - state.selected.length} 个 · 已预留 ${reserved.ATP} ATP`
        : "先选 4 个模块，再开始答题。选择时预留物资。";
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
    state.yeastCount = 1;
    state.quiz = null;
    state.questionAttempts = new Map();
  }
  state.selected = [];
  render();
  groupTabs[state.group - 1].focus();
});
document.querySelector("#start-schedule").addEventListener("click", () => state.dayRemaining === 0 ? advanceToChallenge() : startQuiz());
document.querySelector('[data-mark="c"]').addEventListener("click", () => openWrongbook());
dialog.addEventListener("close", () => {
  const action = dialog.dataset.action;
  delete dialog.dataset.action;
  document.querySelector("#dialog-done").textContent = "返回主页";
  if (action === "challenge") advanceToChallenge();
});
document.querySelector("#dialog-done").addEventListener("click", () => dialog.close());

function renderYeastMeter() {
  const maximum = Math.max(10, Math.ceil(state.yeastCount / 10) * 10);
  const meter = document.querySelector(".thermometer");
  meter.setAttribute("aria-valuemax", maximum);
  meter.setAttribute("aria-valuenow", state.yeastCount);
  meter.setAttribute("aria-valuetext", `${state.yeastCount} 只酵母，等级 ${state.yeastCount}`);
  document.querySelector(".thermometer-fill").style.height = `${state.yeastCount / maximum * 100}%`;
  document.querySelector("#yeast-count").textContent = state.yeastCount;
  document.querySelector("#level-label").textContent = `Lv.${state.yeastCount}`;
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
