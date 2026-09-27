"""Replay the proposed economy; run with python3 scripts/check_balance.py."""

import json
from collections import Counter
from pathlib import Path


CONFIG = json.loads(
    (Path(__file__).resolve().parents[1] / "data/balance-v1.json").read_text()
)


def affordable(resources, cost):
    return all(resources[name] >= amount for name, amount in cost.items())


def pay(resources, cost):
    assert affordable(resources, cost), (resources, cost)
    for name, amount in cost.items():
        resources[name] -= amount


def play(resources, code):
    module = CONFIG["modules"][code]
    # Check the full entry cost before awarding any completion resources.
    pay(resources, module["cost"])
    for name, amount in module["reward"].items():
        resources[name] += amount


def trial(resources, passed):
    pay(resources, CONFIG["trial"]["cost"])
    if not passed:
        for name, amount in CONFIG["trial"]["cost"].items():
            refund = amount * CONFIG["trial"]["failure_refund_percent"]
            assert refund % 100 == 0, "This configuration requires integer refunds"
            resources[name] += refund // 100


def check_day_budget(resources, day):
    """Reserve all four costs without spending rewards from today's schedule."""
    total = Counter()
    for code in day:
        total.update(CONFIG["modules"][code]["cost"])
    assert affordable(resources, total), ("Day cannot be booked", resources, day, total)


def main():
    initial = CONFIG["initial_resources"]
    schedule = CONFIG["example_schedule"]
    assert len(schedule) == CONFIG["days_per_round"]
    assert all(len(day) == CONFIG["modules_per_day"] for day in schedule)
    assert all(affordable(initial, m["cost"]) for m in CONFIG["modules"].values())
    counts = Counter(code for day in schedule for code in day)
    assert set(counts) == set(CONFIG["modules"])
    resources = initial.copy()
    daily = []
    for index, day in enumerate(schedule):
        check_day_budget(resources, day)
        for code in day:
            play(resources, code)
        daily.append({"day": 7 - index, "ATP": resources["ATP"]})
    before_trial = resources.copy()
    trial(resources, passed=True)
    after_trial = resources.copy()
    delta = {name: resources[name] - initial[name] for name in initial}
    # Nonnegative change in every resource permits the same route indefinitely:
    # costs are fixed, and extra resources cannot disable an action.
    assert all(value >= 0 for value in delta.values())

    for outcome in ("success", "failure", "alternating"):
        resources = initial.copy()
        for round_index in range(100):
            for day in schedule:
                check_day_budget(resources, day)
                for code in day:
                    play(resources, code)
            passed = outcome == "success" or (outcome == "alternating" and round_index % 2 == 0)
            trial(resources, passed)
            assert any(affordable(resources, m["cost"]) for m in CONFIG["modules"].values())

    # One resource-sustainable 23-action subset of the example, before assigning
    # the remaining five actions. These five choices still have resource costs.
    remaining_to_remove = Counter({"1A": 1, "1C": 1, "1D": 1, "2A": 1, "2C": 1})
    core = []
    for code in reversed([code for day in schedule for code in day]):
        if remaining_to_remove[code]:
            remaining_to_remove[code] -= 1
        else:
            core.append(code)
    core.reverse()
    assert len(core) == 23
    resources = initial.copy()
    for code in core:
        play(resources, code)
    trial(resources, passed=True)
    assert all(resources[name] >= initial[name] for name in initial)

    print(json.dumps({
        "daily_ATP": daily,
        "module_counts": dict(sorted(counts.items())),
        "before_trial": before_trial,
        "after_successful_trial": after_trial,
        "per_round_change": delta,
        "verification": "All 8 modules accessible at start; all four costs reserved before each day; 100 rounds each of success, failure, alternating outcomes; sustainable 23-action core."
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
