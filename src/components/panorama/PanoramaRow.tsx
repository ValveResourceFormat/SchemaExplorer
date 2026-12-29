import { memo, useContext } from "react";
import { styled } from "@linaria/react";
import type { PanoramaPanel } from "../../data/types";
import { HighlightRanges } from "../search/Highlight";
import { GameIcon, KindIcon } from "../kind-icon/KindIcon";
import { DeclarationsContext, panoramaPath } from "../schema/DeclarationsContext";
import { Pill } from "../schema/styles";
import { hover } from "../interaction-styles";
import { Link } from "../Link";
import { getGameContext } from "../../data/derived";
import type { GameId } from "../../games-list";
import type { PanoramaFilterTag } from "../../utils/panorama-filtering";
import { tip } from "../Tooltip";

export function panoramaRowKey(panel: PanoramaPanel): string {
  return `${panel.module}/${panel.name}`;
}

export const PanoramaRow = memo(function PanoramaRow({
  item,
  nameRanges,
  onFilter,
  filteredModules,
  gameId,
  rowRef,
  index,
  top,
}: {
  item: PanoramaPanel;
  nameRanges?: readonly number[];
  onFilter?: (tag: PanoramaFilterTag, value: string) => void;
  filteredModules?: string[];
  gameId?: GameId;
  rowRef?: (node: HTMLLIElement | null) => void;
  index?: number;
  top?: number;
}) {
  const { game } = useContext(DeclarationsContext);
  const rowGame = gameId ?? game;
  const to = panoramaPath(rowGame, item.module, item.name);
  const showModule = !filteredModules || filteredModules.length !== 1;
  const exclusive = getGameContext(rowGame).panoramaExclusive.has(item);

  return (
    <Row
      ref={rowRef}
      data-index={index}
      style={
        top != null
          ? {
              position: "absolute",
              top: 0,
              left: 0,
              width: "100%",
              transform: `translateY(${top}px)`,
            }
          : undefined
      }
    >
      <Line>
        <Name to={to}>
          <KindIcon kind="panel" />
          {nameRanges ? <HighlightRanges text={item.name} ranges={nameRanges} /> : item.name}
        </Name>
        {item.parent && (
          <Parent>
            : <Link to={panoramaPath(rowGame, item.module, item.parent)}>{item.parent}</Link>
          </Parent>
        )}
        <Chips>
          {showModule &&
            (onFilter ? (
              <ChipButton
                onClick={() => onFilter("module:", item.module)}
                title={`Filter by module:${item.module}`}
              >
                <KindIcon kind="module" />
                {item.module}
              </ChipButton>
            ) : (
              <Chip>
                <KindIcon kind="module" />
                {item.module}
              </Chip>
            ))}
          {!item.factory && (
            <Pill {...tip("This panel cannot be created from XML.")}>reserved</Pill>
          )}
          {exclusive && (
            <ExclusiveMark
              {...tip(
                "Only in this game, none of the other games here have a panel type by this name.",
              )}
            >
              <GameIcon game={rowGame} />
            </ExclusiveMark>
          )}
          {item.attributes.length > 0 && (
            <AttrCount>
              {item.attributes.length} {item.attributes.length === 1 ? "attribute" : "attributes"}
            </AttrCount>
          )}
        </Chips>
      </Line>
      {item.attributes.length > 0 && <Attrs>{item.attributes.join(" ")}</Attrs>}
    </Row>
  );
});

const Row = styled.li`
  padding: 6px 12px;
  border-bottom: 1px solid var(--row-line);
  word-break: normal;
  overflow-wrap: anywhere;

  &:last-child {
    border-bottom: none;
  }

  ${hover("background: var(--row-hover);")}
`;

const Line = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 8px;
  min-width: 0;
`;

const Name = styled(Link)`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
  font-size: 15px;
  color: var(--text);
  text-decoration: none;

  &:hover {
    text-decoration: underline;
    text-decoration-color: var(--text-dim);
  }
`;

const Parent = styled.span`
  font-size: 14px;
  color: var(--text-dim);

  a {
    color: var(--text);
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }
  }
`;

const Chips = styled.div`
  margin-left: auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;

  @media (max-width: 767px) {
    margin-left: 0;
    flex-basis: 100%;
    order: 10;
  }
`;

const chipStyles = `
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  line-height: 18px;
  padding: 0 6px;
  border-radius: 4px;
  border: 1px solid var(--group-border);
  background: var(--group-members);
  color: var(--text-dim);
  white-space: nowrap;
`;

const Chip = styled.span`
  ${chipStyles}
`;

const ChipButton = styled.button`
  ${chipStyles}
  cursor: pointer;
`;

const AttrCount = styled.span`
  font-size: 13px;
  color: var(--text-dim);
`;

const ExclusiveMark = styled.span`
  display: inline-flex;
  align-items: center;

  > svg {
    width: 16px;
    height: 16px;
    border-radius: 3px;
  }
`;

const Attrs = styled.div`
  margin: 2px 0 0 24px;
  font-size: 14px;
  color: var(--text-dim);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;
