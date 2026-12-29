import { useContext, type CSSProperties } from "react";
import { styled } from "@linaria/react";
import type { PanoramaPanel } from "../../data/types";
import {
  comparePanoramaPanels,
  panoramaInOtherGame,
  panoramaParentChain,
} from "../../data/panorama";
import { dumpFileUrl, getGameDef, GAME_LIST } from "../../games-list";
import { DeclarationsContext, panoramaPath } from "../schema/DeclarationsContext";
import { GameIcon, KindIcon } from "../kind-icon/KindIcon";
import { Link } from "../Link";
import { CardBody, InlineList, PageHeader, PageTitle, Pill, PillDot } from "../schema/styles";
import { Detail, DetailsCard } from "../schema/Detail";
import { GitHubButton, TitledCard } from "../schema/Cards";
import { PanoramaAttributes } from "./PanoramaAttributes";
import { tip } from "../Tooltip";

export function PanoramaPanelView({ panel }: { panel: PanoramaPanel }) {
  const context = useContext(DeclarationsContext);
  const { game, panoramaByName, panoramaChildren, panoramaExclusive, otherPanoramaByName } =
    context;
  const chain = panoramaParentChain(context, panel);
  const children = panoramaChildren.get(`${panel.module}/${panel.name}`) ?? [];
  const sameName = (panoramaByName.get(panel.name) ?? []).filter((p) => p.module !== panel.module);
  const otherGames = GAME_LIST.flatMap((g) => {
    const byName = otherPanoramaByName.get(g.id);
    if (!byName) return [];
    const match = panoramaInOtherGame(byName, panel);
    if (!match) return [];
    return [{ gameId: g.id, gameName: g.name, match, status: comparePanoramaPanels(panel, match) }];
  });
  const dumpUrl = dumpFileUrl(game, `panorama/${panel.module}.txt`);
  const gameName = getGameDef(game).name;
  const exclusive = panoramaExclusive.has(panel);

  return (
    <>
      <Breadcrumb>
        <Link to={panoramaPath(game)}>{gameName}</Link>
        <span>›</span>
        <Link to={panoramaPath(game)}>{panel.module}</Link>
        {chain.map((parent) => (
          <span key={parent.name}>
            <span>›</span>
            <Link to={panoramaPath(game, parent.module, parent.name)}>{parent.name}</Link>
          </span>
        ))}
        <span>›</span>
        <span>{panel.name}</span>
      </Breadcrumb>
      <PageHeader>
        <PageTitle>
          <KindIcon kind="panel" size={24} />
          {panel.name}
        </PageTitle>
        {panel.factory ? (
          <Pill>creatable</Pill>
        ) : (
          <Pill {...tip("This panel cannot be created from XML.")}>reserved</Pill>
        )}
        {exclusive && (
          <Pill
            {...tip(
              "Only in this game, none of the other games here have a panel type by this name.",
            )}
          >
            <GameIcon game={game} />
            exclusive
          </Pill>
        )}
        {dumpUrl && (
          <GitHubButton
            href={dumpUrl}
            title={`View panorama/${panel.module}.txt on GitHub`}
            label="Source"
          />
        )}
      </PageHeader>
      <DetailsCard>
        <Detail label="Module">{panel.module}</Detail>
        {chain.length > 0 && (
          <Detail label="Inherits">
            <InlineList>
              {/* Nearest first, like reading up the inheritance */}
              {chain.toReversed().map((parent) => (
                <Link
                  key={parent.name}
                  to={panoramaPath(game, parent.module, parent.name)}
                  title={`${parent.name} in ${parent.module}`}
                >
                  <KindIcon kind="inherited-class" />
                  {parent.name}
                </Link>
              ))}
            </InlineList>
          </Detail>
        )}
        {(sameName.length > 0 || otherGames.length > 0) && (
          <Detail label="Also in">
            <InlineList>
              {sameName.map((other) => (
                <Link
                  key={other.module}
                  to={panoramaPath(game, other.module, other.name)}
                  title={`${other.name} in ${other.module}`}
                >
                  <KindIcon kind="module" />
                  {other.module}
                </Link>
              ))}
              {otherGames.map(({ gameId, gameName: otherName, match, status }) => (
                <span key={gameId}>
                  <Link
                    to={panoramaPath(gameId, match.module, match.name)}
                    {...(status === "identical" ? tip("Identical in this game.") : {})}
                  >
                    <GameIcon game={gameId} />
                    {otherName}
                  </Link>
                  {status === "differs" && (
                    <Pill
                      style={{ "--dot": "var(--cross-game-differs)" } as CSSProperties}
                      {...tip(
                        "Its parent, factory, or XML attributes differ.",
                        "var(--cross-game-differs)",
                      )}
                    >
                      <PillDot />
                      differs
                    </Pill>
                  )}
                </span>
              ))}
            </InlineList>
          </Detail>
        )}
      </DetailsCard>
      <PanoramaAttributes key={`${panel.module}/${panel.name}`} panel={panel} />
      {children.length > 0 && (
        <TitledCard title="Derived panel types" icon="derived-class">
          <CardBody>
            <InlineList>
              {children.map((child) => (
                <Link key={child.name} to={panoramaPath(game, child.module, child.name)}>
                  {child.name}
                  {!child.factory && " (reserved)"}
                </Link>
              ))}
            </InlineList>
          </CardBody>
        </TitledCard>
      )}
    </>
  );
}

const Breadcrumb = styled.nav`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  margin: 16px 0 10px 4px;
  font-size: 13px;
  color: var(--text-dim);

  a {
    color: var(--text-dim);
    text-decoration: none;

    &:hover {
      color: var(--highlight);
    }
  }
`;
