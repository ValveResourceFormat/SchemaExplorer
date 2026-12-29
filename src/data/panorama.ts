import type { PanoramaPanel } from "./types.ts";

function panelKey(module: string, name: string): string {
  return `${module}/${name}`;
}

export type PanoramaLookups = {
  panoramaPanels: PanoramaPanel[];
  /** declarationKey(module, name) → panel */
  panoramaByKey: Map<string, PanoramaPanel>;
  /** name → panels with that name, in module order */
  panoramaByName: Map<string, PanoramaPanel[]>;
  /** declarationKey(module, name) → panels whose parent is that type, in name order */
  panoramaChildren: Map<string, PanoramaPanel[]>;
};

const EMPTY_LOOKUPS: PanoramaLookups = {
  panoramaPanels: [],
  panoramaByKey: new Map(),
  panoramaByName: new Map(),
  panoramaChildren: new Map(),
};

export function buildPanoramaLookups(panels: PanoramaPanel[]): PanoramaLookups {
  if (panels.length === 0) return EMPTY_LOOKUPS;

  const panoramaByKey = new Map<string, PanoramaPanel>();
  const panoramaByName = new Map<string, PanoramaPanel[]>();
  const panoramaChildren = new Map<string, PanoramaPanel[]>();

  for (const panel of panels) {
    panoramaByKey.set(panelKey(panel.module, panel.name), panel);

    let sameName = panoramaByName.get(panel.name);
    if (!sameName) {
      sameName = [];
      panoramaByName.set(panel.name, sameName);
    }
    sameName.push(panel);

    if (panel.parent) {
      const key = panelKey(panel.module, panel.parent);
      let children = panoramaChildren.get(key);
      if (!children) {
        children = [];
        panoramaChildren.set(key, children);
      }
      children.push(panel);
    }
  }

  return { panoramaPanels: panels, panoramaByKey, panoramaByName, panoramaChildren };
}

export function getPanoramaPanel(
  lookups: Pick<PanoramaLookups, "panoramaByKey">,
  module: string,
  name: string,
): PanoramaPanel | undefined {
  return lookups.panoramaByKey.get(panelKey(module, name));
}

/**
 * The parent chain of a panel, farthest first. The panel itself is not included. Stops if a
 * parent is missing or the chain cycles
 */
export function panoramaParentChain(
  lookups: Pick<PanoramaLookups, "panoramaByKey">,
  panel: PanoramaPanel,
): PanoramaPanel[] {
  const chain: PanoramaPanel[] = [];
  const seen = new Set<string>([panelKey(panel.module, panel.name)]);
  let parentName = panel.parent;

  while (parentName) {
    const key = panelKey(panel.module, parentName);
    if (seen.has(key)) break;
    seen.add(key);
    const parent = lookups.panoramaByKey.get(key);
    if (!parent) break;
    chain.push(parent);
    parentName = parent.parent;
  }

  return chain.toReversed();
}

/** Whether the parent chain of a panel includes a type whose name matches */
export function panoramaChainHas(
  lookups: Pick<PanoramaLookups, "panoramaByKey">,
  panel: PanoramaPanel,
  matches: (name: string) => boolean,
): boolean {
  if (panel.parent && matches(panel.parent)) return true;
  return panoramaParentChain(lookups, panel).some((p) => matches(p.name));
}

export type InheritedAttribute = {
  name: string;
  overriddenBy?: PanoramaPanel;
};

export type InheritedAttributeGroup = {
  panel: PanoramaPanel;
  entries: InheritedAttribute[];
  /** Attributes that a nearer type does not redeclare */
  count: number;
};

/**
 * Attributes of each parent, nearest first. A nearer type that lists the same name wins, and the
 * inherited attribute is marked as overridden. Names are compared case-insensitively
 */
export function buildInheritedAttributeGroups(
  lookups: Pick<PanoramaLookups, "panoramaByKey">,
  panel: PanoramaPanel,
): InheritedAttributeGroup[] {
  const declaredBy = new Map<string, PanoramaPanel>();
  for (const name of panel.attributes) declaredBy.set(name.toLowerCase(), panel);

  const groups: InheritedAttributeGroup[] = [];
  for (const base of panoramaParentChain(lookups, panel).toReversed()) {
    const entries = base.attributes.map((name) => ({
      name,
      overriddenBy: declaredBy.get(name.toLowerCase()),
    }));

    for (const { name } of entries) {
      const key = name.toLowerCase();
      if (!declaredBy.has(key)) declaredBy.set(key, base);
    }

    const count = entries.filter((e) => !e.overriddenBy).length;
    if (entries.length > 0) groups.push({ panel: base, entries, count });
  }

  return groups;
}

/**
 * XML attributes this type accepts, its own and those it inherits. A nearer declaration wins, and
 * the names stay in sorted order
 */
export function panoramaApplicableAttributes(
  lookups: Pick<PanoramaLookups, "panoramaByKey">,
  panel: PanoramaPanel,
): string[] {
  const names = new Map<string, string>();
  for (const base of panoramaParentChain(lookups, panel)) {
    for (const name of base.attributes) names.set(name.toLowerCase(), name);
  }
  for (const name of panel.attributes) names.set(name.toLowerCase(), name);
  return [...names.values()].toSorted();
}

export type PanoramaDiffStatus = "identical" | "differs";

/** Parent, factory, and XML attributes. The dump has no JavaScript bindings to compare */
export function comparePanoramaPanels(a: PanoramaPanel, b: PanoramaPanel): PanoramaDiffStatus {
  if (a.parent !== b.parent || a.factory !== b.factory) return "differs";
  if (a.attributes.length !== b.attributes.length) return "differs";
  for (let i = 0; i < a.attributes.length; i++) {
    if (a.attributes[i] !== b.attributes[i]) return "differs";
  }
  return "identical";
}

/** The same name in another game, preferring the same module when both have it */
export function panoramaInOtherGame(
  byName: Map<string, PanoramaPanel[]>,
  panel: PanoramaPanel,
): PanoramaPanel | undefined {
  const matches = byName.get(panel.name);
  if (!matches || matches.length === 0) return undefined;
  return matches.find((p) => p.module === panel.module) ?? matches[0];
}
