import { RESOURCES } from "@homamru/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { RESOURCE_NAMES } from "../game/captions.ts";
import { ResourceBar } from "./Resources.tsx";

it("все семь ресурсов сохраняют подписи, числа и декоративные значки", () => {
  const resources = { gold: 20000, wood: 20, ore: 19, mercury: 4, sulfur: 3, crystal: 2, gems: 1 };
  const html = renderToStaticMarkup(createElement(ResourceBar, { resources }));
  for (const resource of RESOURCES) {
    expect(html).toContain(`${RESOURCE_NAMES[resource]} ${resources[resource]}`);
    expect(html).toContain(`hud-resource-${resource}`);
  }
  expect(html.match(/aria-hidden="true"/g)).toHaveLength(7);
});

it("в панели карты подписи и значения ресурсов остаются отдельными и полными", () => {
  const resources = { gold: 20000, wood: 20, ore: 19, mercury: 4, sulfur: 3, crystal: 2, gems: 1 };
  const html = renderToStaticMarkup(createElement(ResourceBar, { resources, variant: "map" }));
  for (const resource of RESOURCES) {
    expect(html).toContain(`hud-resource-name">${RESOURCE_NAMES[resource]}</span>`);
    expect(html).toContain(`hud-resource-amount">${resources[resource]}</strong>`);
  }
  expect(html.match(/aria-hidden="true"/g)).toHaveLength(7);
});
