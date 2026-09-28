"""Generate a wrongbook layout fixture with isolated test records."""
from pathlib import Path
root = Path(__file__).resolve().parents[1]
html = (root / 'index.html').read_text().replace('<head>', '<head>\n<base href="../">\n<script>window.BIOCHEM_PREVIEW = true;</script>', 1)
fixture = '''<script>
window.addEventListener("DOMContentLoaded", () => {
  wrongbook = WrongbookData.subjects.map((subject, index) => ({
    ...BIOCHEM_QUESTIONS[index % 20], subject, selected: [3], module: "1A", day: 7
  }));
  for (let index = 0; index < 22; index++) wrongbook.push({
    ...BIOCHEM_QUESTIONS[index % 20], subject: "糖类", selected: [2], module: "1A", day: 7
  });
  wrongbook.push({ ...BIOCHEM_QUESTIONS[2], subject: "糖类", selected: [0, 2], module: "1A", day: 7,
    prompt: "长题干布局测试：请仔细阅读题目，选出所有结果等于 12 的算式。本条用于检查列表是否始终只显示一行，并在进入详情后完整显示题干。",
    explanation: "A：3 × 4 = 12；B：6 + 6 = 12；C：18 − 5 = 13；D：24 ÷ 2 = 12。因此选 A、B、D。\\n" + "长解析布局测试：这段文字用于检查底部解析区域可独立滚动。".repeat(30)
  });
  document.querySelector('.page-caption').textContent = "错题本布局测试 · 与正式错题记录隔离";
  openWrongbook();
});
</script>'''
(root / 'dev').mkdir(exist_ok=True)
(root / 'dev/book-preview.html').write_text(html.replace('</body>', fixture + '</body>'))
print('Generated dev/book-preview.html')
