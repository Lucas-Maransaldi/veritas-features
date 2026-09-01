import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sourceDir = resolve(root, "_source", "encantamentos");
const iconDir = resolve(root, "assets", "encantamentos");
const lines = (await readFile(resolve(root, "encantamentos.md"), "utf8")).replaceAll("\r\n", "\n").split("\n");

const escapeHtml = value => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const slugify = value => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const idFor = value => createHash("sha256").update(`veritas-features:encantamento:${value}`).digest("hex").slice(0, 16);

const scopes = new Map([
  ["Encantamentos de Armaduras e Assessórios", { name: "Armaduras e Acessórios", key: "armor-accessory" }],
  ["Encantamentos de Armas", { name: "Armas", key: "weapon" }]
]);
const entries = [];
const categories = [];
let scope = null;
let category = null;

for ( const [index, raw] of lines.entries() ) {
  const line = raw.trim();
  if ( scopes.has(line) ) {
    scope = scopes.get(line);
    category = null;
    continue;
  }
  if ( !line || line === "Nome\tNível\tEfeito" ) continue;
  const marker = line.match(/^★\s*(.+?)\s*★(?:\t*)$/u);
  if ( marker ) {
    if ( !scope ) throw new Error(`Categoria sem família na linha ${index + 1}.`);
    category = marker[1].trim().replace(/\s+/g, " ").replace(/\b\p{L}/gu, letter => letter.toLocaleUpperCase("pt-BR")).replace(/\B\p{L}+/gu, word => word.toLocaleLowerCase("pt-BR"));
    const key = `${scope.key}:${category}`;
    if ( !categories.some(item => item.key === key) ) categories.push({ ...scope, category, key });
    continue;
  }
  const columns = raw.split("\t").map(value => value.trim());
  if ( columns.length === 3 && columns[0] && columns[1] && columns[2] ) {
    if ( !scope || !category ) throw new Error(`Encantamento fora de uma categoria na linha ${index + 1}: ${columns[0]}.`);
    const level = Number(columns[1]);
    if ( !Number.isInteger(level) || level < 1 || level > 5 ) throw new Error(`Nível inválido na linha ${index + 1}: ${columns[1]}.`);
    entries.push({ name: columns[0], level, effect: columns[2], scopeName: scope.name, scopeKey: scope.key, category });
    continue;
  }
  throw new Error(`Linha não reconhecida em encantamentos.md (${index + 1}): ${raw}`);
}

if ( !entries.length ) throw new Error("Nenhum encantamento encontrado.");
const uniqueKeys = new Set(entries.map(entry => `${entry.scopeKey}:${entry.category}:${entry.name}`));
if ( uniqueKeys.size !== entries.length ) throw new Error("Existem encantamentos duplicados dentro da mesma categoria.");

const palettes = {
  "armor-accessory": ["#28485a", "#8cc6d8"],
  weapon: ["#5a2929", "#e39a77"]
};
const motifs = {
  "armor-accessory": "M32 11l17 7v12c0 11-6 19-17 24-11-5-17-13-17-24V18zM24 31l6 6 11-13",
  weapon: "M17 48l30-32M15 18l31 31M12 39l13 13M39 12l13 13"
};

function svgFor(entry) {
  const [background, accent] = palettes[entry.scopeKey];
  const initials = entry.name.split(/\s+/).map(word => word[0]).join("").slice(0, 2).toLocaleUpperCase("pt-BR");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="${escapeHtml(entry.name)}">
  <rect x="2" y="2" width="60" height="60" rx="12" fill="${background}" stroke="${accent}" stroke-width="3"/>
  <path d="${motifs[entry.scopeKey]}" fill="none" stroke="${accent}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" opacity=".35"/>
  <circle cx="31" cy="32" r="14" fill="${background}" stroke="${accent}" stroke-width="2"/>
  <text x="31" y="38" text-anchor="middle" font-family="Georgia,serif" font-size="14" font-weight="700" fill="${accent}">${escapeHtml(initials)}</text>
  <path d="M48 8h9v14h-9z" fill="#211c25" stroke="${accent}"/>
  <text x="52.5" y="19" text-anchor="middle" font-family="Georgia,serif" font-size="10" font-weight="700" fill="${accent}">${entry.level}</text>
</svg>\n`;
}

await rm(sourceDir, { recursive: true, force: true });
await rm(iconDir, { recursive: true, force: true });
await mkdir(sourceDir, { recursive: true });
await mkdir(iconDir, { recursive: true });

const scopeFolders = new Map();
for ( const [index, scopeData] of [...scopes.values()].entries() ) {
  const id = idFor(`folder:${scopeData.key}`);
  scopeFolders.set(scopeData.key, id);
  const folder = {
    name: scopeData.name, type: "Item", folder: null, sorting: "a", sort: (index + 1) * 100000,
    color: palettes[scopeData.key][0], description: `Encantamentos para ${scopeData.name.toLocaleLowerCase("pt-BR")}.`,
    flags: { "veritas-features": { category: "encantamento", enchantmentTarget: scopeData.key } },
    _stats: { coreVersion: "13.351", systemId: "dnd5e", systemVersion: "5.3.3", createdTime: 0, modifiedTime: 0, lastModifiedBy: null },
    _id: id, _key: `!folders!${id}`
  };
  await writeFile(resolve(sourceDir, `_folder-${scopeData.key}.json`), `${JSON.stringify(folder, null, 2)}\n`, "utf8");
}

const categoryFolders = new Map();
for ( const [index, data] of categories.entries() ) {
  const id = idFor(`folder:${data.key}`);
  categoryFolders.set(data.key, id);
  const folder = {
    name: data.category, type: "Item", folder: scopeFolders.get(data.key.split(":")[0]), sorting: "a", sort: (index + 1) * 100000,
    color: palettes[data.key.split(":")[0]][0], description: `${data.category} — ${data.name}.`,
    flags: { "veritas-features": { category: "encantamento", enchantmentTarget: data.key.split(":")[0], enchantmentCategory: data.category } },
    _stats: { coreVersion: "13.351", systemId: "dnd5e", systemVersion: "5.3.3", createdTime: 0, modifiedTime: 0, lastModifiedBy: null },
    _id: id, _key: `!folders!${id}`
  };
  await writeFile(resolve(sourceDir, `_folder-${data.key.split(":")[0]}-${slugify(data.category)}.json`), `${JSON.stringify(folder, null, 2)}\n`, "utf8");
}

for ( const [index, entry] of entries.entries() ) {
  const uniqueKey = `${entry.scopeKey}:${entry.category}:${entry.name}`;
  const slug = `${entry.scopeKey}-${slugify(entry.category)}-${slugify(entry.name)}`;
  const id = idFor(uniqueKey);
  const description = `<section class="vf-enchantment"><p class="vf-enchantment-level"><strong>Nível mínimo.</strong> ${entry.level}</p><p>${escapeHtml(entry.effect)}</p><p class="vf-enchantment-target"><strong>Aplicação.</strong> ${escapeHtml(entry.scopeName)} — ${escapeHtml(entry.category)}</p></section>`;
  const item = {
    name: entry.name, type: "feat", img: `modules/veritas-features/assets/encantamentos/${slug}.svg`,
    system: {
      description: { value: description, chat: "" },
      source: { custom: `Veritas — Encantamentos: ${entry.scopeName}`, book: "", page: "", license: "", revision: 1, rules: "2014" },
      uses: { max: null, recovery: [], spent: 0 }, type: { value: "feat", subtype: "" }, prerequisites: { level: null },
      properties: [], requirements: `Encantamento nível ${entry.level}`, activities: {}, enchantment: null, identifier: slug
    },
    effects: [], folder: categoryFolders.get(`${entry.scopeKey}:${entry.category}`),
    flags: { "veritas-features": { category: "encantamento", enchantmentTarget: entry.scopeKey, enchantmentCategory: entry.category, enchantmentLevel: entry.level } },
    _stats: { coreVersion: "13.351", systemId: "dnd5e", systemVersion: "5.3.3", createdTime: 0, modifiedTime: 0, lastModifiedBy: null },
    ownership: { default: 0 }, _id: id, sort: (index + 1) * 100000, _key: `!items!${id}`
  };
  await writeFile(resolve(sourceDir, `${slug}.json`), `${JSON.stringify(item, null, 2)}\n`, "utf8");
  await writeFile(resolve(iconDir, `${slug}.svg`), svgFor(entry), "utf8");
}

console.log(`Gerados ${entries.length} encantamentos em ${categories.length} categorias.`);
