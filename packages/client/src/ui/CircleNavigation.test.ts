import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { CircleNavigation } from "./CircleNavigation.tsx";

it("показывает только заданные круги и не выдумывает отсутствующие", () => {
  const html = renderToStaticMarkup(
    createElement(CircleNavigation, {
      levels: [1, 3, 5],
      label: "Круги",
      onChoose: () => {},
    }),
  );
  expect(html).toContain('aria-label="Круги"');
  expect(html).toContain("1-й круг");
  expect(html).toContain("3-й круг");
  expect(html).toContain("5-й круг");
  expect(html).not.toContain("2-й круг");
  expect(html).not.toContain("4-й круг");
  expect(html.match(/class="circle-nav-button"/g)).toHaveLength(3);
});

it("один круг в бою не требует переходов, в гильдии есть переход к книге", () => {
  expect(
    renderToStaticMarkup(
      createElement(CircleNavigation, {
        levels: [1],
        label: "Круги",
        onChoose: () => {},
      }),
    ),
  ).toBe("");
  const html = renderToStaticMarkup(
    createElement(CircleNavigation, {
      levels: [1],
      label: "Круги гильдии",
      onChoose: () => {},
      onBook: () => {},
    }),
  );
  expect(html).toContain("1-й круг");
  expect(html).toContain(">Книга</button>");
});
