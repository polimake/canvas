const DEFAULT_PAGE_NAMES = {
  defaultName: (n) => `Página ${n}`,
  untitled: "Página",
  copyName: (name) => `${name} (copia)`
};
function resolvePageNames(names) {
  return {
    defaultName: (names == null ? void 0 : names.defaultName) ?? DEFAULT_PAGE_NAMES.defaultName,
    untitled: (names == null ? void 0 : names.untitled) || DEFAULT_PAGE_NAMES.untitled,
    copyName: (names == null ? void 0 : names.copyName) ?? DEFAULT_PAGE_NAMES.copyName
  };
}
const DEFAULT_NAME_RE = /^(Página|Page) (\d+)$/;
function isDefaultPageName(name) {
  return DEFAULT_NAME_RE.test(name ?? "");
}
function displayPageName(name, names) {
  const resolved = resolvePageNames(names);
  const match = DEFAULT_NAME_RE.exec(name ?? "");
  if (match) return resolved.defaultName(Number(match[2]));
  return name || resolved.untitled;
}
function renumberedPageName(name, n) {
  const match = DEFAULT_NAME_RE.exec(name ?? "");
  return match ? `${match[1]} ${n}` : null;
}
export {
  DEFAULT_PAGE_NAMES as D,
  renumberedPageName as a,
  displayPageName as d,
  isDefaultPageName as i,
  resolvePageNames as r
};
//# sourceMappingURL=pageNames-CYq2eAyB.js.map
