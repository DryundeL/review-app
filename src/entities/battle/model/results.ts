/**
 * Проценты вариантов, в сумме ровно 100 (метод наибольших остатков).
 * null — результаты скрыты: хотя бы у одного варианта нет votesCount.
 * При нуле голосов у всех 0.
 */
export function battlePercents(
  options: readonly { votesCount?: number }[],
): number[] | null {
  const votes: number[] = [];
  for (const { votesCount } of options) {
    if (votesCount === undefined) return null;
    votes.push(votesCount);
  }
  const total = votes.reduce((sum, count) => sum + count, 0);
  if (total === 0) return votes.map(() => 0);

  const percents = votes.map((count) => Math.floor((count * 100) / total));
  const missing = 100 - percents.reduce((sum, percent) => sum + percent, 0);
  // Сортировка стабильна: при равных остатках добавка достаётся варианту, что стоит раньше.
  votes
    .map((count, index) => ({ index, remainder: (count * 100) % total }))
    .sort((a, b) => b.remainder - a.remainder)
    .slice(0, missing)
    .forEach(({ index }) => {
      percents[index]! += 1;
    });
  return percents;
}

/** Ids of every option with the most votes; empty while votes are hidden or nobody voted. */
export function battleLeaders(
  options: readonly { id: string; votesCount?: number }[],
): string[] {
  if (options.some(({ votesCount }) => votesCount === undefined)) return [];
  const most = Math.max(...options.map(({ votesCount }) => votesCount ?? 0));
  return most > 0
    ? options.filter(({ votesCount }) => votesCount === most).map(({ id }) => id)
    : [];
}
