"""Check the 7-day, 28-selection economy in data/balance-v1.json."""

import json
from collections import Counter
from pathlib import Path


CONFIG = json.loads((Path(__file__).resolve().parents[1] / "data/balance-v1.json").read_text())
TARGET_COUNTS = Counter({
    "1A": 4, "1B": 3, "1C": 3, "1D": 4,
    "2A": 4, "2B": 3, "2C": 3, "2D": 4,
})


def affordable(resources, cost):
    return all(resources.get(name, 0) >= amount for name, amount in cost.items())


def spend(resources, cost):
    assert affordable(resources, cost), (resources, cost)
    for name, amount in cost.items():
        resources[name] -= amount


def day_cost(day):
    total = Counter()
    for code in day:
        total.update(CONFIG["modules"][code]["cost"])
    return total


def play_day(resources, day):
    # The game reserves all four entry costs before any module reward arrives.
    spend(resources, day_cost(day))
    for code in day:
        for name, amount in CONFIG["modules"][code]["reward"].items():
            resources[name] += amount


def play_trial(resources, passed):
    cost = CONFIG["trial"]["cost"]
    spend(resources, cost)
    if not passed:
        for name, amount in cost.items():
            refund = amount * CONFIG["trial"]["failure_refund_percent"] / 100
            assert refund.is_integer(), (name, refund)
            resources[name] += int(refund)


def main():
    initial = CONFIG["initial_resources"]
    schedule = CONFIG["example_schedule"]
    assert len(schedule) == CONFIG["days_per_round"] == 7
    assert all(len(day) == CONFIG["modules_per_day"] == 4 for day in schedule)
    assert Counter(code for day in schedule for code in day) == TARGET_COUNTS
    assert all(affordable(initial, module["cost"]) for module in CONFIG["modules"].values())
    assert all(name in initial for name in CONFIG["trial"]["cost"])
    assert all(amount % 2 == 0 for amount in CONFIG["trial"]["cost"].values())

    question_counts = [sum(CONFIG["modules"][code]["questions"] for code in day) for day in schedule]
    assert question_counts == [9, 10, 10, 11, 10, 10, 9]
    daily = []
    resources = initial.copy()
    for index, day in enumerate(schedule):
        play_day(resources, day)
        daily.append({"day": 7 - index, "questions": question_counts[index], "ATP": resources["ATP"]})
    before_trial = resources.copy()
    play_trial(resources, passed=True)
    assert resources == initial, (resources, initial)

    # A failed trial returns exactly half of every entry cost, in whole units.
    failed = before_trial.copy()
    play_trial(failed, passed=False)
    assert failed == {name: initial[name] + CONFIG["trial"]["cost"].get(name, 0) // 2 for name in initial}

    # The same seven-day route is affordable throughout a 15-trial campaign.
    for outcome in ("success", "failure", "alternating"):
        resources = initial.copy()
        for round_index in range(15):
            for day in schedule:
                play_day(resources, day)
            play_trial(resources, passed=outcome == "success" or (outcome == "alternating" and round_index % 2 == 0))
            assert all(isinstance(value, int) and value >= 0 for value in resources.values())
        if outcome == "success":
            assert resources == initial

    print(json.dumps({
        "per_round_module_counts": dict(sorted(TARGET_COUNTS.items())),
        "daily": daily,
        "before_trial": before_trial,
        "after_successful_trial": initial,
        "after_failed_trial": failed,
        "verified_rounds": 15,
        "total_module_selections": 15 * CONFIG["days_per_round"] * CONFIG["modules_per_day"],
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
