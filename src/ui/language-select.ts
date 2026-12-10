// Vectorfy ships one static page per language, not a runtime i18n. The selector
// moves between the pages that exist: the PT-BR site is the logo landing, and
// its English counterpart is /vectorize-logo.

const PT_PAGE = "/converta-logo-pra-svg";
const EN_PAGE = "/vectorize-logo";

const locales = [
  { id: "en", label: "EN" },
  { id: "pt-BR", label: "PT" },
] as const;

type LocaleId = (typeof locales)[number]["id"];

function currentLocale(): LocaleId {
  return document.documentElement.lang.toLowerCase().startsWith("pt")
    ? "pt-BR"
    : "en";
}

function targetFor(locale: LocaleId): string {
  if (locale === "pt-BR") return PT_PAGE;
  return currentLocale() === "pt-BR" ? EN_PAGE : window.location.pathname;
}

export function createLanguageSelect(): HTMLElement {
  const pt = currentLocale() === "pt-BR";
  const root = document.createElement("div");
  root.className = "language";

  const label = document.createElement("label");
  label.className = "visually-hidden";
  label.htmlFor = "language-select";
  label.textContent = pt ? "Idioma" : "Language";

  const select = document.createElement("select");
  select.id = "language-select";
  select.setAttribute("aria-label", pt ? "Idioma" : "Language");

  const here = currentLocale();
  for (const locale of locales) {
    const option = document.createElement("option");
    option.value = locale.id;
    option.textContent = locale.label;
    option.lang = locale.id;
    if (locale.id === here) option.selected = true;
    select.append(option);
  }

  select.addEventListener("change", () => {
    const chosen = select.value as LocaleId;
    const target = targetFor(chosen);
    if (target === window.location.pathname) return;
    window.location.assign(target);
  });

  root.append(label, select);
  return root;
}
