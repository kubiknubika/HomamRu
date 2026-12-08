/** Необязательная иллюстрация навыка, без файла строка остаётся текстовой. */
declare const SKILL_PICTURES: readonly string[];

export function skillIcon(
  id: string,
  available: readonly string[] = typeof SKILL_PICTURES === "undefined" ? [] : SKILL_PICTURES,
): string | undefined {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || !available.includes(id)) return undefined;
  return `${import.meta.env.BASE_URL}assets/ui/skill-${id}.png`;
}

export function SkillIcon({ id, name }: { readonly id: string; readonly name: string }) {
  const image = skillIcon(id);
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
