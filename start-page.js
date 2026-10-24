"use strict";

const startPage = document.querySelector("#start-page");
const pageCaption = document.querySelector(".page-caption");

function enterCampaign({ focus = true } = {}) {
  startPage.hidden = true;
  document.querySelector(".game").hidden = false;
  if (pageCaption) pageCaption.hidden = false;
  if (focus) document.querySelector("#group-1").focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
}

document.querySelector("#start-game").addEventListener("click", () => {
  if (window.StoryIntro?.shouldPlay()) window.StoryIntro.start(enterCampaign);
  else enterCampaign();
});

const replayStory = document.querySelector("#replay-story");
replayStory.hidden = !window.StoryIntro || window.StoryIntro.shouldPlay();
replayStory.addEventListener("click", () => window.StoryIntro.start(enterCampaign));
document.querySelector("#campaign-home").addEventListener("click", () => {
  document.querySelector(".game").hidden = true;
  startPage.hidden = false;
  replayStory.hidden = !window.StoryIntro || window.StoryIntro.shouldPlay();
  window.scrollTo({ top: 0 });
  document.querySelector("#start-game").focus({ preventScroll: true });
});

// Dedicated development fixtures intentionally bypass the title screen.
if (window.BIOCHEM_PREVIEW) {
  startPage.hidden = true;
  if (pageCaption) pageCaption.hidden = false;
}
