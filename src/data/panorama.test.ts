import { describe, expect, it } from "vite-plus/test";
import { parsePanoramaPanels, parseSchemas, type ParsedSchemas, type SchemasJson } from "./schemas";
import {
  buildInheritedAttributeGroups,
  buildPanoramaLookups,
  comparePanoramaPanels,
  getPanoramaPanel,
  panoramaApplicableAttributes,
  panoramaInOtherGame,
  panoramaParentChain,
} from "./panorama";
import { buildAllGameContexts, getGameContext } from "./derived";
import { parsedSchemas } from "./test-helpers";
import type { GameId } from "../games-list";
import testData from "../utils/test-schemas.json";

describe("parsePanoramaPanels", () => {
  it("treats a missing key as no panel data", () => {
    expect(parsePanoramaPanels(undefined)).toEqual([]);
    expect(parseSchemas({ classes: [], enums: [] }).panoramaPanels).toEqual([]);
  });

  it("parses optional keys and reserved factory: false", () => {
    const panels = parsePanoramaPanels([
      { name: "Panel", module: "client" },
      {
        name: "Label",
        module: "client",
        parent: "Panel",
        attributes: ["text", "html"],
      },
      { name: "BaseScrollBar", module: "client", parent: "Panel", factory: false },
      { name: "a", module: "client", factory: false },
    ]);

    expect(panels.find((p) => p.name === "Panel")).toEqual({
      name: "Panel",
      module: "client",
      parent: undefined,
      factory: true,
      attributes: [],
    });
    expect(panels.find((p) => p.name === "Label")).toMatchObject({
      parent: "Panel",
      factory: true,
      attributes: ["text", "html"],
    });
    expect(panels.find((p) => p.name === "BaseScrollBar")).toMatchObject({
      factory: false,
      parent: "Panel",
    });
    expect(panels.find((p) => p.name === "a")).toMatchObject({
      factory: false,
      attributes: [],
    });
  });

  it("keeps the same type name in more than one module", () => {
    const lookups = buildPanoramaLookups(parsedSchemas.panoramaPanels);
    const client = getPanoramaPanel(lookups, "client", "Label");
    const ui = getPanoramaPanel(lookups, "panoramauiclient", "Label");
    expect(client).toBeDefined();
    expect(ui).toBeDefined();
    expect(client).not.toBe(ui);
    expect(lookups.panoramaByName.get("Image")?.map((p) => p.module)).toEqual([
      "client",
      "panoramauiclient",
    ]);
  });

  it("walks the parent chain in the same module", () => {
    const lookups = buildPanoramaLookups(parsedSchemas.panoramaPanels);
    const panel = getPanoramaPanel(lookups, "client", "CitadelRotatableScenePanelNew")!;
    expect(panoramaParentChain(lookups, panel).map((p) => p.name)).toEqual([
      "Panel",
      "CitadelScenePanel",
    ]);
  });

  it("groups inherited attributes by parent, nearest first, and marks overrides", () => {
    const lookups = buildPanoramaLookups(
      parsePanoramaPanels([
        { name: "Panel", module: "client" },
        {
          name: "ToggleButton",
          module: "client",
          parent: "Panel",
          attributes: ["html", "selected", "text"],
        },
        {
          name: "CitadelSettingsCheckbox",
          module: "client",
          parent: "ToggleButton",
          attributes: ["checkedvalue", "text"],
        },
        {
          name: "CitadelSettingsToggle",
          module: "client",
          parent: "CitadelSettingsCheckbox",
        },
      ]),
    );
    const toggle = getPanoramaPanel(lookups, "client", "CitadelSettingsToggle")!;
    const groups = buildInheritedAttributeGroups(lookups, toggle);

    expect(groups.map((g) => g.panel.name)).toEqual(["CitadelSettingsCheckbox", "ToggleButton"]);
    expect(groups[1].entries.find((e) => e.name === "text")?.overriddenBy?.name).toBe(
      "CitadelSettingsCheckbox",
    );
    expect(groups.map((g) => g.count)).toEqual([2, 2]);
    expect(panoramaApplicableAttributes(lookups, toggle)).toEqual([
      "checkedvalue",
      "html",
      "selected",
      "text",
    ]);
  });

  it("loads fixture panels from the test dump", () => {
    const parsed = parseSchemas(testData as SchemasJson);
    expect(parsed.panoramaPanels.length).toBeGreaterThan(0);
    expect(parsed.panoramaPanels.some((p) => p.name === "a" && !p.factory)).toBe(true);
    expect(
      getPanoramaPanel(buildPanoramaLookups(parsed.panoramaPanels), "client", "Panel"),
    ).toMatchObject({ attributes: ["class", "hittest", "id", "style"] });
  });

  it("inherits shared Panel attributes on a child type", () => {
    const lookups = buildPanoramaLookups(parsedSchemas.panoramaPanels);
    const label = getPanoramaPanel(lookups, "client", "Label")!;
    const groups = buildInheritedAttributeGroups(lookups, label);

    expect(groups.map((g) => g.panel.name)).toEqual(["Panel"]);
    expect(groups[0].entries.map((e) => e.name)).toEqual(["class", "hittest", "id", "style"]);
    expect(panoramaApplicableAttributes(lookups, label)).toEqual([
      "allowtextselection",
      "class",
      "hittest",
      "html",
      "htmlescapednewlines",
      "id",
      "style",
      "text",
      "trusted",
      "unlocalized",
    ]);
  });

  it("still inherits nothing from Panel when an older dump omits its attributes", () => {
    const lookups = buildPanoramaLookups(
      parsePanoramaPanels([
        { name: "Panel", module: "client" },
        { name: "Label", module: "client", parent: "Panel", attributes: ["text"] },
      ]),
    );
    const label = getPanoramaPanel(lookups, "client", "Label")!;
    expect(buildInheritedAttributeGroups(lookups, label)).toEqual([]);
    expect(panoramaApplicableAttributes(lookups, label)).toEqual(["text"]);
  });
});

describe("panorama exclusive and other games", () => {
  const dump = (
    panels: {
      name: string;
      module: string;
      parent?: string;
      factory?: boolean;
      attributes?: string[];
    }[],
  ) => parseSchemas({ classes: [], enums: [], panoramaPanels: panels });

  it("marks a name exclusive when no other game with panels has it", () => {
    buildAllGameContexts(
      new Map<GameId, ParsedSchemas>([
        [
          "cs2",
          dump([
            { name: "Panel", module: "client" },
            { name: "Cs2Only", module: "client", parent: "Panel" },
          ]),
        ],
        [
          "dota2",
          dump([
            { name: "Panel", module: "client" },
            { name: "DotaOnly", module: "client", parent: "Panel" },
          ]),
        ],
      ]),
      new Map(),
    );

    expect([...getGameContext("cs2").panoramaExclusive].map((p) => p.name)).toEqual(["Cs2Only"]);
    expect([...getGameContext("dota2").panoramaExclusive].map((p) => p.name)).toEqual(["DotaOnly"]);
  });

  it("does not treat a name as exclusive when another game has it in another module", () => {
    buildAllGameContexts(
      new Map<GameId, ParsedSchemas>([
        ["cs2", dump([{ name: "Label", module: "client", parent: "Panel" }])],
        ["deadlock", dump([{ name: "Label", module: "panoramauiclient", parent: "Panel" }])],
      ]),
      new Map(),
    );
    expect(getGameContext("cs2").panoramaExclusive.size).toBe(0);
  });

  it("marks nothing exclusive when there is no other game with panels", () => {
    buildAllGameContexts(
      new Map<GameId, ParsedSchemas>([["cs2", dump([{ name: "Panel", module: "client" }])]]),
      new Map(),
    );
    expect(getGameContext("cs2").panoramaExclusive.size).toBe(0);
  });

  it("prefers the same module in another game and compares parent, factory, and attributes", () => {
    const client = {
      name: "Label",
      module: "client",
      parent: "Panel",
      factory: true,
      attributes: ["text"],
    };
    const ui = { ...client, module: "panoramauiclient", attributes: ["html"] };
    expect(panoramaInOtherGame(new Map([["Label", [ui, client]]]), client)).toBe(client);
    expect(comparePanoramaPanels(client, { ...client })).toBe("identical");
    expect(comparePanoramaPanels(client, ui)).toBe("differs");
  });
});
