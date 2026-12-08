/** Переходы только к существующим кругам, без фильтрации самих заклинаний. */
export function CircleNavigation({
  levels,
  label,
  onChoose,
  onBook,
}: {
  readonly levels: readonly number[];
  readonly label: string;
  readonly onChoose: (level: number) => void;
  readonly onBook?: () => void;
}) {
  if (levels.length < 2 && onBook === undefined) return null;
  return (
    <nav className="circle-navigation" aria-label={label}>
      {levels.map((level) => (
        <button
          key={level}
          type="button"
          className="circle-nav-button"
          onClick={() => onChoose(level)}
        >
          {level}-й круг
        </button>
      ))}
      {onBook !== undefined && (
        <button type="button" className="circle-nav-button" onClick={onBook}>
          Книга
        </button>
      )}
    </nav>
  );
}
