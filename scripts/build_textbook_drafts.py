"""Rebuild the reviewed textbook drafts and their chapter index."""

import collections
import importlib
import json

from textbook_bank import CHAPTERS, NOTES, OUTPUT, validate_complete


def rebuild():
    first = importlib.import_module("textbook_chapters_01_02")
    first.chapter01()
    first.chapter02()

    for number in (*range(3, 13), *range(23, 27)):
        importlib.import_module(f"textbook_chapter_{number:02d}").build()

    for module_name, start, end in (
        ("textbook_chapters_13_26", 13, 22),
        ("textbook_chapters_27_37", 27, 37),
        ("textbook_chapters_38_44", 38, 42),
        ("textbook_chapters_43_44", 43, 44),
    ):
        module = importlib.import_module(module_name)
        for number in range(start, end + 1):
            getattr(module, f"chapter{number}")()

    validate_complete()
    seen_prompts = set()
    totals = collections.Counter()
    level_totals = collections.Counter()
    rows = []
    for number, (title, start) in enumerate(CHAPTERS, 1):
        stem = f"{number:02d}-{title}"
        questions = json.loads((OUTPUT / f"{stem}.json").read_text())
        prompts = {q["prompt"] for q in questions}
        assert not prompts & seen_prompts, (stem, prompts & seen_prompts)
        seen_prompts |= prompts
        counts = collections.Counter(q["type"] for q in questions)
        levels = collections.Counter(q["difficulty"] for q in questions)
        totals.update(counts)
        level_totals.update(levels)
        end = CHAPTERS[number][1] - 1 if number < 44 else 840
        rows.append(
            f"| {number} | [{title}](../../../data/textbook-drafts/yang-rongwu-4e/{stem}.json) "
            f"| [{start}–{end}]({stem}.md) | {len(questions)} | "
            f"{counts['single']}/{counts['multiple']}/{counts['fill']} | "
            f"{levels['基础']}/{levels['进阶']} | [审核](audit/{number:02d}.md) |"
        )

    lines = [
        "# 逐章题库索引", "",
        "参考杨荣武《生物化学原理》第四版；书页为教材印刷页码。",
        "每章 JSON 为待审草稿，知识笔记和逐节审核记录单独存放；题库尚未接入游戏。", "",
        f"合计 {sum(totals.values())} 题：单选 {totals['single']}、多选 {totals['multiple']}、填空 {totals['fill']}；"
        f"基础 {level_totals['基础']}、进阶 {level_totals['进阶']}。", "",
        "| 章 | JSON题库 | 书页／知识笔记 | 题数 | 单选／多选／填空 | 基础／进阶 | 核查 |",
        "| --- | --- | --- | ---: | ---: | ---: | --- |",
        *rows, "",
    ]
    (NOTES / "INDEX.md").write_text("\n".join(lines), encoding="utf-8")
    return totals


if __name__ == "__main__":
    print(rebuild())
