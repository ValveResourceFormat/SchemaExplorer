import React from "react";

interface AppContextProps {
  darkmode: boolean;
  /** Switches the theme, revealing the new one from the given button */
  toggleDarkmode: (button: Element) => void;
}

export const AppContext = React.createContext<AppContextProps>({
  darkmode: false,
  toggleDarkmode() {},
});
