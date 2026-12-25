/** Only a choice made with the theme button is stored. */
const THEME_KEY = "theme-choice";

/** Runs before the first paint, so a light page never flashes dark. */
export const themeScript = `try{if(localStorage.getItem("${THEME_KEY}")==="light")document.documentElement.classList.add("light")}catch{}`;

/** The page itself holds the theme: <html class="light">, or no class for dark. */
export function toggleTheme() {
    const isLight = document.documentElement.classList.toggle("light");
    try {
        window.localStorage.setItem(THEME_KEY, isLight ? "light" : "dark");
    } catch {
        // Storage can be blocked. The choice then lasts until the page closes.
    }
}
