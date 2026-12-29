import { useEffect } from "react";
import { useNavigate, useParams } from "react-router";
import type { MetaFunction } from "react-router";
import { DEFAULT_GAME, gameIdFrom, getGameDef, canonicalUrl, pageMeta } from "../games-list";
import { getGameContext } from "../data/derived";
import { getPanoramaPanel } from "../data/panorama";
import { panoramaPath, schemaPath } from "../components/schema/DeclarationsContext";
import PanoramaPage from "../components/panorama/PanoramaPage";
import { getPanoramaStats, panoramaCountsText } from "../utils/panorama-filtering";

export const meta: MetaFunction = ({ params }) => {
  const game = gameIdFrom(params.game);
  let title = "Panorama Panel Types - Source 2 Schema Explorer";
  let description = "Panorama panel types, parent types, and XML attributes.";
  if (game) {
    const gameName = getGameDef(game).name;
    const context = getGameContext(game);
    const { metadata, panoramaPanels } = context;
    if (params.module && params.name) {
      const panel = getPanoramaPanel(context, params.module, params.name);
      title = panel
        ? `${panel.name} - ${panel.module} - ${gameName} Panorama`
        : `${params.name} - ${params.module} - ${gameName} Panorama`;
      if (panel) {
        const kind = panel.factory ? "panel type" : "reserved panel name";
        const parent = panel.parent ? `, parent ${panel.parent}` : "";
        const attrs =
          panel.attributes.length > 0 ? `, attributes ${panel.attributes.join(", ")}` : "";
        description = `${panel.name} is a ${kind} in ${panel.module} for ${gameName}${parent}${attrs}.`;
      }
      return pageMeta(
        title,
        description,
        canonicalUrl(params.game, "panorama", params.module, params.name),
      );
    }

    title = `${gameName} Panorama Panel Types`;
    if (metadata.versionDate) title += ` (${metadata.versionDate})`;
    const counts = panoramaCountsText(getPanoramaStats(context), panoramaPanels.length);
    description = `${counts} in ${gameName}, with parent types, reserved names, and the XML attributes each factory lists.`;
  }

  return pageMeta(title, description, canonicalUrl(params.game, "panorama"));
};

export default function PanoramaRoute() {
  const {
    game: gameParam,
    module,
    name,
  } = useParams<{
    game: string;
    module: string;
    name: string;
  }>();
  const game = gameIdFrom(gameParam) ?? DEFAULT_GAME;
  const context = getGameContext(game);
  const navigate = useNavigate();
  const hasPanels = context.panoramaPanels.length > 0;
  const validGame = gameParam === game && hasPanels;
  const panel = module && name ? getPanoramaPanel(context, module, name) : undefined;
  const validPanel = !module || panel != null;

  // Unknown games and games without panel data go to the schemas page. An unknown panel goes
  // to the list, or to the same name in another module
  useEffect(() => {
    if (!validGame) {
      void navigate(schemaPath(game), { replace: true });
      return;
    }
    if (validPanel) return;
    if (name) {
      const match = context.panoramaByName.get(name)?.[0];
      if (match) {
        void navigate(panoramaPath(game, match.module, match.name), { replace: true });
        return;
      }
    }
    void navigate(panoramaPath(game), { replace: true });
  }, [validGame, validPanel, game, name, context, navigate]);

  return <PanoramaPage context={context} />;
}
