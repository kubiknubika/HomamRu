import type { HeroState, ObjectState } from "./types.ts";

export interface ObjectObservation {
  readonly object: ObjectState;
  /** `true` только если объект наблюдаем сейчас; иначе это последняя сохранённая отметка. */
  readonly current: boolean;
  readonly seenDay: number;
}

export interface HeroObservation {
  readonly hero: HeroState;
  /** `true` только если герой наблюдаем сейчас; иначе это последняя сохранённая отметка. */
  readonly current: boolean;
  readonly seenDay: number;
}
