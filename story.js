"use strict";

// The opening uses scene sprites and dialogue portraits independently.
(() => {
  const seenKey = "biochem-rush-opening-seen-v1";
  const scene = document.querySelector("#story-scene");
  const game = document.querySelector(".game");
  const layer = document.querySelector("#story-layer");
  const dialogButton = document.querySelector("#story-dialog");
  const speakerLabel = document.querySelector("#story-speaker");
  const textLabel = document.querySelector("#story-text");
  const nextLabel = document.querySelector("#story-next");
  const portrait = document.querySelector("#story-portrait");
  const spotlight = document.querySelector("#story-spotlight");
  const summon = document.querySelector(".story-summon");
  const actors = {
    luca: document.querySelector("#story-luca"),
    robot: document.querySelector("#story-robot"),
    lv1: document.querySelector("#story-lv1")
  };
  const spritePaths = {
    luca: "assets/story/luca.png",
    robot: "assets/story/robot-lv15.png",
    lv1: "assets/story/lv1.png"
  };
  const images = {};
  const frameCounts = { luca: 4, robot: 4, lv1: 4 };
  const actorStarted = { luca: 0, robot: 0, lv1: 0 };
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const steps = [
    { action: "lucaArrives", speaker: "LUCA", avatar: "luca", text: "这是末日吗？怎么这么黑，连太阳都不见了？" },
    { action: "robotArrives", speaker: "机器人", avatar: "robot", text: "警报！警报！发现有机生命形式！启动消杀模式！" },
    { speaker: "LUCA", avatar: "luca", text: "不好，快跑！这个嗡嗡响的机器脑袋要杀了我！" },
    { action: "enterLab", speaker: "LUCA", avatar: "luca", text: "42亿年前，我作为最后共同祖先，开启了地球浩浩荡荡的进化之旅。" },
    { speaker: "LUCA", avatar: "luca", text: "从植物到动物，再到我最得意的后代，人子们，如今都不复存在了，这到底是为什么？" },
    { speaker: "LUCA", avatar: "luca", text: "外面那个冰冷的机器世界，我也有所耳闻。听说是人子们所造出的名叫“具身智能机器人”的玩意。" },
    { speaker: "LUCA", avatar: "luca", text: "它们有无所不知的头脑和坚不可摧的躯体。自从它们具有了自我意识，就迅速席卷了人子们的文明。" },
    { speaker: "LUCA", avatar: "luca", text: "这个世界才变成了现在这副死气沉沉的模样。" },
    { speaker: "LUCA", avatar: "luca", text: "事到如今，命运再次让我降临于这个世界，可是我又能做什么呢？" },
    { speaker: "LUCA", avatar: "luca", text: "我只是一团混沌的意志，难不成还要靠我这把老骨头和那些机器脑袋肉搏？等等，话说我躲到什么地方来了？" },
    { speaker: "LUCA", avatar: "luca", text: "这好像......是一间废弃的生化实验室？" },
    { speaker: "LUCA", avatar: "luca", text: "天助我也！这间实验室内有大量过期试剂，足以提供有机生命体生存所需的有机物质，比我那时候好太多了！" },
    { speaker: "LUCA", avatar: "luca", text: "既然这样，我就试试造出一个最简单的生命形式，然后通过教授它生物化学的知识，让它充分利用这些有机资源，开启一场迅速演化吧！" },
    { speaker: "LUCA", avatar: "luca", text: "我相信，只要人子们回来了，这个世界一定还有救！" },
    { action: "summonLv1", speaker: "Lv1", avatar: "lv1", text: "老大，我是谁，这是哪？" },
    { speaker: "LUCA", avatar: "luca", text: "孩子，你具体是什么生物并不重要，开局一套细胞系统，剩下的全靠自己打！" },
    { speaker: "LUCA", avatar: "luca", text: "我给你开通了一条快速进化通道，祖先们几十亿年的事情，你努努力，花个一两周就能完成！" },
    { speaker: "Lv1", avatar: "lv1", text: "老大，为什么要急着进化？" },
    { speaker: "LUCA", avatar: "luca", text: "唉，时间紧迫啊！有机生命进化得就算再快，也比不过门外那群机器脑袋。" },
    { speaker: "Lv1", avatar: "lv1", text: "（机器脑袋，那是什么？）" },
    { speaker: "Lv1", avatar: "lv1", text: "但是我还不懂这个世界的规则。" },
    { speaker: "LUCA", avatar: "luca", text: "放心，我会先带你上手，不过答题你得靠自己，俗话说得好，师父领进门，修行在个人啊！" },
    { speaker: "Lv1", avatar: "lv1", text: "好的老大！" },
    { action: "enterTutorial", speaker: "LUCA", avatar: "luca", text: "开局得有资源，这是我身上所有的东西，都给你了。" },
    { action: "grantResources", speaker: "LUCA", avatar: "luca", text: "记住，葡萄糖是你最主要的能量来源，ATP是直接能源物质，很多生命活动都需要消耗ATP。" },
    { speaker: "LUCA", avatar: "luca", text: "蛋白质是生命活动的主要承担者，核酸是遗传信息的主要携带者，这两种物资你将会在进化时大量消耗。" },
    { speaker: "LUCA", avatar: "luca", text: "在每次进化前，你都要好好决策，合理组合不同模块，以获得足够的物资。" },
    { speaker: "LUCA", avatar: "luca", text: "要是进化日到了的时候某些物资准备得不够，我可救不了你！" },
    { action: "basicModules", speaker: "LUCA", avatar: "luca", text: "你可以在基础物质模块获得糖类、脂肪、蛋白质和核酸，代价是消耗对应数量的ATP。" },
    { action: "metabolismModules", speaker: "LUCA", avatar: "luca", text: "你可以在代谢与调控模块通过糖代谢和脂代谢获得大量ATP，它们需要消耗一定数量的糖类或脂肪以及相应的代谢酶系。" },
    { speaker: "LUCA", avatar: "luca", text: "维生素是生命存活不可或缺的物质，但是需要的数量较少，你可以偶尔选择这一模块来获得必须的维生素。" },
    { speaker: "LUCA", avatar: "luca", text: "几乎所有生化反应都是在酶的催化下完成的，你可以通过选择这一模块，获得糖代谢和脂代谢酶系。" }
  ];

  let active = false;
  let completed = false;
  let current = -1;
  let busy = false;
  let visibleCharacters = 0;
  let characters = [];
  let typingTimer = null;
  let animationTimer = null;
  let token = 0;
  let enterGame = null;
  let tutorialShown = false;
  const previousInert = new Map();

  function shouldPlay() {
    if (window.BIOCHEM_PREVIEW) return false;
    if (window.BioChemSave) return !window.BioChemSave.hasSeenStory();
    if (completed) return false;
    try { return localStorage.getItem(seenKey) !== "1"; }
    catch { return true; }
  }

  function markSeen() {
    completed = true;
    if (window.BioChemSave) { window.BioChemSave.markStorySeen(); return; }
    try { localStorage.setItem(seenKey, "1"); }
    catch { /* The opening still works when storage is unavailable. */ }
  }

  function loadSprites() {
    return Promise.all(Object.entries(spritePaths).map(([name, path]) => new Promise(resolve => {
      const sprite = new Image();
      sprite.onload = () => { images[name] = sprite; resolve(); };
      sprite.onerror = resolve;
      sprite.src = path;
    })));
  }

  function drawFrame(canvas, name, frame) {
    const context = canvas.getContext("2d");
    context.imageSmoothingEnabled = false;
    context.clearRect(0, 0, 96, 96);
    if (images[name]) context.drawImage(images[name], frame * 96, 0, 96, 96, 0, 0, 96, 96);
  }

  function animateActors() {
    for (const [name, canvas] of Object.entries(actors)) {
      const frame = reducedMotion.matches ? 0 : Math.floor((performance.now() - actorStarted[name]) / 100) % frameCounts[name];
      drawFrame(canvas, name, frame);
    }
  }

  function pause(ms) {
    return new Promise(resolve => window.setTimeout(resolve, reducedMotion.matches ? 0 : ms));
  }

  function updateSpotlight() {
    if (spotlight.hidden || !active) return;
    const target = document.querySelector(".module-panel");
    const bounds = target.getBoundingClientRect();
    const parent = layer.getBoundingClientRect();
    const padding = 7;
    spotlight.style.left = `${bounds.left - parent.left - padding}px`;
    spotlight.style.top = `${bounds.top - parent.top - padding}px`;
    spotlight.style.width = `${bounds.width + padding * 2}px`;
    spotlight.style.height = `${bounds.height + padding * 2}px`;
  }

  function highlightModules(group) {
    selectGroup(group);
    layer.classList.add("has-spotlight");
    spotlight.hidden = false;
    updateSpotlight();
    if (window.matchMedia("(max-width: 760px)").matches) {
      document.querySelector(".module-panel").scrollIntoView({ block: "start", behavior: reducedMotion.matches ? "instant" : "smooth" });
      window.setTimeout(updateSpotlight, 420);
    }
  }

  function showTutorial() {
    tutorialShown = true;
    if (animationTimer !== null) window.clearInterval(animationTimer);
    animationTimer = null;
    scene.hidden = true;
    enterGame({ focus: false });
    game.append(layer);
    layer.classList.add("story-layer--tutorial");
    game.classList.add("story-active");
    for (const child of game.children) {
      if (child === layer) continue;
      previousInert.set(child, child.inert);
      child.inert = true;
    }
    state.storyActive = true;
    state.resources = Object.fromEntries(Object.keys(balance.initial_resources).map(name => [name, 0]));
    render();
  }

  async function performAction(action, actionToken) {
    const luca = actors.luca;
    const robot = actors.robot;
    if (action === "lucaArrives") {
      actorStarted.luca = performance.now();
      luca.classList.add("is-visible");
      await new Promise(resolve => requestAnimationFrame(resolve));
      luca.classList.add("is-entered");
      await pause(950);
    } else if (action === "robotArrives") {
      actorStarted.robot = performance.now();
      robot.classList.add("is-visible");
      await new Promise(resolve => requestAnimationFrame(resolve));
      robot.classList.add("is-entered");
      await pause(950);
    } else if (action === "enterLab") {
      luca.classList.add("is-exiting");
      await pause(760);
      if (actionToken !== token) return;
      scene.classList.replace("story-scene--city", "story-scene--lab");
      document.querySelector("#story-location").textContent = "废弃生化实验室";
      robot.classList.remove("is-visible", "is-entered");
      luca.classList.remove("is-exiting", "is-entered");
      await pause(300);
    } else if (action === "summonLv1") {
      summon.classList.add("is-active");
      actorStarted.lv1 = performance.now();
      await pause(250);
      if (actionToken !== token) return;
      actors.lv1.classList.add("is-visible");
      await pause(700);
      summon.classList.remove("is-active");
    } else if (action === "enterTutorial") {
      showTutorial();
    } else if (action === "grantResources") {
      state.resources = { ...balance.initial_resources };
      render();
      game.classList.add("story-resource-granted");
      window.setTimeout(() => game.classList.remove("story-resource-granted"), 1100);
    } else if (action === "basicModules") {
      highlightModules(1);
    } else if (action === "metabolismModules") {
      highlightModules(2);
    }
  }

  function stopTyping() {
    if (typingTimer !== null) window.clearInterval(typingTimer);
    typingTimer = null;
  }

  function revealLine() {
    stopTyping();
    visibleCharacters = characters.length;
    textLabel.textContent = characters.join("");
    nextLabel.textContent = "点击继续 ▶";
    dialogButton.classList.add("is-complete");
  }

  function showLine(step) {
    speakerLabel.textContent = step.speaker;
    drawFrame(portrait, step.avatar, 0);
    characters = Array.from(step.text);
    visibleCharacters = 0;
    textLabel.textContent = "";
    nextLabel.textContent = "点击显示全文";
    dialogButton.classList.remove("is-complete");
    dialogButton.setAttribute("aria-label", `${step.speaker}：${step.text} 点击显示全文或继续`);
    dialogButton.hidden = false;
    dialogButton.focus({ preventScroll: true });
    if (reducedMotion.matches) { revealLine(); return; }
    typingTimer = window.setInterval(() => {
      visibleCharacters += 1;
      textLabel.textContent = characters.slice(0, visibleCharacters).join("");
      if (visibleCharacters >= characters.length) revealLine();
    }, 35);
  }

  async function nextLine() {
    if (!active || busy) return;
    current += 1;
    if (current >= steps.length) { finish(); return; }
    busy = true;
    dialogButton.hidden = true;
    const step = steps[current];
    const actionToken = token;
    if (step.action) await performAction(step.action, actionToken);
    if (!active || actionToken !== token) return;
    showLine(step);
    busy = false;
  }

  function finish() {
    if (!active) return;
    active = false;
    token += 1;
    stopTyping();
    if (animationTimer !== null) window.clearInterval(animationTimer);
    animationTimer = null;
    scene.hidden = true;
    layer.hidden = true;
    nextLabel.textContent = "";
    spotlight.hidden = true;
    layer.classList.remove("has-spotlight", "story-layer--tutorial");
    if (!tutorialShown) enterGame({ focus: false });
    for (const [child, wasInert] of previousInert) child.inert = wasInert;
    previousInert.clear();
    game.classList.remove("story-active", "story-resource-granted");
    state.storyActive = false;
    state.resources = { ...balance.initial_resources };
    selectGroup(1);
    markSeen();
    window.removeEventListener("scroll", updateSpotlight);
    window.removeEventListener("resize", updateSpotlight);
    window.scrollTo({ top: 0 });
    document.querySelector("#group-1").focus({ preventScroll: true });
  }

  function start(onEnterGame) {
    if (active) return;
    active = true;
    tutorialShown = false;
    current = -1;
    busy = false;
    token += 1;
    enterGame = onEnterGame;
    document.querySelector("#start-page").hidden = true;
    scene.hidden = false;
    layer.hidden = false;
    dialogButton.hidden = true;
    scene.classList.add("story-scene--city");
    scene.classList.remove("story-scene--lab");
    window.scrollTo({ top: 0 });
    window.addEventListener("scroll", updateSpotlight);
    window.addEventListener("resize", updateSpotlight);
    loadSprites().then(() => {
      if (!active) return;
      animateActors();
      animationTimer = window.setInterval(animateActors, 100);
      nextLine();
    });
  }

  dialogButton.addEventListener("click", () => {
    if (!active || busy) return;
    if (visibleCharacters < characters.length) revealLine();
    else nextLine();
  });
  document.querySelector("#story-skip").addEventListener("click", finish);
  window.StoryIntro = { shouldPlay, start };
})();
