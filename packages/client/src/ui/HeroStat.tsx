import type { ReactNode } from "react";

declare const STAT_PICTURES: readonly string[];

export function heroStatIcon(
  id: string,
  available: readonly string[] = typeof STAT_PICTURES === "undefined" ? [] : STAT_PICTURES,
): string | undefined {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || !available.includes(id)) return undefined;
  return `${import.meta.env.BASE_URL}assets/ui/stat-${id}.png`;
}

/** Сам рисунок вынесен для повторного использования в компактных строках. */
export function HeroStatPicture({ id }: { readonly id: string }) {
  const image = heroStatIcon(id);
  if (image === undefined) return null;
  return (
    <img
      className="hero-stat-icon"
      src={image}
      alt=""
      aria-hidden="true"
      onError={(event) => {
        event.currentTarget.hidden = true;
      }}
    />
  );
}

/** Необязательный декоративный значок не заменяет текст и числа. */
export function HeroStat({ id, children }: { readonly id: string; readonly children?: ReactNode }) {
  return (
    <div className="hero-stat" data-stat={id}>
      <HeroStatPicture key={id} id={id} />
      <span>{children}</span>
    </div>
  );
}
