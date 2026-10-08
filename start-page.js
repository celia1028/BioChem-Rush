"use strict";

const startPage = document.querySelector("#start-page");
const pageCaption = document.querySelector(".page-caption");

document.querySelector("#start-game").addEventListener("click", () => {
  startPage.hidden = true;
  document.querySelector(".game").hidden = false;
  if (pageCaption) pageCaption.hidden = false;
  document.querySelector("#group-1").focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
});

// Dedicated development fixtures intentionally bypass the title screen.
if (window.BIOCHEM_PREVIEW) {
  startPage.hidden = true;
  if (pageCaption) pageCaption.hidden = false;
}
