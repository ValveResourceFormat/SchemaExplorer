import { useCallback, useLayoutEffect, useRef } from "react";
import type { PanoramaMatch, PanoramaFilterTag } from "../../utils/panorama-filtering";
import { useWindowList } from "../useWindowList";
import { ListCard } from "../console/styles";
import type { RowPosition } from "../console/useFirstInteraction";
import { PanoramaRow, panoramaRowKey } from "./PanoramaRow";

const ROW_HEIGHT = 34;
const ROW_HEIGHT_WITH_ATTRS = 52;

export function VirtualPanoramaList({
  items,
  restorePosition,
  onFilter,
  filteredModules,
}: {
  items: PanoramaMatch[];
  restorePosition: RowPosition | null;
  onFilter: (tag: PanoramaFilterTag, value: string) => void;
  filteredModules: string[];
}) {
  const estimateSize = useCallback(
    (i: number) => (items[i].item.attributes.length > 0 ? ROW_HEIGHT_WITH_ATTRS : ROW_HEIGHT),
    [items],
  );
  const getItemKey = useCallback((i: number) => panoramaRowKey(items[i].item), [items]);

  const { listRef, virtualizer, itemTop } = useWindowList<HTMLUListElement>({
    listKey: items,
    count: items.length,
    estimateSize,
    getItemKey,
  });

  const restoredRef = useRef(false);
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!restorePosition || !list || restoredRef.current) return;
    restoredRef.current = true;
    let offset = 0;
    for (let i = 0; i < restorePosition.index; i++) offset += estimateSize(i);
    const listTop = list.getBoundingClientRect().top + window.scrollY;
    window.scrollTo(0, listTop + offset - restorePosition.top);
  }, [restorePosition, estimateSize, listRef]);

  return (
    <ListCard ref={listRef} style={{ height: virtualizer.getTotalSize() }}>
      {virtualizer.getVirtualItems().map((virtualRow) => {
        const row = items[virtualRow.index];
        return (
          <PanoramaRow
            key={virtualRow.key}
            rowRef={virtualizer.measureElement}
            index={virtualRow.index}
            top={itemTop(virtualRow)}
            item={row.item}
            nameRanges={row.nameRanges}
            onFilter={onFilter}
            filteredModules={filteredModules}
          />
        );
      })}
    </ListCard>
  );
}
