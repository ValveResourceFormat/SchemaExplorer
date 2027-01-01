import React, {
  useCallback,
  useContext,
  useDeferredValue,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import { useNavigate, useParams } from "react-router";
import { styled } from "@linaria/react";
import { getGameContext, type GameContext } from "../../data/derived";
import { getPanoramaPanel } from "../../data/panorama";
import { GAME_LIST, dumpFileUrl, getGameDef, type GameId } from "../../games-list";
import { buildHash, useHashParam, useHydrated } from "../../utils/filtering";
import { countBy } from "../../utils/collections";
import {
  getPanoramaStats,
  getPanoramaTagState,
  nextPanoramaTagState,
  panoramaCountsText,
  parsePanoramaSearch,
  searchPanoramaResults,
  setPanoramaSearchTag,
  stripPanoramaFilters,
  type PanoramaFilterTag,
  type PanoramaKind,
  type PanoramaMatch,
  type ParsedPanoramaSearch,
} from "../../utils/panorama-filtering";
import { DeclarationsContext } from "../schema/DeclarationsContext";
import { PageTitle } from "../schema/styles";
import { SearchContext } from "../search/SearchContext";
import { PageProviders, PageShell } from "../layout/PageShell";
import { ContentWrapper, OtherGameHeading, SiteFooter, TextMessage } from "../layout/Content";
import { GitHubButton } from "../schema/Cards";
import { PanoramaShow, PanoramaSidebar } from "./PanoramaSidebar";
import { StaticPanoramaList } from "./StaticPanoramaList";
import { VirtualPanoramaList } from "./VirtualPanoramaList";
import { PanoramaPanelView } from "./PanoramaPanelView";
import { useFirstInteraction } from "../console/useFirstInteraction";

export default function PanoramaPage({ context }: { context: GameContext }) {
  return (
    <PageProviders context={context} section="panorama">
      <PanoramaLayout />
    </PageProviders>
  );
}

function PanoramaLayout() {
  const filters = usePanoramaFilters();
  const { module, name } = useParams();
  const detail = Boolean(module && name);

  return (
    <PageShell
      section="panorama"
      count={detail ? undefined : filters.visible.length.toLocaleString("en-US")}
      show={detail ? undefined : <PanoramaShow filters={filters} />}
      sidebar={() => (detail ? <PanoramaDetailSidebar /> : <PanoramaSidebar filters={filters} />)}
    >
      {detail ? <PanoramaDetail /> : <PanoramaContent filters={filters} />}
    </PageShell>
  );
}

export type PanoramaFilters = ReturnType<typeof usePanoramaFilters>;

function inKind(
  matches: PanoramaMatch[],
  kind: PanoramaKind,
  exclusive: Set<PanoramaMatch["item"]>,
): PanoramaMatch[] {
  if (kind === "all") return matches;
  if (kind === "exclusive") return matches.filter(({ item }) => exclusive.has(item));
  const wantCreatable = kind === "creatable";
  return matches.filter(({ item }) => item.factory === wantCreatable);
}

function moduleMatches(module: string, value: string, known: boolean): boolean {
  return known ? module === value : module.includes(value);
}

function inModules(
  matches: PanoramaMatch[],
  modules: string[],
  notModules: string[],
  knownModules: Map<string, number>,
): PanoramaMatch[] {
  if (modules.length === 0 && notModules.length === 0) return matches;
  return matches.filter(({ item }) => {
    if (
      modules.length > 0 &&
      !modules.some((m) => moduleMatches(item.module, m, knownModules.has(m)))
    ) {
      return false;
    }
    if (notModules.some((m) => moduleMatches(item.module, m, knownModules.has(m)))) return false;
    return true;
  });
}

function usePanoramaFilters() {
  const context = useContext(DeclarationsContext);
  const { panoramaExclusive } = context;
  const { search } = useContext(SearchContext);
  const kindParam = useHashParam("kind");
  const kind: PanoramaKind =
    kindParam === "creatable" || kindParam === "reserved" || kindParam === "exclusive"
      ? kindParam
      : "all";

  const navigate = useNavigate();
  const stats = getPanoramaStats(context);
  const deferredSearch = useDeferredValue(search);
  const parsed = useMemo(() => parsePanoramaSearch(deferredSearch), [deferredSearch]);

  const { visible, kindCounts, moduleCounts } = useMemo(() => {
    const found = searchPanoramaResults(context, parsed, { ignoreModules: true });
    const allKinds = inModules(found, parsed.modules, parsed.notModules, stats.modules);
    let creatable = 0;
    let exclusive = 0;
    for (const { item } of allKinds) {
      if (item.factory) creatable++;
      if (panoramaExclusive.has(item)) exclusive++;
    }
    const visible = inKind(allKinds, kind, panoramaExclusive);
    const moduleMatches =
      parsed.modules.length + parsed.notModules.length > 0
        ? inKind(found, kind, panoramaExclusive)
        : visible;
    return {
      visible,
      kindCounts: {
        all: allKinds.length,
        creatable,
        reserved: allKinds.length - creatable,
        exclusive,
      },
      moduleCounts: countBy(moduleMatches, ({ item }) => [item.module]),
    };
  }, [context, parsed, kind, stats.modules, panoramaExclusive]);

  const hashRef = useRef({ search, kindParam });
  useLayoutEffect(() => {
    hashRef.current = { search, kindParam };
  });

  const setHash = useCallback(
    (params: { kind?: string | null; search?: string }, replace = false) => {
      void navigate({ hash: buildHash(params) }, { replace, preventScrollReset: true });
    },
    [navigate],
  );

  const cycleTag = useCallback(
    (tag: PanoramaFilterTag, value: string) => {
      const { search, kindParam } = hashRef.current;
      const state = getPanoramaTagState(parsePanoramaSearch(search), tag, value);
      const next = nextPanoramaTagState(tag, state);
      setHash({ kind: kindParam, search: setPanoramaSearchTag(search, tag, value, next) });
    },
    [setHash],
  );

  const includeTag = useCallback(
    (tag: PanoramaFilterTag, value: string) => {
      const { search, kindParam } = hashRef.current;
      setHash({ kind: kindParam, search: setPanoramaSearchTag(search, tag, value, "include") });
    },
    [setHash],
  );

  const setKind = useCallback(
    (k: PanoramaKind) => {
      setHash({ kind: k === "all" ? null : k, search: hashRef.current.search });
    },
    [setHash],
  );

  const clearFilters = useCallback(
    () => setHash({ search: stripPanoramaFilters(hashRef.current.search) }),
    [setHash],
  );

  return useMemo(
    () => ({
      kind,
      parsed,
      stats,
      visible,
      kindCounts,
      moduleCounts,
      cycleTag,
      includeTag,
      setKind,
      clearFilters,
    }),
    [
      kind,
      parsed,
      stats,
      visible,
      kindCounts,
      moduleCounts,
      cycleTag,
      includeTag,
      setKind,
      clearFilters,
    ],
  );
}

function PanoramaIntro() {
  const context = useContext(DeclarationsContext);
  const { game, metadata, panoramaPanels } = context;
  const gameName = getGameDef(game).name;
  const stats = getPanoramaStats(context);

  let text = `${gameName} registers ${panoramaCountsText(stats, panoramaPanels.length)}`;
  if (metadata.revision > 0) text += ` in build ${metadata.revision} (${metadata.versionDate})`;
  text +=
    ". These are the XML type names, parent types, and attributes each factory lists. JavaScript methods and properties are not in the dump.";
  return <Intro>{text}</Intro>;
}

function PanoramaContent({ filters }: { filters: PanoramaFilters }) {
  const { game, metadata, panoramaPanels } = useContext(DeclarationsContext);
  const { search } = useContext(SearchContext);
  const { kind, parsed, visible, includeTag } = filters;

  const unfiltered = search === "" && kind === "all";
  const hydrated = useHydrated();
  const staticListRef = useRef<HTMLUListElement>(null);
  const interaction = useFirstInteraction(hydrated, staticListRef);
  const virtual = hydrated && (interaction != null || !unfiltered);
  const restorePosition = unfiltered ? (interaction?.position ?? null) : null;

  const gameName = getGameDef(game).name;
  const modules = [...new Set(panoramaPanels.map((p) => p.module))];

  const list = (
    <VirtualPanoramaList
      items={visible}
      restorePosition={restorePosition}
      onFilter={includeTag}
      filteredModules={parsed.modules}
    />
  );

  let body: React.ReactNode;
  if (visible.length === 0) {
    body = (
      <>
        <TextMessage>No results found</TextMessage>
        <OtherGamesPanoramaResults parsed={parsed} kind={kind} />
      </>
    );
  } else if (virtual) {
    body = list;
  } else {
    body = <StaticPanoramaList listRef={staticListRef} items={visible} />;
  }

  return (
    <ContentWrapper>
      <Header>
        <PageTitle>{gameName} Panorama Panel Types</PageTitle>
        <HeaderActions>
          {modules.map((module) => {
            const url = dumpFileUrl(game, `panorama/${module}.txt`);
            return (
              url && (
                <GitHubButton
                  key={module}
                  href={url}
                  title={`View panorama/${module}.txt on GitHub`}
                  label={`${module}.txt`}
                />
              )
            );
          })}
        </HeaderActions>
      </Header>
      <PanoramaIntro />
      {body}
      <SiteFooter metadata={metadata} />
    </ContentWrapper>
  );
}

function PanoramaDetail() {
  const context = useContext(DeclarationsContext);
  const { module, name } = useParams();
  const panel = module && name ? getPanoramaPanel(context, module, name) : undefined;
  if (!panel) return null;
  return (
    <ContentWrapper>
      <PanoramaPanelView panel={panel} />
      <SiteFooter metadata={context.metadata} />
    </ContentWrapper>
  );
}

function PanoramaDetailSidebar() {
  return null;
}

function OtherGamesPanoramaResults({
  parsed,
  kind,
}: {
  parsed: ParsedPanoramaSearch;
  kind: PanoramaKind;
}) {
  const { game } = useContext(DeclarationsContext);

  const results = useMemo(() => {
    const out: { gameId: GameId; found: PanoramaMatch[] }[] = [];
    if (
      parsed.nameWords.length === 0 &&
      parsed.parents.length === 0 &&
      parsed.attributes.length === 0 &&
      parsed.reserved.length === 0
    ) {
      return out;
    }
    for (const g of GAME_LIST) {
      if (g.id === game) continue;
      const context = getGameContext(g.id);
      if (context.panoramaPanels.length === 0) continue;
      const found = inKind(searchPanoramaResults(context, parsed), kind, context.panoramaExclusive);
      if (found.length > 0) out.push({ gameId: g.id, found: found.slice(0, 100) });
    }
    return out;
  }, [game, parsed, kind]);

  return (
    <>
      {results.map(({ gameId, found }) => (
        <React.Fragment key={gameId}>
          <OtherGameHeading gameId={gameId} />
          <StaticPanoramaList items={found} gameId={gameId} />
        </React.Fragment>
      ))}
    </>
  );
}

const Header = styled.div`
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 4px 12px;
  margin: 32px 0 0 4px;
`;

const HeaderActions = styled.div`
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-left: auto;
`;

const Intro = styled.p`
  margin: 8px 0 0 4px;
  font-size: 15px;
`;
