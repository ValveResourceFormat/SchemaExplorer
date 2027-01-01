import type { PanoramaPanel } from "../data/types";
import {
  panoramaApplicableAttributes,
  panoramaChainHas,
  type PanoramaLookups,
} from "../data/panorama";
import { countBy } from "./collections";
import { mergeRanges } from "./highlight";
import {
  combineMatches,
  isBetterMatch,
  joinedWordForms,
  scoreName,
  TIER_EXACT,
  type NameMatch,
} from "./match-score";
import { joinLoneTags, trimNameWord } from "./search-words";

export type PanoramaKind = "all" | "creatable" | "reserved" | "exclusive";

/** Tags that have filter chips */
export type PanoramaFilterTag = "module:" | "parent:" | "attribute:" | "reserved:";

export type TagState = "off" | "include" | "exclude";

export interface ParsedPanoramaSearch {
  nameWords: string[];
  modules: string[];
  notModules: string[];
  parents: string[];
  notParents: string[];
  attributes: string[];
  notAttributes: string[];
  reserved: string[];
  notReserved: string[];
}

const PANORAMA_TAGS = ["module:", "parent:", "attribute:", "reserved:"] as const;

export function isPanoramaFilterWord(word: string): boolean {
  const w = word.startsWith("-") ? word.slice(1) : word;
  return PANORAMA_TAGS.some((t) => w.startsWith(t));
}

/** Whether a word is a tag with no value, like "parent:" or "-parent:" */
export function isLonePanoramaTag(word: string): boolean {
  const w = word.startsWith("-") ? word.slice(1) : word;
  return (PANORAMA_TAGS as readonly string[]).includes(w);
}

export function parsePanoramaSearch(search: string): ParsedPanoramaSearch {
  const parsed: ParsedPanoramaSearch = {
    nameWords: [],
    modules: [],
    notModules: [],
    parents: [],
    notParents: [],
    attributes: [],
    notAttributes: [],
    reserved: [],
    notReserved: [],
  };

  const split = search.toLowerCase().split(/\s+/);
  for (const word of joinLoneTags(split, isLonePanoramaTag, isPanoramaFilterWord)) {
    if (!word) continue;
    const negated = word.startsWith("-") && isPanoramaFilterWord(word);
    const w = negated ? word.slice(1) : word;
    const colon = w.indexOf(":");
    const tag = colon >= 0 ? w.slice(0, colon + 1) : "";
    const value = w.slice(colon + 1);

    if (tag === "module:") {
      (negated ? parsed.notModules : parsed.modules).push(value);
    } else if (tag === "parent:") {
      (negated ? parsed.notParents : parsed.parents).push(value);
    } else if (tag === "attribute:") {
      (negated ? parsed.notAttributes : parsed.attributes).push(value);
    } else if (tag === "reserved:") {
      (negated ? parsed.notReserved : parsed.reserved).push(value);
    } else {
      const nameWord = trimNameWord(word);
      if (nameWord) parsed.nameWords.push(nameWord);
    }
  }

  parsed.modules = parsed.modules.filter(Boolean);
  parsed.notModules = parsed.notModules.filter(Boolean);
  parsed.parents = parsed.parents.filter(Boolean);
  parsed.notParents = parsed.notParents.filter(Boolean);
  parsed.attributes = parsed.attributes.filter(Boolean);
  parsed.notAttributes = parsed.notAttributes.filter(Boolean);
  parsed.reserved = parsed.reserved.filter(Boolean);
  parsed.notReserved = parsed.notReserved.filter(Boolean);

  return parsed;
}

function keysByCount(counts: Map<string, number>): string[] {
  return [...counts.keys()].sort((a, b) => counts.get(b)! - counts.get(a)! || (a < b ? -1 : 1));
}

export interface PanoramaStats {
  modules: Map<string, number>;
  parents: Map<string, number>;
  attributes: Map<string, number>;
  reserved: Map<string, number>;
  sorted: { modules: string[]; parents: string[]; attributes: string[]; reserved: string[] };
  creatable: number;
  reservedCount: number;
}

const statsCache = new WeakMap<PanoramaPanel[], PanoramaStats>();

export function getPanoramaStats(
  lookups: Pick<PanoramaLookups, "panoramaPanels" | "panoramaByKey">,
): PanoramaStats {
  const panels = lookups.panoramaPanels;
  let stats = statsCache.get(panels);
  if (stats) return stats;

  const modules = countBy(panels, (p) => [p.module]);
  const parents = countBy(panels, (p) => (p.parent ? [p.parent] : []));
  const attributes = countBy(panels, (p) => panoramaApplicableAttributes(lookups, p));
  const reserved = countBy(panels, (p) => [p.factory ? "creatable" : "reserved"]);
  const reservedCount = reserved.get("reserved") ?? 0;
  stats = {
    modules,
    parents,
    attributes,
    reserved,
    sorted: {
      modules: keysByCount(modules),
      parents: keysByCount(parents),
      attributes: keysByCount(attributes),
      reserved: ["creatable", "reserved"].filter((k) => reserved.has(k)),
    },
    creatable: panels.length - reservedCount,
    reservedCount,
  };
  statsCache.set(panels, stats);
  return stats;
}

type Predicate = (value: string) => boolean;

function valuePredicates(values: string[], known: Map<string, number>): Predicate[] {
  const knownLower = new Set([...known.keys()].map((k) => k.toLowerCase()));
  return values.map((v): Predicate =>
    knownLower.has(v) ? (x) => x.toLowerCase() === v : (x) => x.toLowerCase().includes(v),
  );
}

function reservedKind(panel: PanoramaPanel): string {
  return panel.factory ? "creatable" : "reserved";
}

function matchesReserved(panel: PanoramaPanel, values: string[]): boolean {
  if (values.length === 0) return true;
  const kind = reservedKind(panel);
  return values.some((v) => kind === v || kind.includes(v));
}

export interface PanoramaFilterOptions {
  kind?: PanoramaKind;
  ignoreModules?: boolean;
}

function filterByTags(
  lookups: PanoramaLookups,
  parsed: ParsedPanoramaSearch,
  { kind = "all", ignoreModules = false }: PanoramaFilterOptions,
): PanoramaPanel[] {
  const stats = getPanoramaStats(lookups);
  const modules = ignoreModules ? [] : valuePredicates(parsed.modules, stats.modules);
  const notModules = ignoreModules ? [] : valuePredicates(parsed.notModules, stats.modules);
  const parents = valuePredicates(parsed.parents, stats.parents);
  const notParents = valuePredicates(parsed.notParents, stats.parents);
  const attributes = valuePredicates(parsed.attributes, stats.attributes);
  const notAttributes = valuePredicates(parsed.notAttributes, stats.attributes);

  const tagged: PanoramaPanel[] = [];
  for (const panel of lookups.panoramaPanels) {
    if (kind === "creatable" && !panel.factory) continue;
    if (kind === "reserved" && panel.factory) continue;

    if (modules.length > 0 && !modules.some((p) => p(panel.module))) continue;
    if (notModules.some((p) => p(panel.module))) continue;

    if (parents.length > 0 && !parents.some((p) => panoramaChainHas(lookups, panel, p))) continue;
    if (notParents.some((p) => panoramaChainHas(lookups, panel, p))) continue;

    const applicable = panoramaApplicableAttributes(lookups, panel);
    if (attributes.length > 0 && !attributes.every((p) => applicable.some(p))) continue;
    if (notAttributes.length > 0 && applicable.some((a) => notAttributes.some((p) => p(a)))) {
      continue;
    }

    if (!matchesReserved(panel, parsed.reserved)) continue;
    if (parsed.notReserved.length > 0 && matchesReserved(panel, parsed.notReserved)) continue;

    tagged.push(panel);
  }
  return tagged;
}

function combinedMatch(matches: readonly NameMatch[]): NameMatch {
  const { tier, score } = combineMatches(matches);
  return { tier, score, ranges: mergeRanges(matches.map((m) => m.ranges)) };
}

function betterJoined(
  words: readonly string[],
  name: string,
  lower: string,
  best: NameMatch | null,
): NameMatch | null {
  let better = best;
  for (const form of joinedWordForms(words)) {
    const joined = scoreName(form, name, lower, false);
    if (joined !== null && isBetterMatch(joined, better)) better = joined;
  }
  return better;
}

function matchResultWords(words: readonly string[], name: string): NameMatch | null {
  const lower = name.toLowerCase();
  const matches: NameMatch[] = [];
  for (const word of words) {
    const match = scoreName(word, name, lower, false);
    if (match === null) return null;
    matches.push(match);
  }

  const best = combinedMatch(matches);
  if (words.length === 1 || best.tier === TIER_EXACT) return best;
  return betterJoined(words, name, lower, best);
}

export interface PanoramaMatch {
  item: PanoramaPanel;
  tier: number;
  nameRanges?: readonly number[];
}

interface ScoredItem {
  item: PanoramaPanel;
  match: NameMatch;
}

function rankMatches(scored: ScoredItem[]): PanoramaMatch[] {
  scored.sort((a, b) => a.match.tier - b.match.tier || a.match.score - b.match.score);
  return scored.map(({ item, match }) => ({ item, tier: match.tier, nameRanges: match.ranges }));
}

export function searchPanoramaResults(
  lookups: PanoramaLookups,
  parsed: ParsedPanoramaSearch,
  options: PanoramaFilterOptions = {},
): PanoramaMatch[] {
  const tagged = filterByTags(lookups, parsed, options);
  const { nameWords } = parsed;
  if (nameWords.length === 0) return tagged.map((item) => ({ item, tier: TIER_EXACT }));

  const found: ScoredItem[] = [];
  for (const item of tagged) {
    const match = matchResultWords(nameWords, item.name);
    if (match !== null) found.push({ item, match });
  }
  return rankMatches(found);
}

export function setPanoramaSearchTag(
  search: string,
  tag: string,
  value: string,
  state: TagState,
): string {
  const lowerValue = value.toLowerCase();
  const words = joinLoneTags(search.split(/\s+/), isLonePanoramaTag, isPanoramaFilterWord)
    .filter((w) => {
      const lower = w.toLowerCase();
      return lower !== `${tag}${lowerValue}` && lower !== `-${tag}${lowerValue}`;
    })
    .filter(Boolean);

  if (state === "include") {
    words.push(`${tag}${value}`);
  } else if (state === "exclude") {
    words.push(`-${tag}${value}`);
  }

  return words.join(" ");
}

export function stripPanoramaFilters(search: string): string {
  const words = joinLoneTags(search.split(/\s+/), isLonePanoramaTag, isPanoramaFilterWord);
  return words.filter((w) => w && !isPanoramaFilterWord(w.toLowerCase())).join(" ");
}

export function getPanoramaTagState(
  parsed: ParsedPanoramaSearch,
  tag: PanoramaFilterTag,
  value: string,
): TagState {
  const lower = value.toLowerCase();
  const lists: Record<PanoramaFilterTag, [string[], string[]]> = {
    "module:": [parsed.modules, parsed.notModules],
    "parent:": [parsed.parents, parsed.notParents],
    "attribute:": [parsed.attributes, parsed.notAttributes],
    "reserved:": [parsed.reserved, parsed.notReserved],
  };
  const [include, exclude] = lists[tag];
  if (include.includes(lower)) return "include";
  if (exclude.includes(lower)) return "exclude";
  return "off";
}

const NEXT_TAG_STATE: Record<PanoramaFilterTag, Record<TagState, TagState>> = {
  "module:": { off: "include", include: "off", exclude: "off" },
  "parent:": { off: "include", include: "off", exclude: "off" },
  "attribute:": { off: "include", include: "exclude", exclude: "off" },
  "reserved:": { off: "include", include: "off", exclude: "off" },
};

export function nextPanoramaTagState(tag: PanoramaFilterTag, state: TagState): TagState {
  return NEXT_TAG_STATE[tag][state];
}

export function panoramaCountsText(stats: PanoramaStats, total: number): string {
  if (stats.reservedCount === 0) return `${total.toLocaleString("en-US")} panel types`;
  return `${total.toLocaleString("en-US")} panel types, ${stats.reservedCount.toLocaleString("en-US")} reserved`;
}
