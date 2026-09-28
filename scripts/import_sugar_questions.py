"""Extract playable carbohydrate questions from the user's annotated Markdown.

Usage: python3 scripts/import_sugar_questions.py '/path/to/糖类题目整理.md'
Existing IDs follow the prompt and options when the source is imported again.
"""
import argparse
import json
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'data/questions/糖类.json'
ASSETS = ROOT / 'assets/questions/sugar'
HEADING = re.compile(r'^### (\d+)\. 【(单选题|多选题)】\s*$', re.M)
OPTION = re.compile(r'^([A-E])\. (.+)$')
IMAGE = re.compile(r'^!\[[^]]*\]\(([^)]+)\)$')
ANSWER = re.compile(r'^\*\*答案：([A-E、]+)。\*\*$')


def parse(source: Path):
    text = source.read_text(encoding='utf-8')
    matches = list(HEADING.finditer(text))
    existing = json.loads(OUTPUT.read_text(encoding='utf-8')) if OUTPUT.exists() else []
    known = {(q['prompt'], tuple(q['options'])): q['id'] for q in existing}
    next_id = max([int(q['id'].split('-')[-1]) for q in existing] or [0]) + 1
    questions = []
    fingerprints = set()
    image_copies = []
    for index, match in enumerate(matches):
        original_number, label = match.groups()
        block = text[match.end():matches[index + 1].start() if index + 1 < len(matches) else len(text)]
        block = block.split('\n## ', 1)[0]
        lines = [line.strip() for line in block.splitlines() if line.strip()]
        options = []
        answer_letters = None
        explanation_parts = []
        prompt = None
        image = None
        in_explanation = False
        for line in lines:
            option = OPTION.fullmatch(line)
            image_match = IMAGE.fullmatch(line)
            answer = ANSWER.fullmatch(line)
            if line.startswith('来源：') or line.startswith('本节') or line.startswith('**原图校注：'):
                continue
            if image_match:
                if image is not None:
                    raise ValueError(f'{original_number}: multiple images are unsupported')
                original_image = source.parent / image_match.group(1)
                if not original_image.is_file():
                    raise FileNotFoundError(original_image)
                image = f'assets/questions/sugar/{original_image.name}'
                image_copies.append((original_image, ASSETS / original_image.name))
            elif option:
                options.append((option.group(1), option.group(2)))
            elif answer:
                answer_letters = answer.group(1).split('、')
            elif line.startswith('**解析：**'):
                in_explanation = True
                explanation_parts.append(line.removeprefix('**解析：**'))
            elif line == '**原答案及解析：**':
                in_explanation = True
            elif re.match(r'^[A-D]：', line) and in_explanation:
                explanation_parts.append(line)
            elif not in_explanation:
                if prompt is not None:
                    raise ValueError(f'{original_number}: unexpected extra prompt line: {line}')
                prompt = line
            else:
                raise ValueError(f'{original_number}: unexpected explanation line: {line}')
        letters = [letter for letter, _ in options]
        if not prompt or not answer_letters or len(options) not in (4, 5) or letters != list('ABCDE')[:len(options)]:
            raise ValueError(f'{original_number}: incomplete question or option sequence')
        if any(letter not in letters for letter in answer_letters) or len(answer_letters) != len(set(answer_letters)):
            raise ValueError(f'{original_number}: invalid answer {answer_letters}')
        if (label == '单选题') != (len(answer_letters) == 1):
            raise ValueError(f'{original_number}: choice type does not match answer count')
        explanation = '\n'.join(explanation_parts).strip()
        explanation = re.sub(r'按原答案(?:分类|认为)?[，、]?|原答案认为|原答案为 [A-E]。', '', explanation)
        explanation = explanation.replace('原题所指的是', '这里指的是')
        if not explanation:
            raise ValueError(f'{original_number}: missing explanation')
        option_text = [text for _, text in options]
        fingerprint = (prompt, tuple(option_text))
        if fingerprint in fingerprints:
            raise ValueError(f'{original_number}: duplicate question text and options')
        fingerprints.add(fingerprint)
        id_ = known.get(fingerprint)
        if id_ is None:
            id_ = f'sugar-{next_id:03d}'
            next_id += 1
        question = {
            'id': id_, 'subject': '糖类', 'type': 'single' if label == '单选题' else 'multiple',
            'prompt': prompt, 'options': option_text,
            'answers': [letters.index(letter) for letter in answer_letters],
            'explanation': explanation
        }
        if image:
            question['image'] = image
        questions.append(question)
    if len(matches) != 57 or len(questions) != 57 or len({q['id'] for q in questions}) != len(questions):
        raise ValueError(f'expected 57 uniquely identified questions, found {len(questions)}')
    return questions, image_copies


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    args = parser.parse_args()
    questions, image_copies = parse(args.source)
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    ASSETS.mkdir(parents=True, exist_ok=True)
    for source, destination in image_copies:
        shutil.copyfile(source, destination)
    OUTPUT.write_text(json.dumps(questions, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'Imported {len(questions)} questions, {len(image_copies)} images to {OUTPUT.relative_to(ROOT)}')


if __name__ == '__main__':
    main()
