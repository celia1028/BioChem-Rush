"use strict";

const startPage = document.querySelector("#start-page");
const exitPage = document.querySelector("#exit-page");
const pageCaption = document.querySelector(".page-caption");

document.querySelector("#start-game").addEventListener("click", () => {
  startPage.hidden = true;
  document.querySelector(".game").hidden = false;
  pageCaption.hidden = false;
  document.querySelector("#group-1").focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
});

document.querySelector("#exit-game").addEventListener("click", () => {
  // Browsers may refuse to close a tab the player opened manually.
  startPage.hidden = true;
  exitPage.hidden = false;
  pageCaption.hidden = true;
  document.querySelector("#exit-heading").focus({ preventScroll: true });
  window.close();
});

document.querySelector("#return-to-start").addEventListener("click", () => {
  exitPage.hidden = true;
  startPage.hidden = false;
  document.querySelector("#start-game").focus({ preventScroll: true });
});

// Dedicated development fixtures intentionally bypass the title screen.
if (window.BIOCHEM_PREVIEW) {
  startPage.hidden = true;
  pageCaption.hidden = false;
}
