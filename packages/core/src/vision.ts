/** Публичный API видимости, памяти и безопасного представления карты. */
export {
  HERO_VIEW_RADIUS,
  heroViewRadius,
  isCellVisible,
  TOWN_VIEW_RADIUS,
  UNKNOWN_TERRAIN,
  terrainVisibleTo,
  visionsAt,
  visionsRange,
  visionsReach,
} from "./visionSight.ts";
export {
  emptyMapKnowledge,
  fullyRevealedMapKnowledge,
  surveyAir,
  surveyEarth,
  updateMapKnowledge,
} from "./visionMemory.ts";
export {
  heroObservationsFor,
  mapKnowledgeView,
  objectObservationsFor,
  terrainKnownTo,
} from "./visionView.ts";
export type { HeroObservation, ObjectObservation } from "./visionTypes.ts";
