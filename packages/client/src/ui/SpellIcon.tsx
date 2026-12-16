/** Необязательная иллюстрация заклинания, без файла строка остаётся текстовой. */
declare const SPELL_PICTURES: readonly string[];

export function spellIcon(
  id: string,
  available: readonly string[] = typeof SPELL_PICTURES === "undefined" ? [] : SPELL_PICTURES,
): string | undefined {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || !available.includes(id)) return undefined;
  return `${import.meta.env.BASE_URL}assets/ui/spell-${id}.png`;
}

export function SpellIcon({ id, name }: { readonly id: string; readonly name: string }) {
  const image = spellIcon(id);
  if (image === undefined) return null;
  return (
    <span className="spell-icon" aria-hidden="true">
      {name.slice(0, 1)}
      <img
        src={image}
        alt=""
        onError={(event) => {
          event.currentTarget.hidden = true;
        }}
      />
    </span>
  );
}
