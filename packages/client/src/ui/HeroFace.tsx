import { heroPortrait } from "./heroPortrait.ts";

/** Портрет декоративный: имя героя всегда остаётся видимым текстом. */
export function HeroFace({
  kind,
  name,
  className = "",
}: {
  readonly kind: string;
  readonly name: string;
  readonly className?: string;
}) {
  const portrait = heroPortrait(kind);
  return (
    <div className={`hero-portrait ${className}`.trim()} aria-hidden="true">
      {name.slice(0, 1)}
      {portrait !== undefined && (
        <img
          src={portrait}
          alt=""
          onError={(event) => {
            event.currentTarget.hidden = true;
          }}
        />
      )}
    </div>
  );
}
