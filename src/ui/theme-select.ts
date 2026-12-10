import { iconSvg } from "./icons";
import {
  applyTheme,
  chooseTheme,
  currentTheme,
  systemDark,
  type Theme,
  themes,
} from "./theme";

function labels(): Record<Theme | "label", string> {
  const pt = document.documentElement.lang.toLowerCase().startsWith("pt");
  return pt
    ? { label: "Tema", light: "Claro", dark: "Escuro", system: "Sistema" }
    : { label: "Theme", light: "Light", dark: "Dark", system: "System" };
}

export function createThemeSelect(): HTMLElement {
  const text = labels();
  const root = document.createElement("div");
  root.className = "theme";

  const button = document.createElement("button");
  button.type = "button";
  button.className = "theme-trigger";
  button.setAttribute("aria-haspopup", "menu");
  button.setAttribute("aria-expanded", "false");
  button.setAttribute("aria-controls", "theme-menu");
  button.setAttribute("aria-label", text.label);
  button.append(iconSvg("light"), iconSvg("dark"));

  const menu = document.createElement("div");
  menu.id = "theme-menu";
  menu.className = "theme-menu";
  menu.setAttribute("role", "menu");
  menu.setAttribute("aria-labelledby", "theme-button");
  menu.hidden = true;

  const items: HTMLButtonElement[] = [];
  for (const theme of themes) {
    const item = document.createElement("button");
    item.type = "button";
    item.setAttribute("role", "menuitemradio");
    item.setAttribute("tabindex", "-1");
    item.dataset.theme = theme;
    item.textContent = text[theme];
    menu.append(item);
    items.push(item);
  }

  let open = false;

  function sync(): void {
    const theme = currentTheme();
    button.setAttribute("aria-expanded", String(open));
    menu.hidden = !open;
    for (const item of items) {
      item.setAttribute("aria-checked", String(item.dataset.theme === theme));
    }
  }

  function focus(index: number): void {
    open = true;
    sync();
    const target = items[(index + items.length) % items.length];
    target?.focus();
  }

  function close(): void {
    open = false;
    sync();
    button.focus();
  }

  button.id = "theme-button";
  button.addEventListener("click", () => {
    if (open) {
      open = false;
      sync();
    } else {
      focus(themes.indexOf(currentTheme()));
    }
  });
  button.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown") focus(themes.indexOf(currentTheme()));
    else if (event.key === "ArrowUp") focus(-1);
    else return;
    event.preventDefault();
  });
  menu.addEventListener("keydown", (event) => {
    const active = document.activeElement;
    const current = items.indexOf(active as HTMLButtonElement);
    if (event.key === "ArrowDown") focus(current + 1);
    else if (event.key === "ArrowUp") focus(current - 1);
    else if (event.key === "Home") focus(0);
    else if (event.key === "End") focus(-1);
    else if (event.key === "Escape") close();
    else if (event.key === "Tab") {
      open = false;
      sync();
      return;
    } else return;
    event.preventDefault();
  });
  for (const item of items) {
    item.addEventListener("click", () => {
      chooseTheme(item.dataset.theme as Theme);
      close();
    });
  }

  const media = systemDark();
  media.addEventListener("change", () => {
    if (currentTheme() === "system") applyTheme();
  });

  document.addEventListener("pointerdown", (event) => {
    if (open && !root.contains(event.target as Node)) {
      open = false;
      sync();
    }
  });

  root.append(button, menu);
  sync();
  return root;
}
