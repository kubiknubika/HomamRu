#!/usr/bin/env python3
"""Поздние события полных трасс исходов по сроку; JSON читается из stdin."""
import json
import sys


def summarize(data):
    games = data.get("games")
    if not isinstance(games, list) or not games:
        raise ValueError("Нужны непустые трассы партий")
    rows = []
    keys = set()
    for game in games:
        seed, order = game.get("seed"), game.get("order")
        if not isinstance(seed, int) or seed <= 0 or not isinstance(order, list) or sorted(order) != [0, 1, 2, 3]:
            raise ValueError("Некорректная партия")
        key = (seed, tuple(order))
        if key in keys:
            raise ValueError("Повтор партии")
        keys.add(key)
        if game.get("result", {}).get("byTime") is not True or game["result"].get("day") != 121:
            raise ValueError("Нужны партии, завершившиеся по сроку на день 121")
        commands, events, turns = game.get("commands"), game.get("events"), game.get("turns")
        if not all(isinstance(x, list) for x in (commands, events, turns)):
            raise ValueError("Нужны команды, события и срезы")
        if any(a["day"] > b["day"] for a, b in zip(events, events[1:])) or any(
            a["day"] > b["day"] for a, b in zip(turns, turns[1:])
        ):
            raise ValueError("Неверный порядок дней")
        by_day = {turn["day"]: turn for turn in turns if 85 <= turn["day"] <= 120}
        if set(by_day) != set(range(85, 121)):
            raise ValueError("Нет конца каждого дня 85–120")

        def all_home(turn):
            alive = [p["id"] for p in turn["players"] if not p["eliminated"]]
            if not alive:
                raise ValueError("Нет живых игроков")
            return all(
                any(
                    hero["owner"] == owner
                    and any(
                        town["owner"] == owner and town["x"] == hero["x"] and town["y"] == hero["y"]
                        for town in turn["towns"]
                    )
                    for hero in turn["heroes"]
                )
                for owner in alive
            )

        late_events = [e for e in events if 85 <= e["day"] <= 120]
        battle = [e for e in late_events if e["event"]["type"] == "battleStarted"]
        captures = [e for e in late_events if e["event"]["type"] == "townCaptured"]
        hires = [e for e in late_events if e["event"]["type"] == "heroHired"]
        moves = [c for c in commands if 85 <= c["day"] <= 120 and c["onMap"] and c["command"]["type"] == "moveHero"]
        both_days = {e["day"] for e in battle} & {e["day"] for e in hires}
        past_battles = [e["day"] for e in events if e["event"]["type"] == "battleStarted"]
        rows.append({
            "seed": seed,
            "order": order,
            "alive85": sum(not p["eliminated"] for p in by_day[85]["players"]),
            "allAliveHome85": all_home(by_day[85]),
            "allAliveHomeDays": sum(all_home(turn) for turn in by_day.values()),
            "lateBattles": len(battle),
            "lateCaptures": len(captures),
            "lateMoves": len(moves),
            "battleAndHireDays": len(both_days),
            "lastBattleDay": max(past_battles, default=None),
        })
    rows.sort(key=lambda row: (row["seed"], row["order"]))
    return {
        "interval": [85, 120],
        "games": len(rows),
        "alive85": {str(n): sum(row["alive85"] == n for row in rows) for n in (2, 3, 4)},
        "allAliveHome85": sum(row["allAliveHome85"] for row in rows),
        "allAliveHomeAllDays": sum(row["allAliveHomeDays"] == 36 for row in rows),
        "noLateBattle": sum(row["lateBattles"] == 0 for row in rows),
        "noLateCapture": sum(row["lateCaptures"] == 0 for row in rows),
        "noLateMove": sum(row["lateMoves"] == 0 for row in rows),
        "battleAndHireOnAtLeast32Days": sum(row["battleAndHireDays"] >= 32 for row in rows),
        "rows": rows,
    }


if __name__ == "__main__":
    print(json.dumps(summarize(json.load(sys.stdin)), ensure_ascii=False, indent=2))
