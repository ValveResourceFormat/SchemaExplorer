import type {
  ConsoleItem,
  ConVar,
  Declaration,
  EntityClass,
  EntityComponent,
  EntityKey,
  SchemaClass,
  SchemaField,
  SchemaFieldType,
  SchemaParent,
  PanoramaPanel,
} from "./types.ts";
import { buildPanoramaLookups, type PanoramaLookups } from "./panorama.ts";
import type { ParsedSchemas } from "./schemas.ts";
import type { GameId } from "../games-list.ts";
import { GAME_LIST } from "../games-list.ts";
import { INTRINSIC_MODULE } from "./intrinsics.ts";

export type ReferenceEntry = {
  declarationName: string;
  declarationModule: string;
  fieldName?: string;
  relation: "field" | "class";
};

export type EntityKeyRef = { entity: EntityClass; key: EntityKey };

/**
 * An entity using a class as a component: added by the entity, or the base it replaces, or the
 * replacement
 */
export type ComponentRef = { entity: EntityClass; component: EntityComponent; replaced: boolean };

export type EntityLookups = {
  entities: EntityClass[];
  /** declarationKey(classModule, class) → entities; CEntityInstance is the root of both client and server */
  entityByClass: Map<string, EntityClass[]>;
  /**
   * module → design name → entity. An alias's design name is the class it creates, see
   * aliasesByEntity
   */
  entityByDesignName: Map<string, Map<string, EntityClass>>;
  /**
   * Alias entity classes (ECF_ALIAS) of the entity they give another design name to. The game
   * creates the aliased class for the alias's design name, never the alias class itself
   */
  aliasesByEntity: Map<EntityClass, EntityClass[]>;
  /** declarationKey(module, class) → entity, for walking baseClass */
  entityByModuleClass: Map<string, EntityClass>;
  /** declarationKey(enumModule, enum) → keys using the enum */
  enumKeyRefs: Map<string, EntityKeyRef[]>;
  /** declarationKey(module, class) → entities using the class as a component */
  componentOf: Map<string, ComponentRef[]>;
  /** Schema class that owns each key's field, see resolveKeyField */
  keyOwners: Map<EntityKey, { module: string; name: string }>;
  /** Entities of each schema class, keyed by the class object for per-keystroke search */
  entitiesByDeclaration: Map<Declaration, EntityClass[]>;
  /**
   * Deduplicated design names of each schema class (CEntityInstance is "root" twice), with the
   * aliases that create it
   */
  designNamesByDeclaration: Map<Declaration, string[]>;
  /** Every design name, sorted, for search suggestions */
  designNames: string[];
};

export type GameContext = EntityLookups & {
  game: GameId;
  declarations: Map<string, Map<string, Declaration>>;
  metadata: ParsedSchemas["metadata"];
  references: Map<string, ReferenceEntry[]>;
  otherGamesLookup: Map<GameId, Map<string, Declaration>>;
  /** The classes and enums whose name no other game has, in any module */
  exclusive: Set<Declaration>;
  crossModuleLookup: Map<string, Declaration>;
  /** With EXCLUSIVE_FLAG added to the ones no other game has */
  consoleItems: ConsoleItem[];
  /** declarationKey(enumModule, enum) → convars using the enum */
  enumConVars: Map<string, ConVar[]>;
  /** Whether the dump has network data, older ones like Half-Life: Alyx's don't */
  hasNetwork: boolean;
  error: string | null;
  /** Panel types whose name no other game with panel data has, in any module */
  panoramaExclusive: Set<PanoramaPanel>;
  /** Other games that have panel data, name → panels with that name */
  otherPanoramaByName: Map<GameId, Map<string, PanoramaPanel[]>>;
} & PanoramaLookups;

export function declarationKey(module: string, name: string): string {
  return `${module}/${name}`;
}

export function pushTo<K, T>(map: Map<K, T[]>, key: K, value: T) {
  let list = map.get(key);
  if (!list) {
    list = [];
    map.set(key, list);
  }

  list.push(value);
}

export function* allDeclarations(
  declarations: Map<string, Map<string, Declaration>>,
): Iterable<Declaration> {
  for (const moduleMap of declarations.values()) yield* moduleMap.values();
}

const metadataKeysCache = new WeakMap<Map<string, Map<string, Declaration>>, string[]>();

/**
 * Every metadata key used anywhere in a game, sorted, for search autocomplete.
 * Walking every declaration is expensive, and the result only changes per game.
 * The result is cached on the declarations map, not recomputed per render. During
 * prerendering this means one walk per game, not one per page
 */
export function getMetadataKeys(declarations: Map<string, Map<string, Declaration>>): string[] {
  let keys = metadataKeysCache.get(declarations);
  if (keys) return keys;

  const set = new Set<string>();
  for (const d of allDeclarations(declarations)) {
    for (const m of d.metadata) set.add(m.name);

    if (d.kind === "class") {
      for (const f of d.fields) for (const m of f.metadata) set.add(m.name);
    } else {
      for (const mem of d.members) for (const m of mem.metadata) set.add(m.name);
    }
  }

  keys = [...set].sort();
  metadataKeysCache.set(declarations, keys);

  return keys;
}

function collectTypeKeys(type: SchemaFieldType, out: Set<string>) {
  switch (type.category) {
    case "declared_class":
    case "declared_enum":
      if (type.module) out.add(declarationKey(type.module, type.name));
      break;
    case "ptr":
    case "fixed_array":
      collectTypeKeys(type.inner, out);
      break;
    case "atomic":
      out.add(declarationKey(INTRINSIC_MODULE, type.name));
      if (type.inner) collectTypeKeys(type.inner, out);
      if (type.inner2) collectTypeKeys(type.inner2, out);
      break;
  }
}

function buildReferences(
  declarations: Map<string, Map<string, Declaration>>,
): Map<string, ReferenceEntry[]> {
  const refs = new Map<string, ReferenceEntry[]>();

  const typeKeys = new Set<string>();

  for (const decl of allDeclarations(declarations)) {
    if (decl.kind === "class") {
      const selfKey = declarationKey(decl.module, decl.name);
      for (const parent of decl.parents) {
        pushTo(refs, declarationKey(parent.module, parent.name), {
          declarationName: decl.name,
          declarationModule: decl.module,
          relation: "class",
        });
      }

      for (const field of decl.fields) {
        typeKeys.clear();
        collectTypeKeys(field.type, typeKeys);
        for (const key of typeKeys) {
          if (key !== selfKey) {
            pushTo(refs, key, {
              declarationName: decl.name,
              declarationModule: decl.module,
              fieldName: field.name,
              relation: "field",
            });
          }
        }
      }
    }
  }

  return refs;
}

// Client classes use C_ prefix (e.g. C_BaseEntity), server uses C (e.g. CBaseEntity)
export function crossModuleName(name: string): string | null {
  if (name.startsWith("C_")) return "C" + name.slice(2);
  if (name.startsWith("C") && name[1] !== "_") return "C_" + name.slice(1);
  return null;
}

/** A name or type as text with the client's C_Foo as CFoo, also inside template arguments */
export function serverClassName(text: string): string {
  return text.replace(/\bC_/g, "C");
}

/** A declaration by name when the module is unknown: in the preferred module, then any */
export function findDeclarationByName(
  declarations: Map<string, Map<string, Declaration>>,
  name: string,
  kind?: Declaration["kind"],
  preferModule?: string,
): Declaration | undefined {
  const matches = (d: Declaration | undefined) => d != null && (!kind || d.kind === kind);
  const preferred = preferModule && declarations.get(preferModule)?.get(name);
  if (preferred && matches(preferred)) return preferred;

  for (const moduleMap of declarations.values()) {
    const d = moduleMap.get(name);
    if (matches(d)) return d;
  }

  return undefined;
}

/**
 * The same schema page in another game: the declaration in whichever module has it, else the
 * module, else the game's start
 */
export function sameSchemaPage(
  declarations: Map<string, Map<string, Declaration>>,
  module?: string,
  scope?: string,
): { module?: string; scope?: string } {
  const decl = scope ? findDeclarationByName(declarations, scope, undefined, module) : undefined;
  if (decl) return { module: decl.module, scope: decl.name };
  return { module: module && declarations.has(module) ? module : undefined };
}

/** Whether intrinsics.ts lays out an intrinsic, the others only have their size from the dump */
export function hasIntrinsicLayout(
  declarations: Map<string, Map<string, Declaration>>,
  name: string,
): boolean {
  const d = declarations.get(INTRINSIC_MODULE)?.get(name);
  return d?.kind === "class" && d.fields.length > 0;
}

export interface InheritedBase {
  parent: SchemaParent;
  /** Where the base starts in the derived class, non-zero for later bases in multiple inheritance */
  offset: number;
  fields: SchemaField[];
}

/**
 * Every base of a class, the farthest first. A later base in multiple inheritance sits at an
 * offset, and its fields and own bases move with it
 */
export function inheritedBases(
  declarations: Map<string, Map<string, Declaration>>,
  parents: SchemaParent[],
): InheritedBase[] {
  const bases: InheritedBase[] = [];
  const visited = new Set<string>();

  function collect(parents: SchemaParent[], baseOffset: number) {
    for (const parent of parents) {
      const key = declarationKey(parent.module, parent.name);
      if (visited.has(key)) continue;
      visited.add(key);

      const offset = baseOffset + (parent.offset ?? 0);
      const decl = declarations.get(parent.module)?.get(parent.name);
      if (decl?.kind === "class") collect(decl.parents, offset);

      bases.push({ parent, offset, fields: decl?.kind === "class" ? decl.fields : [] });
    }
  }

  collect(parents, 0);

  return bases;
}

/**
 * Finds the schema class that owns a key's field: the declaredIn class, then its schema
 * parents when declaredIn only inherits the field
 */
export function resolveKeyField(
  declarations: Map<string, Map<string, Declaration>>,
  key: EntityKey,
): { module: string; name: string } | null {
  if (!key.field) return null;

  const start = declarations.get(key.declaredInModule)?.get(key.declaredIn);
  if (start?.kind !== "class") return null;

  const visited = new Set<SchemaClass>();
  const stack: SchemaClass[] = [start];
  while (stack.length > 0) {
    const cls = stack.pop()!;
    if (visited.has(cls)) continue;
    visited.add(cls);
    if (cls.fields.some((f) => f.name === key.field)) return { module: cls.module, name: cls.name };

    for (const p of cls.parents) {
      const parent = declarations.get(p.module)?.get(p.name);
      if (parent?.kind === "class") stack.push(parent);
    }
  }

  // The field is not in the schema. Link to the declaring class anyway
  return { module: start.module, name: start.name };
}

export function buildEntityLookups(
  entities: EntityClass[],
  declarations: Map<string, Map<string, Declaration>>,
): EntityLookups {
  const entityByClass = new Map<string, EntityClass[]>();
  const entityByDesignName = new Map<string, Map<string, EntityClass>>();
  const entityByModuleClass = new Map<string, EntityClass>();
  const enumKeyRefs = new Map<string, EntityKeyRef[]>();
  const componentOf = new Map<string, ComponentRef[]>();
  const keyOwners = new Map<EntityKey, { module: string; name: string }>();
  const entitiesByDeclaration = new Map<Declaration, EntityClass[]>();
  const designNamesByDeclaration = new Map<Declaration, string[]>();
  const designNames = new Set<string>();

  for (const entity of entities) {
    pushTo(entityByClass, declarationKey(entity.classModule, entity.class), entity);
    entityByModuleClass.set(declarationKey(entity.module, entity.class), entity);

    const { designName } = entity;
    const decl = declarations.get(entity.classModule)?.get(entity.class);
    if (decl) {
      pushTo(entitiesByDeclaration, decl, entity);
      if (designName && !designNamesByDeclaration.get(decl)?.includes(designName)) {
        pushTo(designNamesByDeclaration, decl, designName);
      }
    }

    if (designName) {
      let byName = entityByDesignName.get(entity.module);
      if (!byName) {
        byName = new Map();
        entityByDesignName.set(entity.module, byName);
      }

      byName.set(designName, entity);
      designNames.add(designName);
    }

    // Components are in the entity's schema module or the module linking it, like on its page
    for (const component of entity.components) {
      const uses: (readonly [string, boolean])[] =
        "name" in component
          ? [[component.name, false]]
          : [
              [component.base, true],
              [component.override, false],
            ];
      for (const [name, replaced] of uses) {
        const module = [entity.classModule, entity.module].find((m) =>
          declarations.get(m)?.has(name),
        );
        if (module) {
          pushTo(componentOf, declarationKey(module, name), { entity, component, replaced });
        }
      }
    }

    for (const key of entity.keys) {
      const ref = { entity, key };
      const owner = resolveKeyField(declarations, key);
      if (owner) keyOwners.set(key, owner);

      if (key.enum && key.enumModule) {
        pushTo(enumKeyRefs, declarationKey(key.enumModule, key.enum), ref);
      }
    }
  }

  // An alias's design name creates the class it aliases, its base, after every class is known. The
  // entity it creates gets the base's design name, not the alias's
  const aliasesByEntity = new Map<EntityClass, EntityClass[]>();
  for (const alias of entities) {
    if (!alias.designName || !alias.baseClass || !alias.flags.includes("ECF_ALIAS")) continue;
    const target = entityByModuleClass.get(declarationKey(alias.module, alias.baseClass));
    if (!target) continue;
    pushTo(aliasesByEntity, target, alias);
    entityByDesignName.get(alias.module)!.set(alias.designName, target);

    const decl = declarations.get(target.classModule)?.get(target.class);
    if (decl && !designNamesByDeclaration.get(decl)?.includes(alias.designName)) {
      pushTo(designNamesByDeclaration, decl, alias.designName);
    }
  }

  return {
    entities,
    entityByClass,
    entityByDesignName,
    aliasesByEntity,
    entityByModuleClass,
    enumKeyRefs,
    componentOf,
    keyOwners,
    entitiesByDeclaration,
    designNamesByDeclaration,
    designNames: [...designNames].sort(),
  };
}

/**
 * Flags the entity system copies to a class from its nearest base entity class that has them, when
 * it registers the class. Others, like ECF_PRECACHE_NETWORKED_ENTITY_ON_CLIENT, aren't copied
 */
const INHERITED_ENTITY_FLAGS = new Set([
  "ECF_NOT_NETWORKED",
  "ECF_ALWAYS_SPAWN_ON_CLIENT",
  "ECF_BECOME_SUSPENDED_INSTEAD_OF_DORMANT",
  "ECF_ANONYMOUS_ENTITY",
  "ECF_SPAWN_GROUP_HANDLE_INVALID",
  "ECF_FORCE_WORLDGROUPID",
]);

/** A setting and the base it came from, when it isn't the entity's own */
type Inherited<T> = T & { from?: string };

/**
 * An entity's flags and spawn order as the game has them, with the ones registration copies from
 * its bases: the dump has what each class declares
 */
export function effectiveEntitySettings(
  lookups: Pick<EntityLookups, "entityByModuleClass">,
  entity: EntityClass,
): { flags: Inherited<{ flag: string }>[]; spawnOrder: Inherited<{ value: number }> } {
  const flags: Inherited<{ flag: string }>[] = entity.flags.map((flag) => ({ flag }));
  let spawnOrder: Inherited<{ value: number }> = { value: entity.spawnOrder };

  for (const base of entityChain(lookups, entity)) {
    for (const flag of base.flags) {
      if (INHERITED_ENTITY_FLAGS.has(flag) && !flags.some((f) => f.flag === flag)) {
        flags.push({ flag, from: base.class });
      }
    }

    if (spawnOrder.value === 0 && base.spawnOrder !== 0) {
      spawnOrder = { value: base.spawnOrder, from: base.class };
    }
  }

  return { flags, spawnOrder };
}

const chainCache = new WeakMap<EntityClass, EntityClass[]>();

/** Bases of an entity from the nearest up to the root, excluding the entity itself */
export function entityChain(
  lookups: Pick<EntityLookups, "entityByModuleClass">,
  entity: EntityClass,
): EntityClass[] {
  const cached = chainCache.get(entity);
  if (cached) return cached;

  const chain: EntityClass[] = [];
  const seen = new Set<EntityClass>([entity]);
  let base = entity.baseClass
    ? lookups.entityByModuleClass.get(declarationKey(entity.module, entity.baseClass))
    : undefined;

  while (base && !seen.has(base)) {
    seen.add(base);
    chain.push(base);
    base = base.baseClass
      ? lookups.entityByModuleClass.get(declarationKey(base.module, base.baseClass))
      : undefined;
  }

  chainCache.set(entity, chain);

  return chain;
}

/** Finds an entity by design name, in the preferred module first, then the server, then any */
export function findEntityByDesignName(
  lookups: Pick<EntityLookups, "entityByDesignName">,
  designName: string,
  preferModule?: string,
): EntityClass | undefined {
  const inModule = (module: string) => lookups.entityByDesignName.get(module)?.get(designName);
  const preferred = (preferModule && inModule(preferModule)) || inModule("server");
  if (preferred) return preferred;

  for (const byName of lookups.entityByDesignName.values()) {
    const found = byName.get(designName);
    if (found) return found;
  }

  return undefined;
}

/**
 * The entity a design name link like /cs2/logic_relay or /cs2/server/logic_relay stands for,
 * only when its class page exists
 */
export function designNameEntity(
  ctx: Pick<EntityLookups, "entityByDesignName"> & {
    declarations: Map<string, Map<string, Declaration>>;
  },
  designName: string,
  preferModule?: string,
): EntityClass | undefined {
  const entity = findEntityByDesignName(ctx, designName, preferModule);
  return entity && ctx.declarations.get(entity.classModule)?.has(entity.class) ? entity : undefined;
}

function buildEnumConVars(items: ConsoleItem[]): Map<string, ConVar[]> {
  const map = new Map<string, ConVar[]>();

  for (const item of items) {
    if (item.kind === "convar" && item.enum && item.enumModule) {
      pushTo(map, declarationKey(item.enumModule, item.enum), item);
    }
  }

  return map;
}

/** A class with network data of its own or networked fields */
export function isNetworkedClass(d: Declaration): boolean {
  return d.kind === "class" && (d.network != null || d.fields.some((f) => f.network));
}

function hasNetworkData(declarations: Map<string, Map<string, Declaration>>): boolean {
  for (const d of allDeclarations(declarations)) {
    if (isNetworkedClass(d)) return true;
  }
  return false;
}

/** Whether none of the other games has the name. Without one to compare to, nothing is told apart */
function inNoOtherGame(name: string, others: { has(name: string): boolean }[]): boolean {
  return others.length > 0 && !others.some((names) => names.has(name));
}

const contexts = new Map<GameId, GameContext>();

/** Added to the convars and commands no other game has */
export const EXCLUSIVE_FLAG = "exclusive";

export function buildAllGameContexts(
  loaded: Map<GameId, ParsedSchemas>,
  errors: Map<GameId, string>,
): void {
  contexts.clear();

  const consoleNames = new Map<GameId, Set<string>>();
  const panoramaLookups = new Map<GameId, PanoramaLookups>();
  const panoramaNames = new Map<GameId, Set<string>>();
  for (const g of GAME_LIST) {
    const items = loaded.get(g.id)?.consoleItems ?? [];
    consoleNames.set(g.id, new Set(items.map((i) => i.name.toLowerCase())));
    const lookups = buildPanoramaLookups(loaded.get(g.id)?.panoramaPanels ?? []);
    panoramaLookups.set(g.id, lookups);
    panoramaNames.set(g.id, new Set(lookups.panoramaByName.keys()));
  }

  for (const g of GAME_LIST) {
    const schema = loaded.get(g.id);
    const declarations = schema?.declarations ?? new Map<string, Map<string, Declaration>>();
    const modules = new Set(declarations.keys());

    const otherGamesLookup = new Map<GameId, Map<string, Declaration>>();
    for (const other of GAME_LIST) {
      if (other.id === g.id) continue;
      const otherSchema = loaded.get(other.id);
      if (!otherSchema) continue;
      const map = new Map<string, Declaration>();
      for (const d of allDeclarations(otherSchema.declarations)) {
        const existing = map.get(d.name);
        if (!existing || (modules.has(d.module) && !modules.has(existing.module))) {
          map.set(d.name, d);
        }
      }
      otherGamesLookup.set(other.id, map);
    }

    const otherDeclarations = [...otherGamesLookup.values()];
    const exclusive = new Set<Declaration>();
    for (const d of allDeclarations(declarations)) {
      if (inNoOtherGame(d.name, otherDeclarations)) exclusive.add(d);
    }

    const clientByName = declarations.get("client") ?? new Map<string, Declaration>();
    const serverByName = declarations.get("server") ?? new Map<string, Declaration>();

    const crossModuleLookup = new Map<string, Declaration>();
    for (const [src, dst] of [
      [clientByName, serverByName],
      [serverByName, clientByName],
    ] as const) {
      for (const [name, d] of src) {
        const mapped = crossModuleName(name);
        const match = (mapped && dst.get(mapped)) || dst.get(name);
        if (match && match.kind === d.kind) {
          crossModuleLookup.set(declarationKey(d.module, name), match);
        }
      }
    }

    // The ones no other game has get a flag of their own, to filter by and show like any other
    const otherNames = GAME_LIST.filter((o) => o.id !== g.id)
      .map((o) => consoleNames.get(o.id)!)
      .filter((names) => names.size > 0);
    const consoleItems = (schema?.consoleItems ?? []).map((item) => {
      if (!inNoOtherGame(item.name.toLowerCase(), otherNames)) return item;
      return { ...item, flags: [...item.flags, EXCLUSIVE_FLAG] };
    });

    contexts.set(g.id, {
      game: g.id,
      declarations,
      metadata: schema?.metadata ?? { revision: 0, versionDate: "", versionTime: "" },
      references: buildReferences(declarations),
      otherGamesLookup,
      exclusive,
      crossModuleLookup,
      consoleItems,
      enumConVars: buildEnumConVars(consoleItems),
      hasNetwork: hasNetworkData(declarations),
      ...buildEntityLookups(schema?.entities ?? [], declarations),
      ...panoramaLookups.get(g.id)!,
      panoramaExclusive: exclusivePanels(g.id, panoramaLookups, panoramaNames),
      otherPanoramaByName: otherPanoramaLookups(g.id, panoramaLookups, panoramaNames),
      error: errors.get(g.id) ?? null,
    });
  }
}

/** Games with panel data, other than this one. Games without panels are left out */
function otherPanoramaLookups(
  gameId: GameId,
  lookups: Map<GameId, PanoramaLookups>,
  names: Map<GameId, Set<string>>,
): Map<GameId, Map<string, PanoramaPanel[]>> {
  const others = new Map<GameId, Map<string, PanoramaPanel[]>>();
  for (const other of GAME_LIST) {
    if (other.id === gameId) continue;
    if ((names.get(other.id)?.size ?? 0) === 0) continue;
    others.set(other.id, lookups.get(other.id)!.panoramaByName);
  }
  return others;
}

function exclusivePanels(
  gameId: GameId,
  lookups: Map<GameId, PanoramaLookups>,
  names: Map<GameId, Set<string>>,
): Set<PanoramaPanel> {
  const others = [...otherPanoramaLookups(gameId, lookups, names).values()];
  const exclusive = new Set<PanoramaPanel>();
  for (const panel of lookups.get(gameId)!.panoramaPanels) {
    if (inNoOtherGame(panel.name, others)) exclusive.add(panel);
  }
  return exclusive;
}

export function getGameContext(gameId: GameId): GameContext {
  return contexts.get(gameId)!;
}
