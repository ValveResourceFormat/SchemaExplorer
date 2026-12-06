import { useContext } from "react";
import { styled } from "@linaria/react";
import { SpriteIcon, UiIcon } from "../kind-icon/KindIcon";
import { AppContext } from "../AppContext";
import { Link } from "../Link";
import { SearchBox } from "../search/SearchBox";
import type { SearchMode } from "../../utils/section-search";
import { hover } from "../interaction-styles";
import { iconButton } from "./sidebar-styles";

const HOME_URL = "https://s2v.app/";
const DISCORD_URL = "https://discord.gg/s9QQ7Wg7r4";
const GITHUB_URL = "https://github.com/ValveResourceFormat/SchemaExplorer";

/** The sites that share this header, with the current one marked */
export const SITE_LINKS = [
  { label: "Releases", to: "https://s2v.app/release/", current: false },
  { label: "Docs", to: "https://s2v.app/ValveResourceFormat/", current: false },
  { label: "Schema Explorer", to: "/", current: true },
];

export const WIKI_LINK = { label: "Wiki", to: "https://www.source2.wiki" };

export const NavBar = ({
  onMenuClick,
  section = "schemas",
}: {
  onMenuClick?: () => void;
  section?: SearchMode;
}) => {
  return (
    <Header>
      <Brand>
        <BrandHome href={HOME_URL} aria-label="Source 2 Viewer">
          <SpriteIcon id="s2v-logo" size={40} />
          <Wordmark>Source 2 Viewer</Wordmark>
        </BrandHome>
      </Brand>
      {onMenuClick && (
        <MenuButton onClick={onMenuClick} aria-label="Open sidebar">
          <UiIcon name="menu" />
        </MenuButton>
      )}
      <SiteLinks aria-label="Sites">
        {SITE_LINKS.map((site) => (
          <SiteLink key={site.label} to={site.to} aria-current={site.current ? "page" : undefined}>
            {site.label}
          </SiteLink>
        ))}
      </SiteLinks>
      <SiteArea>
        <NavBarSearchBox mode={section} />
        <IconLinks>
          <ExternalLinks>
            <WikiLink to={WIKI_LINK.to}>{WIKI_LINK.label}</WikiLink>
            <IconLink href={DISCORD_URL} aria-label="Discord" title="Discord">
              <SpriteIcon id="ki-discord" size={20} />
            </IconLink>
            <IconLink href={GITHUB_URL} aria-label="GitHub" title="GitHub">
              <SpriteIcon id="ki-github" size={20} />
            </IconLink>
          </ExternalLinks>
          <ThemeButton />
        </IconLinks>
      </SiteArea>
      <DownloadButton href={HOME_URL}>Download</DownloadButton>
    </Header>
  );
};

export function ThemeButton() {
  const { darkmode, toggleDarkmode } = useContext(AppContext);

  return (
    <ThemeToggle
      onClick={(event) => toggleDarkmode(event.currentTarget)}
      title={darkmode ? "Switch to light theme" : "Switch to dark theme"}
      aria-label="Toggle dark theme"
    >
      <SpriteIcon className="moon" id="moon" size={20} />
      <SpriteIcon className="sun" id="sun" size={20} />
    </ThemeToggle>
  );
}

const Header = styled.header`
  display: flex;
  align-items: center;
  gap: 16px;
  height: var(--navbar-height);
  padding: 0 20px 0 0;
  flex-shrink: 0;
  position: sticky;
  top: 0;
  z-index: 10;
  background-color: color-mix(in srgb, var(--sidebar) 80%, transparent);
  backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--group-border);

  @media (max-width: 767px) {
    gap: 8px;
    padding-right: 12px;
  }
`;

// As wide as the sidebar, with a short divider on its right edge
const Brand = styled.div`
  position: relative;
  display: flex;
  align-items: center;
  flex-shrink: 0;
  align-self: stretch;
  width: 256px;
  padding-left: 12px;
  font-size: 1.05rem;

  &::after {
    content: "";
    position: absolute;
    top: 50%;
    right: 0;
    width: 1px;
    height: 24px;
    translate: 0 -50%;
    background: var(--group-border);
  }

  @media (max-width: 767px) {
    width: 64px;
  }
`;

const BrandHome = styled.a`
  display: flex;
  align-items: center;
  gap: 0.6rem;
  color: var(--text);
  text-decoration: none;
`;

const Wordmark = styled.span`
  font-weight: 800;
  white-space: nowrap;

  @media (max-width: 767px) {
    display: none;
  }
`;

const SiteLink = styled(Link)`
  font-size: 0.875rem;
  font-weight: 500;
  line-height: 1.5;
  white-space: nowrap;
  color: var(--text-dim);
  text-decoration: none;

  ${hover("color: var(--text);")}

  &[aria-current="page"] {
    color: var(--highlight);
  }
`;

// The left margin makes up for the icons' negative margin
const WikiLink = styled(SiteLink)`
  display: flex;
  align-items: center;
  margin: 0 8px 0 4px;

  /* Arrow marking a link to another site */
  &::after {
    content: "";
    width: 11px;
    height: 11px;
    margin-left: 4px;
    background: currentColor;
    opacity: 0.7;
    mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M9 5v2h6.59L4 18.59 5.41 20 17 8.41V15h2V5H9z'/%3E%3C/svg%3E");
  }
`;

// Takes the width the links and buttons leave, with its content on the right
const SiteArea = styled.div`
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex: 1;
  min-width: 0;

  @media (max-width: 767px) {
    justify-content: flex-start;
  }
`;

// Header icons only change colour on hover
const headerIconButton = `
  ${iconButton}
  ${hover("background: transparent;")}
`;

const MenuButton = styled.button`
  ${headerIconButton}
  display: none;
  color: var(--text);

  @media (max-width: 767px) {
    display: grid;
  }
`;

const NavBarSearchBox = styled(SearchBox)`
  flex: 0 1 320px;
  min-width: 160px;
  margin-right: 16px;

  @media (max-width: 767px) {
    flex: 1;
    min-width: 0;
    max-width: 560px;
    margin-right: 0;
  }
`;

// Starts 20px after the brand, 16px of it the header's gap
const SiteLinks = styled.nav`
  display: flex;
  gap: 1.25rem;
  margin-left: 4px;

  @media (max-width: 767px) {
    display: none;
  }
`;

// Negative margin offsets the buttons' 8px padding around the icons
const IconLinks = styled.div`
  display: flex;
  align-items: center;
  margin: 0 -4px;

  /* Pulls the last icon to the bar's padding */
  @media (max-width: 960px) {
    margin-right: -8px;
  }

  @media (max-width: 767px) {
    display: none;
  }
`;

const ExternalLinks = styled.div`
  display: flex;
  align-items: center;

  @media (max-width: 1100px) {
    display: none;
  }
`;

// Shows the moon or sun icon by theme in CSS
const ThemeToggle = styled.button`
  ${headerIconButton}

  [data-theme="dark"] & > .sun,
  :root:not([data-theme="dark"]) & > .moon {
    display: none;
  }
`;

const IconLink = styled.a`
  ${headerIconButton}
`;

const DownloadButton = styled.a`
  position: relative;
  flex-shrink: 0;
  margin-left: 13px;
  padding: 7px 1.1rem;
  border-radius: 8px;
  background: color-mix(in srgb, var(--highlight) 15%, transparent);
  font-size: 1rem;
  font-weight: 700;
  line-height: 1.5;
  white-space: nowrap;
  text-decoration: none;
  color: var(--download-text);

  /* Short divider between the icons and the Download button */
  &::before {
    content: "";
    position: absolute;
    top: calc(50% - 12px);
    left: -17px;
    width: 1px;
    height: 24px;
    background: var(--group-border);
  }

  ${hover(`
    background: color-mix(in srgb, var(--highlight) 25%, transparent);
    text-decoration: underline;
  `)}

  @media (max-width: 960px) {
    display: none;
  }
`;
