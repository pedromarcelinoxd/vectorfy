const guides = [
  { href: "/png-to-svg", label: "PNG to vector" },
  { href: "/vectorize-logo", label: "Vectorize a logo" },
  { href: "/svg-converter", label: "Vector converter" },
  { href: "/image-to-svg", label: "Image to vector" },
  { href: "/vs/pngtosvg", label: "Vectorfy vs pngtosvg" },
  { href: "/converta-logo-pra-svg", label: "Logo em vetor (PT)" },
];

export function mountFooter(root: HTMLElement): void {
  const pt = document.documentElement.lang.toLowerCase().startsWith("pt");

  const nav = document.createElement("nav");
  nav.setAttribute("aria-label", pt ? "Guias" : "Guides");
  const list = document.createElement("ul");
  for (const guide of guides) {
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.href = guide.href;
    link.textContent = guide.label;
    item.append(link);
    list.append(item);
  }
  nav.append(list);

  const legal = document.createElement("nav");
  legal.className = "footer-legal";
  legal.setAttribute("aria-label", pt ? "Código" : "Source");
  const legalList = document.createElement("ul");
  const source = document.createElement("li");
  const sourceLink = document.createElement("a");
  sourceLink.href = "https://github.com/pedromarcelinoxd/vectorfy";
  sourceLink.rel = "noopener";
  sourceLink.textContent = pt
    ? "Código no GitHub (MIT)"
    : "Source on GitHub (MIT)";
  source.append(sourceLink);
  legalList.append(source);
  legal.append(legalList);

  root.append(nav, legal);
}
