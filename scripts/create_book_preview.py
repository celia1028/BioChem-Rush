"""Generate a wrongbook layout fixture from official questions, isolated from saved records."""
from pathlib import Path

root = Path(__file__).resolve().parents[1]
html = (root / 'index.html').read_text().replace('<head>', '<head>\n<base href="../">\n<script>window.BIOCHEM_PREVIEW = true;</script>', 1)
fixture = '''<script>
window.addEventListener("DOMContentLoaded", () => {
  const bank = window.BIOCHEM_QUESTION_BANK;
  wrongbook = WrongbookData.subjects.map(subject => ({
    ...bank[subject][0], selected: [0], module: "1A", day: 7
  }));
  for (let index = 1; index <= 22; index++) wrongbook.push({
    ...bank["糖类"][index], selected: [0], module: "1A", day: 7
  });
  wrongbook.push({ ...bank["酶"].find(question => question.id === "enzyme-099"),
    selected: [4], module: "2D", day: 7 });
  document.querySelector('.page-caption').textContent = "错题本布局测试 · 与正式错题记录隔离";
  openWrongbook();
});
</script>'''
(root / 'dev').mkdir(exist_ok=True)
(root / 'dev/book-preview.html').write_text(html.replace('</body>', fixture + '</body>'))
print('Generated dev/book-preview.html')
