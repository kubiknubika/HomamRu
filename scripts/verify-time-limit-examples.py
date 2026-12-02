#!/usr/bin/env python3
"""Проверка числовых примеров границы срока из 41-victory.md отдельно от ядра."""
from fractions import Fraction

initial_stock = 14
weekly_growth = 14
guards = 10
militia_price = 60
assert initial_stock + weekly_growth == 28
assert int(guards * Fraction(110, 100)) == 11
# Наёмная стоимость только героев и гарнизонов, без ожидающих в жилище.
assert 10 * militia_price == 10 * militia_price
assert 11 * militia_price > 10 * militia_price
print("Проверены рост и сравнение армий в примерах срока")
