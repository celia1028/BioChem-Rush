"""Generate an isolated trial preview without answering seven days first."""
from pathlib import Path
import argparse

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--scenario", choices=["challenge", "round-end", "insufficient"], default="challenge")
scenario = parser.parse_args().scenario

root = Path(__file__).resolve().parents[1]
html = (root / "index.html").read_text()
html = html.replace('<head>', '<head>\n  <base href="../">\n  <script>window.BIOCHEM_PREVIEW = true;</script>', 1)
fixture = '''<script>
window.addEventListener("DOMContentLoaded", () => {
  state.resources = Object.fromEntries(Object.entries(balance.initial_resources).map(([name, amount]) => [name, amount + (balance.trial.cost[name] || 0)]));
  state.dayRemaining = 0;
  state.quiz = null;
  state.selected = [];
  document.querySelector(".page-caption").textContent = "试炼测试预览 · 独立测试物资与错题记录";
  startChallenge();
});
</script>
'''
html = html.replace('</body>', fixture + '</body>')
if scenario != "challenge":
    html = html.replace('state.dayRemaining = 0;', 'state.dayRemaining = 1;')
    html = html.replace('state.selected = [];', 'state.selected = ["1C", "1C", "1C", "1C"];')
    html = html.replace('  startChallenge();', '  startQuiz();')
    if scenario == "insufficient":
        html = html.replace('amount + (balance.trial.cost[name] || 0)', 'amount')
(root / "dev").mkdir(exist_ok=True)
output = root / f"dev/{scenario}-preview.html"
output.write_text(html)
print(f"Generated {output.relative_to(root)}")
