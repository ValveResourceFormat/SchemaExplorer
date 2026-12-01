import React, { useEffect, useLayoutEffect, useMemo } from "react";
import { flushSync } from "react-dom";
import { Links, Meta, Outlet, Scripts, ScrollRestoration, useParams } from "react-router";
import { styled } from "@linaria/react";
import { AppContext } from "./components/AppContext";
import { TooltipHost } from "./components/Tooltip";
import {
  BASE_PATH,
  SITE_NAME,
  SITE_ORIGIN,
  canonicalUrl,
  gameIdFrom,
  getGameDef,
} from "./games-list";
import { getGameContext } from "./data/derived";
import { buildComponentEmbed } from "./utils/discord-embed";
import ogImage from "./source2viewer.png";
import searchPrehydrate from "./search-prehydrate.js?url";
import manropeFont from "./fonts/Manrope.woff2?url";
import "./global.css";

const OG_IMAGE_URL = SITE_ORIGIN + ogImage;
/** The browser chrome and phone status bar match the navbar, which is --background in global.css */
const THEME_COLORS = { light: "#f8f9fb", dark: "#0c131d" };
const THEME_STORAGE_KEY = "theme";
const SYSTEM_DARK_QUERY = "(prefers-color-scheme:dark)";

// Custom Discord link preview for declaration pages. It must be in the prerendered HTML
function DiscordComponentEmbed() {
  const { game: gameParam, module, scope } = useParams();
  const game = gameIdFrom(gameParam);
  if (!game || !module || !scope) return null;

  const decl = getGameContext(game).declarations.get(module)?.get(scope);
  if (!decl) return null;

  const json = buildComponentEmbed(decl, {
    siteName: SITE_NAME,
    gameName: getGameDef(game).name,
    url: canonicalUrl(game, module, scope),
    imageUrl: OG_IMAGE_URL,
  });

  return (
    <script
      id="discord:component-embed"
      type="application/json"
      dangerouslySetInnerHTML={{ __html: json }}
    />
  );
}

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content={SITE_NAME} />
        <meta property="og:image" content={OG_IMAGE_URL} />
        <meta
          name="theme-color"
          media="(prefers-color-scheme: light)"
          content={THEME_COLORS.light}
        />
        <meta name="theme-color" media="(prefers-color-scheme: dark)" content={THEME_COLORS.dark} />
        <link
          rel="preload"
          href={manropeFont}
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link rel="sitemap" href="/SchemaExplorer/sitemap.xml" />
        <link
          rel="alternate"
          type="text/plain"
          href={`${BASE_PATH}/llms.txt`}
          title="Machine-readable schema data (llms.txt)"
        />
        <Meta />
        <Links />
        <DiscordComponentEmbed />
        <script
          dangerouslySetInnerHTML={{
            __html: `var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t==="dark"||(t!=="light"&&matchMedia("${SYSTEM_DARK_QUERY}").matches))document.documentElement.setAttribute("data-theme","dark")`,
          }}
        />
      </head>
      <body>
        {children}
        <TooltipHost />
        <script src={searchPrehydrate} />
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

function applyTheme(dark: boolean) {
  document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
  // The theme picked on the site can differ from the system one the media queries follow
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
    meta.setAttribute("content", dark ? THEME_COLORS.dark : THEME_COLORS.light);
  }
}

const AppWrapper = styled.div`
  display: flex;
  flex-flow: column;
  min-height: 100dvh;
  background-color: var(--background);
  color: var(--text);
`;

export function HydrateFallback() {
  return null;
}

/** Whether the dark theme shows, from the stored theme or else the system one */
function resolveDarkmode() {
  const t = localStorage.getItem(THEME_STORAGE_KEY);
  return t === "dark" || (t !== "light" && matchMedia(SYSTEM_DARK_QUERY).matches);
}

/** Centres the theme reveal circle on the button and sizes it to reach the farthest corner */
function setRevealOrigin(button: Element) {
  const rect = button.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));

  const style = document.documentElement.style;
  style.setProperty("--theme-reveal-origin", `${x}px ${y}px`);
  style.setProperty("--theme-reveal-radius", `${radius}px`);
}

export default function Root() {
  const [darkmode, setDarkmode] = React.useState(() => {
    if (typeof window === "undefined") return false;
    return resolveDarkmode();
  });

  useLayoutEffect(() => {
    applyTheme(darkmode);
  }, [darkmode]);

  // The system theme applies while no theme is stored
  useEffect(() => {
    const systemDark = matchMedia(SYSTEM_DARK_QUERY);
    const follow = () => setDarkmode(resolveDarkmode());
    systemDark.addEventListener("change", follow);
    return () => systemDark.removeEventListener("change", follow);
  }, []);

  const appContext = useMemo(
    () => ({
      darkmode,
      toggleDarkmode(button: Element) {
        const dark = !darkmode;

        // A theme equal to the system one is not stored, so the site follows the system again
        if (dark === matchMedia(SYSTEM_DARK_QUERY).matches) {
          localStorage.removeItem(THEME_STORAGE_KEY);
        } else {
          localStorage.setItem(THEME_STORAGE_KEY, dark ? "dark" : "light");
        }

        setRevealOrigin(button);

        // The layout effect applies the theme inside the flush
        document.startViewTransition({
          update: () => flushSync(() => setDarkmode(dark)),
          types: ["theme"],
        });
      },
    }),
    [darkmode],
  );

  return (
    <AppContext.Provider value={appContext}>
      <AppWrapper>
        <Outlet />
      </AppWrapper>
    </AppContext.Provider>
  );
}
