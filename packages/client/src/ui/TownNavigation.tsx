import { BuildingIcon } from "./BuildingIcon.tsx";

export type TownSection = "buildings" | "recruitment" | "armies" | "market" | "guild" | "tavern";

/** Переходы по уже открытым разделам; рисунки — общие примеры, не состояние постройки. */
export function TownNavigation({
  market,
  guild,
  tavern,
  onNavigate,
}: {
  readonly market: boolean;
  readonly guild: boolean;
  readonly tavern: boolean;
  readonly onNavigate: (section: TownSection) => void;
}) {
  const sections: readonly { id: TownSection; label: string; icon: string; show: boolean }[] = [
    { id: "buildings", label: "Здания", icon: "town-hall", show: true },
    { id: "recruitment", label: "Наём", icon: "fort", show: true },
    { id: "armies", label: "Армии", icon: "barracks", show: true },
    { id: "market", label: "Рынок", icon: "market", show: market },
    { id: "guild", label: "Гильдия", icon: "mage-guild", show: guild },
    { id: "tavern", label: "Таверна", icon: "tavern", show: tavern },
  ];
  return (
    <nav className="town-navigation" aria-label="Разделы города">
      {sections
        .filter((section) => section.show)
        .map((section) => (
          <button
            key={section.id}
            type="button"
            className="town-button town-navigation-button"
            onClick={() => onNavigate(section.id)}
          >
            <BuildingIcon id={section.icon} name={section.label} />
            <span>{section.label}</span>
          </button>
        ))}
    </nav>
  );
}
