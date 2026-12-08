import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BattleSelection } from "../battle/battleSession.ts";
import { BattleStatus } from "./BattleStatus.tsx";

const selected: BattleSelection = {
  kind: "spell",
  spell: "magic-arrow",
  name: "Волшебная стрела",
  targetId: null,
  preview: null,
};
const render = (selection: BattleSelection | null, inspecting: boolean, note: string | null) =>
  renderToStaticMarkup(
    createElement(BattleStatus, { text: "Подсказка", selection, inspecting, note }),
  );

afterEach(() => vi.unstubAllGlobals());

describe("подсказка боевого заклинания", () => {
  it("показывает значок выбранного заклинания и прежний текст", () => {
    vi.stubGlobal("SPELL_PICTURES", ["magic-arrow"]);
    const html = render(selected, false, null);
    expect(html).toContain("assets/ui/spell-magic-arrow.png");
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('title="Подсказка"');
    expect(html).toContain(">Подсказка</span>");
  });

  it("не показывает значок, когда подсказка замещена осмотром или примечанием", () => {
    vi.stubGlobal("SPELL_PICTURES", ["magic-arrow"]);
    expect(render(selected, true, null)).not.toContain("<img");
    expect(render(selected, false, "Стена")).not.toContain("<img");
    expect(render(null, false, null)).not.toContain("<img");
    expect(render({ kind: "move", cell: { col: 1, row: 2 } }, false, null)).not.toContain("<img");
  });

  it("сохраняет текст без файла", () => {
    vi.stubGlobal("SPELL_PICTURES", []);
    const html = render(selected, false, null);
    expect(html).not.toContain("<img");
    expect(html).toContain(">Подсказка</span>");
  });
});
