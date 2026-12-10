import { createLanguageSelect } from "./language-select";
import { createThemeSelect } from "./theme-select";

const MARK = `<svg class="site-mark" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><g stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M7 25V11M25 7v14"/></g><g fill="currentColor"><circle cx="7" cy="11" r="2.25"/><circle cx="25" cy="21" r="2.25"/></g><path d="M7 25C7 11 25 21 25 7" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/><g class="site-mark-anchor"><rect x="3.5" y="21.5" width="7" height="7" rx="1"/><rect x="21.5" y="3.5" width="7" height="7" rx="1"/></g></svg>`;

export function mountHeader(root: HTMLElement): void {
  const header = document.createElement("header");
  header.className = "site-top";

  const logo = document.createElement("a");
  logo.className = "site-logo";
  logo.href = "/";
  logo.innerHTML = `${MARK}<span class="site-name">Vectorfy</span>`;

  const controls = document.createElement("div");
  controls.className = "site-controls";
  controls.append(createThemeSelect(), createLanguageSelect());

  header.append(logo, controls);
  root.append(header);
}
