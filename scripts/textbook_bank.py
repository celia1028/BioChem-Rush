"""Author and validate a standalone textbook draft; it is not loaded by the game."""
import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "data/textbook-drafts/yang-rongwu-4e"
NOTES = ROOT / "docs/textbook/yang-rongwu-4e"
FIELDS = {"type", "prompt", "options", "answers", "explanation", "difficulty"}
CHAPTERS = [
    ("绪论", 4), ("氨基酸", 8), ("蛋白质的结构", 19),
    ("蛋白质的功能", 57), ("蛋白质的性质及研究方法", 80),
    ("核苷酸", 103), ("核酸的结构与功能", 114),
    ("核酸的性质及研究方法", 144), ("酶学概论", 159),
    ("酶动力学", 168), ("酶的催化机制", 190), ("核酶", 209),
    ("酶活性的调节", 220), ("维生素与辅酶", 234),
    ("酶的应用及研究方法", 248), ("糖类", 257), ("脂质", 275),
    ("激素", 290), ("代谢总论", 318), ("生物能学", 327),
    ("生物氧化", 334), ("生物大分子的消化和吸收", 359),
    ("糖酵解", 367), ("三羧酸循环", 393), ("戊糖磷酸途径", 409),
    ("糖异生", 419), ("光合作用", 429), ("糖原代谢", 446),
    ("脂肪、磷脂和糖脂的代谢", 459), ("脂肪酸代谢", 471),
    ("胆固醇代谢", 489), ("氨基酸代谢", 503), ("核苷酸代谢", 516),
    ("代谢的整合", 536), ("DNA复制", 554),
    ("DNA的损伤、修复和突变", 583), ("DNA重组", 609),
    ("DNA转录", 626), ("转录后加工", 655), ("RNA复制", 679),
    ("mRNA翻译", 691), ("翻译后加工", 726),
    ("基因表达调控", 746), ("分子生物学技术", 797),
]


class Chapter:
    def __init__(self, number):
        self.number = number
        self.title, self.start = CHAPTERS[number - 1]
        self.end = CHAPTERS[number][1] - 1 if number < 44 else 840
        self.questions = []
        self.section = ""
        self.notes = {}

    def at(self, section):
        self.section = section
        self.notes.setdefault(section, [])
        return self

    def note(self, text):
        self.notes[self.section].append(text)

    def add(self, kind, prompt, options, answers, explanation, difficulty):
        self.questions.append(dict(type=kind, prompt=prompt, options=options,
                                   answers=answers, explanation=explanation,
                                   difficulty=difficulty))

    def choice(self, prompt, correct, wrong, explanation, difficulty="基础"):
        """Correct and wrong options are explicit; rotate deterministically."""
        assert correct and wrong
        # Vary positive/negative recognition without introducing new assertions.
        # Only rewrite the exact, unambiguous standard stem.
        negative_stems = {
            "下列哪些说法正确": "下列哪一说法错误",
            "说法哪些正确": "哪一说法错误",
            "哪些陈述正确": "哪一陈述错误",
            "哪些说法正确": "哪一说法错误",
            "哪些配对正确": "哪一配对错误",
            "哪些描述正确": "哪一描述错误",
            "哪些结论正确": "哪一结论错误",
            "正确的有哪些": "错误的是",
            "哪些正确": "哪一项错误",
        }
        matched = next((s for s in negative_stems if s in prompt), None)
        if (len(correct) >= 3 and len(wrong) == 1 and matched
                and int(hashlib.sha256(prompt.encode()).hexdigest()[:8], 16) % 3 == 0):
            prompt = prompt.replace(matched, negative_stems[matched])
            correct, wrong = wrong, correct
        options = list(correct) + list(wrong)
        assert len(options) == len(set(options))
        offset = int(hashlib.sha256(prompt.encode()).hexdigest()[:8], 16) % len(options)
        options = options[offset:] + options[:offset]
        answers = sorted(options.index(x) for x in correct)
        kind = "single" if len(correct) == 1 else "multiple"
        if kind == "multiple" and "多选" not in prompt:
            prompt = "【多选】" + prompt
        self.add(kind, prompt, options, answers, explanation, difficulty)
        self.note(explanation)

    def fill(self, prompt, answers, explanation, difficulty="基础"):
        groups = [[a] if isinstance(a, str) else list(a) for a in answers]
        assert prompt.count("____") == len(groups), prompt
        self.add("fill", prompt, [], groups, explanation, difficulty)
        self.note(explanation)

    def save(self):
        OUTPUT.mkdir(parents=True, exist_ok=True)
        NOTES.mkdir(parents=True, exist_ok=True)
        name = f"{self.number:02d}-{self.title}"
        (OUTPUT / f"{name}.json").write_text(
            json.dumps(self.questions, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        lines = [f"# 第{self.number}章 {self.title}", "",
                 f"参考书页：{self.start}–{self.end}；PDF 页码通常为书页 + 27。", "",
                 "以下为经过整理的考查知识笔记；科学故事及故事性专栏不列入出题范围。", ""]
        for section, facts in self.notes.items():
            lines += [f"## {section}", ""]
            lines += ["- " + fact for fact in dict.fromkeys(facts)]
            lines += [""]
        (NOTES / f"{name}.md").write_text("\n".join(lines), encoding="utf-8")


def validate():
    summary = []
    for path in sorted(OUTPUT.glob("[0-9][0-9]-*.json")):
        questions = json.loads(path.read_text())
        number = int(path.name[:2])
        assert 1 <= number <= len(CHAPTERS)
        assert path.name == f"{number:02d}-{CHAPTERS[number - 1][0]}.json"
        assert isinstance(questions, list) and questions
        prompts = set()
        counts = {}
        for q in questions:
            assert set(q) == FIELDS, path
            assert q["difficulty"] in ["基础", "进阶"]
            assert isinstance(q["prompt"], str) and isinstance(q["explanation"], str)
            assert q["prompt"] not in prompts, (path, q["prompt"])
            prompts.add(q["prompt"])
            assert q["prompt"] and q["explanation"]
            counts[q["type"]] = counts.get(q["type"], 0) + 1
            if q["type"] in ["single", "multiple"]:
                assert isinstance(q["options"], list)
                assert len(q["options"]) >= 3
                assert all(isinstance(s, str) and s for s in q["options"])
                assert len(set(q["options"])) == len(q["options"])
                assert isinstance(q["answers"], list)
                assert q["answers"] == sorted(set(q["answers"]))
                assert all(type(a) is int and 0 <= a < len(q["options"]) for a in q["answers"])
                assert 1 <= len(q["answers"]) < len(q["options"])
                assert (len(q["answers"]) == 1) == (q["type"] == "single")
                assert (q["type"] == "multiple") == q["prompt"].startswith("【多选】")
            else:
                assert q["type"] == "fill" and q["options"] == []
                assert isinstance(q["answers"], list)
                assert q["prompt"].count("____") == len(q["answers"])
                assert all(a and all(isinstance(s, str) and s for s in a) for a in q["answers"])
        assert counts.get("fill") and counts.get("single", 0) + counts.get("multiple", 0)
        assert {q["difficulty"] for q in questions} == {"基础", "进阶"}
        summary.append((path.name, len(questions), counts))
    return summary


def validate_complete():
    summary = validate()
    assert len(summary) == len(CHAPTERS), (len(summary), len(CHAPTERS))
    for number, (title, _) in enumerate(CHAPTERS, 1):
        assert (NOTES / f"{number:02d}-{title}.md").is_file()
        assert (NOTES / "audit" / f"{number:02d}.md").is_file()
    return summary


if __name__ == "__main__":
    for item in (validate_complete() if "--complete" in sys.argv[1:] else validate()):
        print(*item)
