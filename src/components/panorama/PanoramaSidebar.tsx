import { memo, useContext, useState } from "react";
import { styled } from "@linaria/react";
import {
  getPanoramaTagState,
  type PanoramaFilterTag,
  type ParsedPanoramaSearch,
  type TagState,
} from "../../utils/panorama-filtering";
import { SidebarCount, SidebarGroupHeader, SidebarList } from "../layout/Sidebar";
import { ShowGroup, ShowRow, ShowRowSpacer } from "../layout/SidebarTop";
import { sidebarRow, sidebarRowSelected } from "../layout/sidebar-styles";
import { GameIcon, KindIcon } from "../kind-icon/KindIcon";
import { DeclarationsContext } from "../schema/DeclarationsContext";
import type { PanoramaFilters } from "./PanoramaPage";

const KINDS = [
  { kind: "all", label: "All", icon: null },
  { kind: "creatable", label: "Creatable", icon: "panel" },
  { kind: "reserved", label: "Reserved", icon: "lock" },
  { kind: "exclusive", label: "Exclusive", icon: null },
] as const;

const MODULE_TITLE: Record<TagState, (value: string) => string> = {
  off: (v) => `Only show ${v}`,
  include: (v) => `Stop filtering by ${v}`,
  exclude: (v) => `Stop filtering by ${v}`,
};

export function PanoramaShow({ filters }: { filters: PanoramaFilters }) {
  const { kind, kindCounts, setKind } = filters;
  const { game, panoramaExclusive } = useContext(DeclarationsContext);
  return (
    <ShowGroup>
      {KINDS.map(({ kind: k, label, icon }) => {
        if (k === "exclusive" && panoramaExclusive.size === 0) return null;
        return (
          <ShowRow key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>
            {k === "exclusive" ? (
              <GameIcon game={game} />
            ) : icon ? (
              <KindIcon kind={icon} />
            ) : (
              <ShowRowSpacer />
            )}
            <span>{label}</span>
            <SidebarCount>{kindCounts[k].toLocaleString("en-US")}</SidebarCount>
          </ShowRow>
        );
      })}
    </ShowGroup>
  );
}

export const PanoramaSidebar = memo(function PanoramaSidebar({
  filters,
}: {
  filters: PanoramaFilters;
}) {
  const { kind, moduleCounts, stats, parsed, cycleTag, clearFilters } = filters;
  const hasFilters =
    kind !== "all" ||
    parsed.modules.length +
      parsed.notModules.length +
      parsed.parents.length +
      parsed.notParents.length +
      parsed.attributes.length +
      parsed.notAttributes.length +
      parsed.reserved.length +
      parsed.notReserved.length >
      0;

  return (
    <>
      <SidebarList>
        <TagGroup
          title="Modules"
          tag="module:"
          values={stats.sorted.modules}
          counts={moduleCounts}
          parsed={parsed}
          onToggle={cycleTag}
        />
      </SidebarList>
      {hasFilters && <ClearButton onClick={clearFilters}>Clear filters</ClearButton>}
    </>
  );
});

function Group({
  title,
  count,
  children,
}: {
  title: string;
  count?: number;
  children: React.ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  return (
    <>
      <SidebarGroupHeader
        data-collapsed={collapsed || undefined}
        aria-expanded={!collapsed}
        onClick={() => setCollapsed(!collapsed)}
      >
        {title}
        {count !== undefined && <SidebarCount>{count}</SidebarCount>}
      </SidebarGroupHeader>
      {!collapsed && <GroupItems>{children}</GroupItems>}
    </>
  );
}

function TagGroup({
  title,
  tag,
  values,
  counts,
  parsed,
  onToggle,
}: {
  title: string;
  tag: PanoramaFilterTag;
  values: string[];
  counts: Map<string, number>;
  parsed: ParsedPanoramaSearch;
  onToggle: (tag: PanoramaFilterTag, value: string) => void;
}) {
  return (
    <Group title={title} count={values.length}>
      {values.map((v) => {
        const state = getPanoramaTagState(parsed, tag, v);
        const count = counts.get(v) ?? 0;
        return (
          <FilterItem
            key={v}
            data-state={state}
            data-empty={count === 0 || undefined}
            aria-pressed={state === "include"}
            title={MODULE_TITLE[state](v)}
            onClick={() => onToggle(tag, v)}
          >
            <ShowRowSpacer />
            <ItemName>{v}</ItemName>
            <SidebarCount>{count.toLocaleString("en-US")}</SidebarCount>
          </FilterItem>
        );
      })}
    </Group>
  );
}

const GroupItems = styled.div`
  padding-bottom: 8px;
`;

const ItemName = styled.span`
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const FilterItem = styled.button`
  ${sidebarRow}

  &[data-empty] {
    color: var(--text-dim);
  }

  &[data-state="include"] {
    ${sidebarRowSelected}
  }
`;

const ClearButton = styled.button`
  flex-shrink: 0;
  margin: 8px 0;
  padding: 6px 10px;
  border-radius: 6px;
  border: 1px solid var(--group-border);
  background: var(--group);
  font-size: 14px;
  color: var(--text);
  cursor: pointer;

  &:hover {
    border-color: var(--highlight);
  }
`;
