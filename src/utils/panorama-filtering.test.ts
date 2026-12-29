import { describe, expect, it } from "vite-plus/test";
import { parsePanoramaPanels } from "../data/schemas";
import { buildPanoramaLookups } from "../data/panorama";
import { parsePanoramaSearch, searchPanoramaResults } from "./panorama-filtering";
import { searchForSection } from "./section-search";

const lookups = buildPanoramaLookups(
  parsePanoramaPanels([
    { name: "Panel", module: "client", attributes: ["class", "hittest", "id", "style"] },
    {
      name: "Label",
      module: "client",
      parent: "Panel",
      attributes: ["html", "text"],
    },
    {
      name: "Image",
      module: "client",
      parent: "Panel",
      attributes: ["src"],
    },
    { name: "a", module: "client", factory: false },
    { name: "Button", module: "client", parent: "Panel" },
    {
      name: "TextButton",
      module: "client",
      parent: "Button",
      attributes: ["html", "text"],
    },
    { name: "FancyButton", module: "client", parent: "TextButton" },
    {
      name: "Panel",
      module: "panoramauiclient",
      attributes: ["class", "hittest", "id", "style"],
    },
    {
      name: "Label",
      module: "panoramauiclient",
      parent: "Panel",
      attributes: ["html", "text"],
    },
  ]),
);

function names(search: string) {
  return searchPanoramaResults(lookups, parsePanoramaSearch(search)).map(
    ({ item }) => `${item.module}/${item.name}`,
  );
}

describe("panorama search", () => {
  it("finds a type by name in every module that registers it", () => {
    expect(names("Label")).toEqual(["client/Label", "panoramauiclient/Label"]);
  });

  it("filters by module", () => {
    expect(names("Label module:panoramauiclient")).toEqual(["panoramauiclient/Label"]);
    expect(names("module:client")).not.toContain("panoramauiclient/Label");
  });

  it("filters by parent chain", () => {
    expect(names("parent:Panel")).toEqual([
      "client/Button",
      "client/FancyButton",
      "client/Image",
      "client/Label",
      "client/TextButton",
      "panoramauiclient/Label",
    ]);
  });

  it("filters by XML attribute", () => {
    expect(names("attribute:src")).toEqual(["client/Image"]);
  });

  it("filters by an inherited XML attribute", () => {
    expect(names("attribute:text")).toEqual([
      "client/FancyButton",
      "client/Label",
      "client/TextButton",
      "panoramauiclient/Label",
    ]);
    expect(names("-attribute:text")).not.toContain("client/FancyButton");
  });

  it("filters by a shared Panel attribute", () => {
    expect(names("attribute:id")).toEqual([
      "client/Button",
      "client/FancyButton",
      "client/Image",
      "client/Label",
      "client/Panel",
      "client/TextButton",
      "panoramauiclient/Label",
      "panoramauiclient/Panel",
    ]);
    expect(names("attribute:hittest")).toContain("client/Label");
    expect(names("-attribute:id")).toEqual(["client/a"]);
  });

  it("filters reserved names", () => {
    expect(names("reserved:reserved")).toEqual(["client/a"]);
    expect(names("a")).toEqual(["client/a"]);
  });
});

describe("searchForSection panorama tags", () => {
  it("keeps panorama tags on the panorama section and drops them elsewhere", () => {
    expect(searchForSection("Label attribute:text parent:Panel", "panorama")).toEqual({
      search: "Label attribute:text parent:Panel",
      complete: true,
    });
    expect(searchForSection("Label attribute:text", "schemas")).toEqual({
      search: "Label",
      complete: false,
    });
    expect(searchForSection("sv_ flag:cheat", "panorama")).toEqual({
      search: "sv_",
      complete: false,
    });
  });
});
