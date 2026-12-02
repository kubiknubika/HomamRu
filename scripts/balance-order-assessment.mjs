// Раздельные сторожа перекоса стороны и очереди; исходы одного сида не независимы.
export function controlImbalance(wins) {
  return Math.max(...wins) * 100 > (wins[0] + wins[1]) * 60;
}

export function assessBalance(sideWins, firstWinsByStartingSide, symmetryProblems) {
  const total = sideWins[0] + sideWins[1];
  const casesPerSide = total / 2;
  const sideImbalance = Math.max(...sideWins) * 100 > total * 60;
  const firstWinDifference =
    Math.abs(firstWinsByStartingSide[0] - firstWinsByStartingSide[1]) * 100 > casesPerSide * 20;
  const firstWins = firstWinsByStartingSide[0] + firstWinsByStartingSide[1];
  const turnWins = [firstWins, total - firstWins];
  const turnImbalance = Math.max(...turnWins) * 100 > total * 60;
  return {
    symmetryProblems,
    sideWins,
    firstWinsByStartingSide,
    casesPerSide,
    turnWins,
    maxSidePercent: 60,
    maxFirstWinDifferencePercent: 20,
    maxTurnPercent: 60,
    sideImbalance,
    firstWinDifference,
    turnImbalance,
    imbalance: sideImbalance || firstWinDifference,
  };
}
