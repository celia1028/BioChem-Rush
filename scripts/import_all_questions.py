"""Import the user's 17 annotated Markdown question banks into playable JSON.

Run from the repository: python3 scripts/import_all_questions.py /path/to/md题库
Existing IDs stay attached to unchanged prompts and options across reimports.
"""
import argparse
import json
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SUBJECT_SLUGS = {
    '糖类': 'sugar', '脂质与生物膜': 'lipid-membrane', '蛋白质': 'protein',
    '核酸': 'nucleic-acid', '维生素': 'vitamin', '酶': 'enzyme',
    '生物能学与生物氧化': 'bioenergetics', '糖代谢': 'carbohydrate-metabolism',
    '脂代谢': 'lipid-metabolism', '蛋白质降解和氨基酸代谢': 'amino-acid-metabolism',
    '核酸降解和核苷酸代谢': 'nucleotide-metabolism',
    '物质代谢的相互联系和调节控制': 'metabolic-regulation',
    'DNA生物合成': 'dna-synthesis', 'RNA生物合成': 'rna-synthesis',
    '蛋白质生物合成': 'protein-synthesis', '基因表达的调节控制': 'gene-regulation',
    '现代生物技术': 'biotechnology',
}
HEADING = re.compile(r'^###\s+(\d+)[.．]\s*(.*)$', re.M)
OPTION = re.compile(r'^([A-E])[.．]\s*(.+)$')
ANSWER = re.compile(r'^\*\*答案[：:]\s*([A-E、,，\s]+?)[。.]?\*\*$')
IMAGE = re.compile(r'^!\[[^]]*\]\((?:<([^>]+)>|([^)]+))\)$')
META_PREFIXES = ('来源', '答案来源', '答案依据', '题号来源', '本题来源',
                 '**编排说明', '**原图校注', '本组重复', '本节末尾不足',
                 '为凑齐四个选项', '原图第三个选项')


def clean(text):
    if text.startswith('|') and text.endswith('|'):
        cells = [cell.strip() for cell in text.strip('|').split('|')]
        if all(re.fullmatch(r'[-: ]+', cell) for cell in cells):
            return ''
        text = '　｜　'.join(cells)
    text = text.replace('**', '')
    text = text.replace('$', '')
    text = re.sub(r'\\mathrm\{([^{}]*)\}', r'\1', text)
    text = re.sub(r'([_^])\{([^{}]*)\}', r'\1\2', text)
    text = re.sub(r'\[([^]]+)\]\([^)]+\)', r'\1', text)
    return text.strip()


def source_image(source, raw):
    file = Path(raw)
    if not file.is_absolute():
        file = source.parent / file
    if not file.is_file():
        file = source.parent / f'{source.stem}_配图' / Path(raw).name
    if not file.is_file():
        raise FileNotFoundError(f'{source.name}: {raw}')
    return file


def parse(source, subject, slug):
    contents = source.read_text(encoding='utf-8')
    headings = list(HEADING.finditer(contents))
    if not headings:
        raise ValueError(f'{source.name}: no question headings')
    existing_file = ROOT / 'data/questions' / f'{subject}.json'
    existing = json.loads(existing_file.read_text(encoding='utf-8')) if existing_file.exists() else []
    known = {(q['prompt'], tuple(q['options'])): q['id'] for q in existing}
    next_id = max([int(q['id'].rsplit('-', 1)[-1]) for q in existing] or [0]) + 1
    questions = []
    fingerprints = set()
    copies = []
    for index, heading in enumerate(headings):
        number, title = heading.groups()
        location = f'{source.name} #{number}'
        kind = re.search(r'(单选题|多选题)', title)
        if not kind:
            raise ValueError(f'{location}: missing type')
        segment = contents[heading.end():headings[index+1].start() if index+1 < len(headings) else len(contents)]
        segment = segment.split('\n## ', 1)[0]
        lines = [line.strip() for line in segment.splitlines() if line.strip()]
        answer_at = [i for i, line in enumerate(lines) if line.startswith('**答案')]
        if len(answer_at) != 1:
            raise ValueError(f'{location}: expected one answer, found {len(answer_at)}')
        answer = ANSWER.fullmatch(lines[answer_at[0]])
        if not answer:
            raise ValueError(f'{location}: unreadable answer {lines[answer_at[0]]}')
        answer_letters = re.findall(r'[A-E]', answer.group(1))
        before = lines[:answer_at[0]]
        after = lines[answer_at[0]+1:]
        prompt_lines = []
        options = []
        image_paths = []
        for line in before:
            if line.startswith(META_PREFIXES):
                continue
            image = IMAGE.fullmatch(line)
            if image:
                file = source_image(source, image.group(1) or image.group(2))
                destination = ROOT / 'assets/questions' / slug / file.name
                copies.append((file, destination))
                image_paths.append(destination.relative_to(ROOT).as_posix())
                continue
            option = OPTION.fullmatch(line)
            if option:
                options.append((option.group(1), clean(option.group(2))))
            elif options:
                options[-1] = (options[-1][0], options[-1][1] + '\n' + clean(line))
            else:
                cleaned = clean(line)
                if cleaned:
                    prompt_lines.append(cleaned)
        inline = re.match(r'^【(?:单选题|多选题)】\s*(.+)$', title)
        prompt = clean(inline.group(1)) if inline else '\n'.join(prompt_lines).strip()
        if inline and prompt_lines:
            raise ValueError(f'{location}: inline prompt plus extra lines {prompt_lines}')
        letters = [letter for letter, _ in options]
        if not prompt or len(options) not in (2, 4, 5) or letters != list('ABCDE')[:len(options)]:
            raise ValueError(f'{location}: missing prompt or invalid option sequence {letters}, pre={prompt_lines}')
        if not answer_letters or len(set(answer_letters)) != len(answer_letters) or any(x not in letters for x in answer_letters):
            raise ValueError(f'{location}: invalid answers {answer_letters}')
        if (kind.group(1) == '单选题') != (len(answer_letters) == 1):
            raise ValueError(f'{location}: type and answer count differ')
        explanation_lines = []
        for line in after:
            if line.startswith(META_PREFIXES):
                continue
            if line.startswith('**解析：**'):
                line = line.removeprefix('**解析：**')
            elif line == '**原答案及解析：**':
                continue
            elif line.startswith('**原答案及解析：**'):
                line = line.removeprefix('**原答案及解析：**')
            explanation_lines.append(clean(line))
        explanation = '\n'.join(x for x in explanation_lines if x).strip()
        explanation = re.sub(r'按原答案(?:分类|认为)?[，、]?|原答案认为|原答案为 [A-E]。', '', explanation)
        explanation = explanation.replace('原题所指的是', '这里指的是')
        if explanation == '见上一题。':
            if not questions:
                raise ValueError(f'{location}: no previous explanation to resolve')
            explanation = questions[-1]['explanation']
        if '\\begin{array}' in explanation:
            explanation = re.sub(r'\\begin\{array\}.*?\\end\{array\}', 'H₂N—Lys—Lys—Lys—COO⁻（三个 ε-氨基各约有 1/3 呈离子化状态）', explanation, flags=re.S)
        if not explanation:
            raise ValueError(f'{location}: missing explanation')
        fingerprint = (prompt, tuple(text for _, text in options))
        if fingerprint in fingerprints:
            raise ValueError(f'{location}: duplicate prompt and options')
        fingerprints.add(fingerprint)
        question_id = known.get(fingerprint)
        if question_id is None:
            question_id = f'{slug}-{next_id:03d}'
            next_id += 1
        question = {
            'id': question_id, 'subject': subject,
            'type': 'single' if kind.group(1) == '单选题' else 'multiple',
            'prompt': prompt, 'options': [text for _, text in options],
            'answers': [letters.index(letter) for letter in answer_letters],
            'explanation': explanation,
        }
        if len(image_paths) == 1:
            question['image'] = image_paths[0]
        elif image_paths:
            question['images'] = image_paths
        questions.append(question)
    if len({q['id'] for q in questions}) != len(questions):
        raise ValueError(f'{source.name}: duplicate IDs')
    return questions, copies


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source_dir', type=Path)
    parser.add_argument('--check', action='store_true', help='validate without writing')
    args = parser.parse_args()
    results = {}
    images = []
    for subject, slug in SUBJECT_SLUGS.items():
        source = args.source_dir / f'{subject}题目整理.md'
        if not source.is_file():
            raise FileNotFoundError(source)
        results[subject], copies = parse(source, subject, slug)
        images += copies
        print(f'{subject}: {len(results[subject])} questions, {len(copies)} images')
    all_ids = [q['id'] for group in results.values() for q in group]
    if len(all_ids) != len(set(all_ids)):
        raise ValueError('Duplicate IDs across subjects')
    if not args.check:
        folder = ROOT / 'data/questions'
        folder.mkdir(parents=True, exist_ok=True)
        for source, destination in images:
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source, destination)
        for subject, group in results.items():
            (folder / f'{subject}.json').write_text(json.dumps(group, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'Total: {len(all_ids)} unique questions across {len(results)} subjects')


if __name__ == '__main__':
    main()
