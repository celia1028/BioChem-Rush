"use strict";

const bookView = { subject: null, entries: [], listScroll: 0, selectedIndex: null };
const bookPage = document.querySelector("#wrongbook-page");
const bookList = document.querySelector("#book-questions");
const bookSubjects = document.querySelector("#book-subjects");

function openWrongbook() {
  renderLevelCharacters();
  bookView.entries = wrongbook.map(WrongbookData.normalize).reverse();
  if (!bookView.subject) bookView.subject = bookView.entries[0]?.subject || WrongbookData.subjects[0];
  document.querySelector(".game").hidden = true;
  bookPage.hidden = false;
  document.querySelector("#book-storage-note").hidden = wrongbookSaved;
  renderBookSubjects();
  showBookList();
  document.querySelector("#book-heading").focus({ preventScroll: true });
}

function renderBookSubjects() {
  const subjects = [...WrongbookData.subjects];
  if (bookView.entries.some(entry => entry.subject === "待分类")) subjects.push("待分类");
  bookSubjects.replaceChildren();
  for (const subject of subjects) {
    const count = bookView.entries.filter(entry => entry.subject === subject).length;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "book-subject";
    button.setAttribute("aria-pressed", String(subject === bookView.subject));
    button.title = subject;
    const label = document.createElement("span");
    label.textContent = subject;
    const badge = document.createElement("span");
    badge.className = "book-count";
    badge.textContent = count;
    button.append(label, badge);
    button.addEventListener("click", () => {
      bookView.subject = subject;
      bookView.listScroll = 0;
      for (const item of bookSubjects.children) item.setAttribute("aria-pressed", String(item === button));
      showBookList();
    });
    bookSubjects.append(button);
  }
}

function showBookList(restoreFocus = false) {
  document.querySelector("#book-list-view").hidden = false;
  document.querySelector("#book-detail-view").hidden = true;
  document.querySelector("#book-back-list").hidden = true;
  const entries = bookView.entries.filter(entry => entry.subject === bookView.subject);
  document.querySelector("#book-list-title").textContent = `${bookView.subject} · ${entries.length} 道错题`;
  bookList.replaceChildren();
  if (!entries.length) {
    const empty = document.createElement("p");
    empty.className = "book-empty";
    empty.textContent = "这个科目还没有错题。";
    bookList.append(empty);
  }
  entries.forEach((entry, index) => {
    const button = document.createElement("button");
    button.className = "book-question-row";
    const text = `[${entry.type === "multiple" ? "多选题" : "单选题"}] ${entry.prompt}`;
    button.textContent = text;
    button.title = text;
    button.addEventListener("click", () => {
      bookView.listScroll = bookList.scrollTop;
      bookView.selectedIndex = index;
      showBookQuestion(entry);
    });
    bookList.append(button);
  });
  bookList.scrollTop = bookView.listScroll;
  if (restoreFocus) bookList.children[bookView.selectedIndex]?.focus({ preventScroll: true });
}

function showBookQuestion(entry) {
  document.querySelector("#book-list-view").hidden = true;
  document.querySelector("#book-detail-view").hidden = false;
  document.querySelector("#book-back-list").hidden = false;
  document.querySelector("#book-detail-meta").textContent = `${entry.subject} · ${entry.type === "multiple" ? "多选题" : "单选题"}${entry.id ? ` · ${entry.id}` : ""}`;
  const title = document.querySelector("#book-question-title");
  title.textContent = entry.prompt;
  const images = entry.images || (entry.image ? [entry.image] : []);
  const imageGroup = document.querySelector("#book-question-images");
  imageGroup.replaceChildren();
  images.forEach((source, index) => {
    const image = document.createElement("img");
    image.className = "book-question-image";
    image.src = source;
    image.alt = images.length > 1 ? `题目配图 ${index + 1}` : "题目配图";
    imageGroup.append(image);
  });
  imageGroup.hidden = !images.length;
  const options = document.querySelector("#book-detail-options");
  options.replaceChildren();
  entry.options.forEach((text, index) => {
    const item = document.createElement("li");
    const correct = entry.answers.includes(index);
    const selected = entry.selected.includes(index);
    item.className = correct ? "book-correct" : selected ? "book-incorrect" : "";
    const circle = document.createElement("span");
    circle.className = "book-option-circle";
    circle.textContent = String.fromCharCode(65 + index);
    const content = document.createElement("span");
    content.textContent = text;
    const mark = document.createElement("small");
    mark.textContent = correct ? (selected ? "✓ 正确答案 · 你已选" : "✓ 正确答案 · 你未选") : selected ? "× 你选错了" : "";
    item.append(circle, content, mark);
    options.append(item);
  });
  const letters = values => values.map(index => String.fromCharCode(65 + index)).join("、") || "未作答";
  document.querySelector("#book-answer-summary").textContent = `你的答案：${letters(entry.selected)}　正确答案：${letters(entry.answers)}`;
  document.querySelector("#book-explanation").textContent = entry.explanation || "这道题暂未提供解析。";
  document.querySelector("#book-detail-question").scrollTop = 0;
  document.querySelector("#book-analysis").scrollTop = 0;
  title.focus({ preventScroll: true });
}

document.querySelector("#book-back-list").addEventListener("click", () => showBookList(true));
document.querySelector("#book-home").addEventListener("click", () => {
  bookPage.hidden = true;
  document.querySelector("#book-storage-note").hidden = true;
  document.querySelector(".game").hidden = false;
  document.querySelector('[data-mark="c"]').focus({ preventScroll: true });
});
