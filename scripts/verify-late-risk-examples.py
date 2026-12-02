"""Независимая проверка таблицы примеров риска из механики 42."""
from fractions import Fraction

cases = [
    (7, 99, 100, True),
    (8, 99, 100, False),
    (1, 98, 100, False),
    (1, 99, 100, True),
    (1, 100, 100, True),
    (1, 99, 110, False),
]
for days, attacker, defender, expected in cases:
    ratio = Fraction(attacker, defender)
    actual = ratio >= 1 or (days <= 7 and ratio >= Fraction(99, 100))
    assert actual == expected, (days, attacker, defender, actual, expected)
print(f"Проверено примеров: {len(cases)}")
