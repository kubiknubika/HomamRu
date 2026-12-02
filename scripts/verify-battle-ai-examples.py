#!/usr/bin/env python3
"""Независимая проверка примеров оценки в 15-battle-ai.md, без кода игры."""
from fractions import Fraction

# база, атака, защита, половинные штрафы, заклинания, навыки, здоровье или None, ответ
examples = [
    (100, 5, 5, 1, 75, 100, None, 37),
    (100, 5, 5, 1, 100, 100, None, 50),
    (40, 7, 5, 0, 85, 100, None, 37),
    (40, 7, 5, 0, 100, 100, None, 44),
    (160, 5, 10, 1, 100, 100, None, 70),
    (160, 5, 5, 1, 100, 100, 24, 48),
    (100, 5, 10, 1, 100, 130, None, 56),
    (100, 5, 10, 1, 100, 70, None, 30),
    (100, 5, 5, 1, 100, 70, 18, 35),
    (5, 5, 33, 1, 75, 100, None, 1),
    (5, 5, 33, 1, 100, 100, None, 1),
]
for base, attack, defense, halvings, spell, skill, health, expected in examples:
    attack_factor = 1 + Fraction(min(max(attack - defense, 0), 60), 20)
    defense_factor = 1 - Fraction(min(max(defense - attack, 0), 28), 40)
    raw = base * attack_factor * defense_factor * Fraction(spell, 100) * Fraction(skill, 100) / (2 ** halvings)
    actual = max(1, raw.numerator // raw.denominator)
    if health is not None:
        actual = min(actual, 2 * health)
    assert actual == expected, (actual, expected)
print(f"Проверено примеров: {len(examples)}")
