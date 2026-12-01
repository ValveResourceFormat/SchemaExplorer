import { useContext } from "react";
import { NavLink } from "../Link";
import { styled } from "@linaria/react";
import { KindIcon } from "../kind-icon/KindIcon";
import { Declaration } from "../../data/types";
import { DeclarationsContext, schemaPath } from "../schema/DeclarationsContext";
import { sidebarRow, sidebarRowSelected } from "./sidebar-styles";
import { chevronBefore } from "../chevron-styles";

// @ts-expect-error Linaria styled() doesn't support ForwardRefExoticComponent
const SidebarLink = styled(NavLink)`
  ${sidebarRow}

  &.active {
    ${sidebarRowSelected}
  }
`;

const SidebarName = styled.span`
  display: flex;
  min-width: 0;
`;

const NameHead = styled.span`
  overflow: hidden;
  text-overflow: ellipsis;
`;

const NameTail = styled.span`
  flex-shrink: 0;
`;

/**
 * The sidebar cuts long names in the middle, since many differ only at the end, like
 * C_DOTA_Ability_Special_Bonus_Unique_Drow_Ranger_1 to _8
 */
const NAME_TAIL = 10;

export const DeclarationSidebarElement = ({
  declaration,
  onClick,
}: {
  declaration: Declaration;
  onClick?: () => void;
}) => {
  const { game } = useContext(DeclarationsContext);
  const { name } = declaration;
  return (
    <SidebarLink to={schemaPath(game, declaration.module, name)} onClick={onClick}>
      <KindIcon kind={declaration.kind} />
      <SidebarName>
        <NameHead>{name.slice(0, -NAME_TAIL)}</NameHead>
        <NameTail>{name.slice(-NAME_TAIL)}</NameTail>
      </SidebarName>
    </SidebarLink>
  );
};

/** A collapsible group's header. Its name lines up with the rows' names below it */
export const SidebarGroupHeader = styled.button`
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  min-width: 0;
  height: 28px;
  padding: 0 8px 0 10px;
  border: none;
  background: var(--sidebar);
  font-size: 14px;
  font-weight: 600;
  text-align: left;
  white-space: nowrap;
  color: var(--text-dim);
  cursor: pointer;
  user-select: none;
  overflow: hidden;
  outline-offset: -2px;

  &:hover {
    color: var(--text);
  }

  ${chevronBefore}

  @media (max-width: 767px) {
    height: 36px;
  }
`;

/** A dim count at the end of a row */
export const SidebarCount = styled.span`
  margin-left: auto;
  padding-left: 8px;
  font-weight: 400;
  color: var(--text-dim);
  font-variant-numeric: tabular-nums;
`;

export const SidebarWrapper = styled.nav`
  grid-column: 1;
  grid-row: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  min-width: 0;
  padding: 6px 8px 4px 10px;
  border-right: 1px solid var(--group-border);
  background-color: var(--sidebar);
  position: sticky;
  top: var(--navbar-height);
  height: calc(100dvh - var(--navbar-height));
  align-self: start;

  @media (max-width: 767px) {
    height: auto;
    flex: 1;
    min-height: 0;
    align-self: stretch;
    overflow: hidden auto;
    overscroll-behavior: contain;
  }
`;

export const SidebarList = styled.div`
  flex: 1;
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: color-mix(in srgb, var(--highlight) 33%, transparent) transparent;

  /* The drawer scrolls the list along with the controls */
  @media (max-width: 767px) {
    flex: none;
    overflow: visible;
  }
`;
