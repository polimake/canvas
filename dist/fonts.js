const EXCALIDRAW_BUILTIN_FAMILIES = [
  "Virgil",
  "Helvetica",
  "Cascadia",
  "Excalifont",
  "Nunito",
  "Lilita One",
  "Comic Shanns",
  "Liberation Sans",
  // FONT_FAMILY_FALLBACKS
  "Xiaolai",
  "Segoe UI Emoji"
];
const BUILTIN = new Set(EXCALIDRAW_BUILTIN_FAMILIES.map((f) => f.toLowerCase()));
const ALIAS_SUFFIX = " (marca)";
const ID_MIN = 1e4;
const ID_MAX = 1e6;
function normalizeFontName(raw) {
  return raw.trim().replace(/^['"]|['"]$/g, "").replace(/\s+/g, " ").trim();
}
function stripFontDigits(name) {
  return name.split(" ").map((token) => token.replace(new RegExp("\\p{Nd}", "gu"), "")).filter(Boolean).join(" ");
}
function fontFamilyAlias(name) {
  const limpio = stripFontDigits(normalizeFontName(name));
  if (!limpio) return "";
  return BUILTIN.has(limpio.toLowerCase()) ? `${limpio}${ALIAS_SUFFIX}` : limpio;
}
const RESERVADAS_CSS = /* @__PURE__ */ new Set([
  "serif",
  "sans-serif",
  "monospace",
  "cursive",
  "fantasy",
  "system-ui",
  "math",
  "emoji",
  "fangsong",
  "ui-serif",
  "ui-sans-serif",
  "ui-monospace",
  "ui-rounded",
  "inherit",
  "initial",
  "unset",
  "revert",
  "revert-layer",
  "default"
]);
const IDENTIFICADOR_CSS = /^-?[_a-zA-Z -\u{10FFFF}][_a-zA-Z0-9 -\u{10FFFF}-]*$/u;
function fontFamilyCss(alias) {
  const palabras = alias.split(" ");
  const suelto = alias.length > 0 && palabras.every((p) => IDENTIFICADOR_CSS.test(p)) && !(palabras.length === 1 && RESERVADAS_CSS.has(alias.toLowerCase()));
  return suelto ? alias : `"${dentroDeCadenaCss(alias)}"`;
}
function customFontFamilyId(name) {
  const alias = fontFamilyAlias(name);
  if (!alias) return 0;
  let hash = 2166136261;
  for (let i = 0; i < alias.length; i += 1) {
    hash ^= alias.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ID_MIN + (hash >>> 0) % (ID_MAX - ID_MIN);
}
function normalizeFontSrc(src) {
  const limpio = src.trim();
  if (/^http:\/\/([\w-]+\.)*(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(limpio)) return limpio;
  return limpio.startsWith("http://") ? `https://${limpio.slice("http://".length)}` : limpio;
}
function fontFormatHint(src) {
  const limpio = src.split("?")[0].toLowerCase();
  if (limpio.endsWith(".woff2")) return "woff2";
  if (limpio.endsWith(".woff")) return "woff";
  if (limpio.endsWith(".otf")) return "opentype";
  if (limpio.endsWith(".ttf")) return "truetype";
  return null;
}
function dentroDeCadenaCss(texto) {
  return texto.replace(/["\\<>\u0000-\u001f\u007f]/g, (c) => `\\${c.charCodeAt(0).toString(16)} `);
}
function pesoCss(peso) {
  return peso && /^(normal|bold|bolder|lighter|\d{1,4}( \d{1,4})?)$/.test(peso) ? peso : "normal";
}
function estiloCss(estilo) {
  return estilo && /^(normal|italic|oblique( -?\d{1,3}(\.\d+)?deg){0,2})$/.test(estilo) ? estilo : "normal";
}
function buildFontFaceCss(faces, opts) {
  return faces.filter((f) => f.family && f.src).map((f) => {
    const hint = fontFormatHint(f.src);
    const direccion = `url("${dentroDeCadenaCss(f.src)}")`;
    const src = hint ? `${direccion} format("${hint}")` : direccion;
    return `@font-face{font-family:"${dentroDeCadenaCss(f.family)}";src:${src};font-weight:${pesoCss(f.weight)};font-style:${estiloCss(f.style)};` + ((opts == null ? void 0 : opts.display) ? `font-display:${opts.display};` : "") + "}";
  }).join("\n");
}
function dedupeFontFaces(faces) {
  const porClave = /* @__PURE__ */ new Map();
  for (const f of faces) {
    if (!f.family || !f.src) continue;
    porClave.set(`${f.family}|${f.weight ?? "normal"}|${f.style ?? "normal"}`, f);
  }
  return [...porClave.values()];
}
export {
  EXCALIDRAW_BUILTIN_FAMILIES,
  buildFontFaceCss,
  customFontFamilyId,
  dedupeFontFaces,
  fontFamilyAlias,
  fontFamilyCss,
  fontFormatHint,
  normalizeFontName,
  normalizeFontSrc,
  stripFontDigits
};
//# sourceMappingURL=fonts.js.map
