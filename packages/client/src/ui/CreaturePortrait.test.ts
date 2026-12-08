import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CreaturePortrait, creaturePortrait } from "./CreaturePortrait.tsx";

describe("необязательные изображения существ", () => {
  it("только точный безопасный идентификатор с готовым файлом", () => {
    const available = ["guards/goblin.png", "guards/goblin-raider.png", "heroes/ratibor.png"];
    expect(creaturePortrait("goblin", available)).toMatch(/assets\/guards\/goblin\.png$/);
    expect(creaturePortrait("goblin-raider", available)).toMatch(
      /assets\/guards\/goblin-raider\.png$/,
    );
    expect(creaturePortrait("goblin", [])).toBeUndefined();
    expect(creaturePortrait("orc", available)).toBeUndefined();
    expect(creaturePortrait("../goblin", ["guards/../goblin.png"])).toBeUndefined();
  });

  it("без файла видна декоративная буква, название остаётся снаружи", () => {
    const html = renderToStaticMarkup(
      createElement(CreaturePortrait, { id: "new-creature", name: "Гоблин" }),
    );
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain(">Г</span>");
    expect(html).not.toContain("<img");
  });
});
