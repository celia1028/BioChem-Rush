/* Question subjects are independent from the daily schedule modules. */
(function (root) {
  "use strict";
  const subjects = ["糖类", "脂质与生物膜", "蛋白质", "核酸", "维生素", "酶", "生物能学与生物氧化", "糖代谢", "脂代谢", "蛋白质降解和氨基酸代谢", "核酸降解和核苷酸代谢", "物质代谢的相互联系和调节控制", "DNA生物合成", "RNA生物合成", "蛋白质生物合成", "基因表达的调节控制", "现代生物技术"];
  const scheduleSubjects = {
    "1A": [subjects[0]], "1B": [subjects[1]], "1C": [subjects[2], subjects[9]],
    "1D": [subjects[3], subjects[10]], "2A": [subjects[7], subjects[6]], "2B": [subjects[8]],
    "2C": [subjects[4]], "2D": [subjects[5], subjects[11]],
    DNA: [subjects[12]], RNA: [subjects[13]], PRO: [subjects[14]], REG: [subjects[15], subjects[16]]
  };
  function subjectFor(question, moduleCode, index = 0) {
    if (subjects.includes(question.subject)) return question.subject;
    const candidates = scheduleSubjects[moduleCode] || [];
    // Only test questions may rotate through a schedule's subjects. Real questions
    // in a combined module must carry their own subject; never guess from text.
    if (question.placeholder && candidates.length) return candidates[index % candidates.length];
    return candidates.length === 1 && !question.subject ? candidates[0] : "待分类";
  }
  function normalize(entry) {
    const placeholderIndex = /^arithmetic-(\d+)$/.exec(entry.id || "");
    const index = placeholderIndex ? (Number(placeholderIndex[1]) - 1) % 5 : 0;
    return { ...entry, subject: subjectFor(entry, entry.module, index) };
  }
  const api = { subjects, scheduleSubjects, subjectFor, normalize };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.WrongbookData = api;
})(typeof window !== "undefined" ? window : globalThis);
