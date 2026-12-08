import type { Resource } from "@homamru/core";

/** Настройка устройства, не часть состояния партии или сохранения. */
export type ResourceStyle = "classic" | "saint11" | "fivem" | "horizons";
export const RESOURCE_STYLES: readonly { id: ResourceStyle; label: string }[] = [
  { id: "classic", label: "Наши значки" },
  { id: "saint11", label: "Saint11 — рисованные" },
  { id: "fivem", label: "FiveM — пиксельные" },
  { id: "horizons", label: "Unknown Horizons — стратегия" },
];
const KEY = "homamru-resource-style";

export function readResourceStyle(storage: Pick<Storage, "getItem"> = localStorage): ResourceStyle {
  try {
    const value = storage.getItem(KEY);
    return RESOURCE_STYLES.find((style) => style.id === value)?.id ?? "classic";
  } catch {
    return "classic";
  }
}

let current: ResourceStyle | undefined;
const listeners = new Set<() => void>();
export function getResourceStyle(): ResourceStyle {
  if (current === undefined) {
    try {
      current = readResourceStyle();
    } catch {
      current = "classic";
    }
  }
  return current;
}
export function setResourceStyle(style: ResourceStyle): boolean {
  try {
    localStorage.setItem(KEY, style);
  } catch {
    return false;
  }
  current = style;
  for (const listener of listeners) listener();
  return true;
}
export function subscribeResourceStyle(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function resourceStylePath(style: ResourceStyle, resource: Resource): string | null {
  return style === "classic" ? null : `resources/${style}/${resource}.png`;
}
export function resourceStyleKey(style: ResourceStyle, resource: Resource): string {
  return `resource-art:${style}:${resource}`;
}
