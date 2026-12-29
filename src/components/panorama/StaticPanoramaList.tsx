import React, { useContext } from "react";
import { styled } from "@linaria/react";
import type { PanoramaMatch } from "../../utils/panorama-filtering";
import { ListCard } from "../console/styles";
import { PanoramaRow, panoramaRowKey } from "./PanoramaRow";
import type { GameId } from "../../games-list";
import { DeclarationsContext, panoramaPath } from "../schema/DeclarationsContext";

const STATIC_FULL_ROWS = 40;

const StaticListCard = styled(ListCard)`
  > li {
    content-visibility: auto;
    contain-intrinsic-size: auto 52px;
  }

  > li:not([class]) {
    padding: 6px 12px 6px 36px;
    border-bottom: 1px solid var(--row-line);
    font-size: 14px;
    color: var(--text-dim);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;

    > a {
      font-weight: 600;
      font-size: 15px;
      color: var(--text);
      text-decoration: none;
    }
  }
`;

export function StaticPanoramaList({
  listRef,
  items,
  gameId,
}: {
  listRef?: React.RefObject<HTMLUListElement | null>;
  items: PanoramaMatch[];
  gameId?: GameId;
}) {
  const { game } = useContext(DeclarationsContext);
  const id = gameId ?? game;

  return (
    <StaticListCard ref={listRef}>
      {items.map(({ item, nameRanges }, i) =>
        i < STATIC_FULL_ROWS ? (
          <PanoramaRow
            key={panoramaRowKey(item)}
            item={item}
            nameRanges={nameRanges}
            gameId={gameId}
          />
        ) : (
          <li key={panoramaRowKey(item)}>
            <a href={panoramaPath(id, item.module, item.name)}>{item.name}</a>
            {item.parent && ` : ${item.parent}`}
          </li>
        ),
      )}
    </StaticListCard>
  );
}
