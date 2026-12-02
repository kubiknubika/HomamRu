# Подробный повтор крайних групп новых исходов по сроку.
# python3 scripts/multiplayer-home-late-sample.py 1 5
import json
import subprocess
import sys

if len(sys.argv) != 3:
    raise SystemExit("Укажите первый и последний сид включительно.")
lo, hi = map(int, sys.argv[1:])
if not 1 <= lo <= hi <= 20:
    raise SystemExit("В сохранённой серии есть только сиды 1–20.")
with open("docs/analysis/four-outposts-home-traces.json", encoding="utf8") as source:
    batches = json.load(source)
games = [
    game
    for batch in batches
    for game in batch["games"]
    if lo <= game["seed"] <= hi
    and not game["original"]["result"]["byTime"]
    and game["alternative"]["result"]["byTime"]
    and game["alternative"]["lateBattles"] in (0, 36)
]
results = []
for game in games:
    process = subprocess.run(
        [
            "node",
            "scripts/multiplayer-home-late-replay.mjs",
            "four-outposts",
            str(game["seed"]),
            ",".join(map(str, game["order"])),
            "85",
        ],
        capture_output=True,
        text=True,
        check=True,
    )
    if process.stderr:
        raise ValueError(process.stderr)
    result = json.loads(process.stdout)
    if (
        len(result["battles"]) != game["alternative"]["lateBattles"]
        or len(result["captures"]) != game["alternative"]["lateCaptures"]
        or result["result"] != game["alternative"]["result"]
    ):
        raise ValueError("Подробный повтор не совпал с предыдущей трассой")
    results.append(result)
json.dump(results, sys.stdout, separators=(",", ":"))
print()
