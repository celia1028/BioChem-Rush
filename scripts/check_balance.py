"""Verify every prepaid day and trial in the 14-round reference campaign."""

import json
import math
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONFIG = json.loads((ROOT / "data/balance-v1.json").read_text())
CAMPAIGN = json.loads((ROOT / "data/reference-campaign.json").read_text())


def affordable(resources, cost):
    return all(resources.get(name, 0) >= amount for name, amount in cost.items())


def spend(resources, cost):
    assert affordable(resources, cost), (resources, cost)
    for name, amount in cost.items():
        resources[name] -= amount


def play_day(resources, day):
    assert len(day) == CONFIG["modules_per_day"]
    cost = Counter()
    for code in day:
        cost.update(CONFIG["modules"][code]["cost"])
    spend(resources, cost)
    for code in day:
        for name, amount in CONFIG["modules"][code]["reward"].items():
            resources[name] += amount


def play_trial(resources, passed):
    cost = CONFIG["trial"]["cost"]
    spend(resources, cost)
    if not passed:
        for name, amount in cost.items():
            refund = math.floor(amount * CONFIG["trial"]["failure_refund_percent"] / 100)
            resources[name] += refund


def main():
    rounds = CONFIG["trial"]["max_level"] - 1
    assert rounds == 14
    assert len(CAMPAIGN) == rounds
    assert CAMPAIGN[0] == CONFIG["example_schedule"]
    assert all(len(week) == CONFIG["days_per_round"] for week in CAMPAIGN)
    assert all(affordable(CONFIG["initial_resources"], module["cost"])
               for module in CONFIG["modules"].values())
    assert CONFIG["trial"]["failure_refund_rounding"] == "floor"
    assert "脂代谢酶系" not in CONFIG["trial"]["cost"]

    totals = Counter(code for week in CAMPAIGN for day in week for code in day)
    assert sum(totals.values()) == rounds * CONFIG["days_per_round"] * CONFIG["modules_per_day"] == 392
    assert totals == {"1A": 61, "1C": 58, "1D": 59, "2A": 61,
                      "2B": 75, "2C": 18, "2D": 60}
    ordinary_draws = sum(totals[code] * module["questions"] for code, module in CONFIG["modules"].items())
    assert ordinary_draws == 1177
    resources = CONFIG["initial_resources"].copy()
    checkpoints = []
    for index, week in enumerate(CAMPAIGN, start=1):
        for day in week:
            play_day(resources, day)
        before = resources.copy()
        play_trial(resources, passed=True)
        checkpoints.append({"round": index, "before_trial_ATP": before["ATP"], "after_trial_ATP": resources["ATP"]})
        assert all(value >= 0 for value in resources.values())

    # A failed trial returns half the reserved cost, rounded down per resource.
    first_week = CONFIG["initial_resources"].copy()
    for day in CAMPAIGN[0]:
        play_day(first_week, day)
    before_failure = first_week.copy()
    play_trial(first_week, passed=False)
    for name, value in before_failure.items():
        fee = CONFIG["trial"]["cost"].get(name, 0)
        refund = math.floor(fee * CONFIG["trial"]["failure_refund_percent"] / 100)
        assert first_week[name] == value - fee + refund

    print(json.dumps({
        "rounds": rounds,
        "level_reached": 1 + rounds,
        "module_selections": sum(totals.values()),
        "module_counts": dict(sorted(totals.items())),
        "trial_checkpoints": checkpoints,
        "ending_resources": resources,
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
