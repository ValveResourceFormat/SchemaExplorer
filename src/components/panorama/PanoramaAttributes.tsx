import { useContext, useMemo, useState, type CSSProperties } from "react";
import { styled } from "@linaria/react";
import type { PanoramaPanel } from "../../data/types";
import { buildInheritedAttributeGroups } from "../../data/panorama";
import { DeclarationsContext, panoramaPath } from "../schema/DeclarationsContext";
import { KindIcon } from "../kind-icon/KindIcon";
import { Link } from "../Link";
import { Band, BandGroup, Pill, Row, Table, TableHead } from "../schema/styles";
import { CollapsedInheritedRow, TitledCard } from "../schema/Cards";
import { InheritedSwitch } from "../schema/InheritedSwitch";
import { RowIcon } from "../schema/RowIcon";

export function PanoramaAttributes({ panel }: { panel: PanoramaPanel }) {
  const context = useContext(DeclarationsContext);
  const own = panel.attributes;
  // Farthest first, so the rows read from the root down to this type
  const groups = useMemo(
    () => buildInheritedAttributeGroups(context, panel).toReversed(),
    [context, panel],
  );
  const [showInherited, setShowInherited] = useState(false);

  if (own.length === 0 && groups.length === 0) return null;

  const hasRows = own.length > 0 || showInherited;
  const ownRows = own.map((name) => <AttributeRow key={name} name={name} />);

  return (
    <TitledCard
      title="XML attributes"
      icon="keyvalue"
      actions={
        groups.length > 0 && (
          <InheritedSwitch
            label="XML attributes"
            showInherited={showInherited}
            onChange={setShowInherited}
          />
        )
      }
    >
      <Table style={{ "--cols": "minmax(0, 1fr)" } as CSSProperties}>
        {hasRows && (
          <TableHead>
            <span>Name</span>
          </TableHead>
        )}
        {showInherited
          ? groups.map((g) => (
              <BandGroup key={`${g.panel.module}/${g.panel.name}`}>
                <InheritedBand panel={g.panel} />
                {g.entries.map((entry) => (
                  <AttributeRow
                    key={entry.name}
                    name={entry.name}
                    declaredBy={g.panel}
                    overriddenBy={entry.overriddenBy}
                  />
                ))}
              </BandGroup>
            ))
          : groups.length > 0 && (
              <CollapsedInheritedRow
                label="Inherited XML attributes"
                onShow={() => setShowInherited(true)}
              />
            )}
        {showInherited && own.length > 0 ? (
          <BandGroup>
            <Band>
              <KindIcon kind="panel" />
              <strong>{panel.name}</strong>
            </Band>
            {ownRows}
          </BandGroup>
        ) : (
          ownRows
        )}
      </Table>
    </TitledCard>
  );
}

function InheritedBand({ panel }: { panel: PanoramaPanel }) {
  const { game } = useContext(DeclarationsContext);
  return (
    <Band>
      <KindIcon kind="inherited-class" />
      <Link to={panoramaPath(game, panel.module, panel.name)}>{panel.name}</Link>
    </Band>
  );
}

function AttributeRow({
  name,
  declaredBy,
  overriddenBy,
}: {
  name: string;
  declaredBy?: PanoramaPanel;
  overriddenBy?: PanoramaPanel;
}) {
  const { game } = useContext(DeclarationsContext);
  const target = declaredBy ? panoramaPath(game, declaredBy.module, declaredBy.name) : undefined;

  return (
    <Row data-overridden={overriddenBy ? true : undefined}>
      <NameCell>
        <span>
          <RowIcon kind="keyvalue" />
          {declaredBy && target ? (
            <InheritedName to={target} title={`Declared by ${declaredBy.name}`}>
              {name}
            </InheritedName>
          ) : (
            name
          )}
        </span>
        {overriddenBy && <Pill>overridden by {overriddenBy.name}</Pill>}
      </NameCell>
    </Row>
  );
}

const NameCell = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 2px 8px;
  min-width: 0;
  overflow-wrap: anywhere;
`;

const InheritedName = styled(Link)`
  color: var(--text);
  text-decoration: none;

  &:hover {
    text-decoration: underline;
    text-decoration-color: var(--text-dim);
  }
`;
