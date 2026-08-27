import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sourceDir = resolve(root, "_source", "bonus-onus");
const iconDir = resolve(root, "assets", "bonus-onus");
const markdown = await readFile(resolve(root, "bonus-onus.md"), "utf8");

const escapeHtml = value => value
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;");

const slugify = value => value.normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, "-")
  .replace(/^-|-$/g, "");

const idFor = value => createHash("sha256").update(`veritas-features:bonus-onus:${value}`).digest("hex").slice(0, 16);

const romanValues = new Map([["I", 1], ["II", 2], ["III", 3], ["IV", 4], ["V", 5], ["VI", 6], ["VII", 7], ["VIII", 8], ["IX", 9], ["X", 10]]);
const valueRomans = new Map([...romanValues].map(([roman, value]) => [value, roman]));
const categoryPattern = /^(BÔNUS|ÔNUS)\s+(SOCIAIS|MENTAIS|FÍSICOS|PERSONALIDADE|ESSÊNCIAIS)$/u;
const entryPattern = /^(.+?)\s+([IVX]+)(?:\s*-\s*([IVX]+))?(?:\s+\((TA\s*-.*?)\))?$/u;

function paragraphs(lines) {
  const result = [];
  let current = [];
  for ( const raw of lines ) {
    const line = raw.trim();
    if ( !line ) {
      if ( current.length ) result.push(current.join(" "));
      current = [];
    } else current.push(line);
  }
  if ( current.length ) result.push(current.join(" "));
  return result;
}

const lines = markdown.replaceAll("\r\n", "\n").split("\n");
const sections = [];
let section = null;
let currentEntry = null;

for ( const rawLine of lines ) {
  const line = rawLine.trim();
  const categoryMatch = line.match(categoryPattern);
  if ( categoryMatch ) {
    section = { kind: categoryMatch[1] === "BÔNUS" ? "Bônus" : "Ônus", category: categoryMatch[2], entries: [] };
    sections.push(section);
    currentEntry = null;
    continue;
  }
  if ( !section ) continue;

  const entryMatch = line.match(entryPattern);
  if ( entryMatch ) {
    const start = romanValues.get(entryMatch[2]);
    const end = romanValues.get(entryMatch[3] ?? entryMatch[2]);
    if ( !start || !end || end < start ) throw new Error(`Intervalo inválido: ${line}`);
    currentEntry = { name: entryMatch[1].trim(), start, end, adaptation: entryMatch[4] ?? "", body: [] };
    section.entries.push(currentEntry);
    continue;
  }

  if ( currentEntry ) currentEntry.body.push(rawLine);
}

if ( sections.length !== 10 ) throw new Error(`Esperadas 10 categorias, encontradas ${sections.length}.`);
const baseEntryCount = sections.reduce((sum, current) => sum + current.entries.length, 0);
const featureCount = sections.flatMap(current => current.entries).reduce((sum, entry) => sum + entry.end - entry.start + 1, 0);
if ( baseEntryCount !== 121 || featureCount !== 166 ) {
  throw new Error(`Contagem inesperada: ${baseEntryCount} características e ${featureCount} features expandidas.`);
}

const categoryNames = new Map([
  ["SOCIAIS", "Sociais"], ["MENTAIS", "Mentais"], ["FÍSICOS", "Físicos"],
  ["PERSONALIDADE", "Personalidade"], ["ESSÊNCIAIS", "Essenciais"]
]);
const categoryColors = new Map([
  ["SOCIAIS", "#85633e"], ["MENTAIS", "#3d6380"], ["FÍSICOS", "#7b4038"],
  ["PERSONALIDADE", "#604878"], ["ESSÊNCIAIS", "#3e7168"]
]);
const categoryMotifs = new Map([
  ["SOCIAIS", "M16 45c2-9 7-14 16-14s14 5 16 14M23 22a9 9 0 1 0 18 0 9 9 0 0 0-18 0z"],
  ["MENTAIS", "M19 39c-8-15 2-27 13-27s21 12 13 27c-3 6-7 10-13 13-6-3-10-7-13-13zM25 29h14M32 20v18"],
  ["FÍSICOS", "M17 46c7-4 8-12 9-20l6 5 6-5c1 8 2 16 9 20M20 17l12 14 12-14"],
  ["PERSONALIDADE", "M15 24c8-10 26-10 34 0-2 17-8 26-17 29-9-3-15-12-17-29zM24 30h1M39 30h1M25 41c5 3 9 3 14 0"],
  ["ESSÊNCIAIS", "M32 11l6 13 14 2-10 10 3 15-13-7-13 7 3-15-10-10 14-2z"]
]);

function svgFor(name, roman, cost, sectionInfo) {
  const isBonus = sectionInfo.kind === "Bônus";
  const background = isBonus ? categoryColors.get(sectionInfo.category) : "#542f3c";
  const accent = isBonus ? "#e2c26f" : "#df8c82";
  const sign = isBonus ? "+" : "−";
  const initials = name.split(/\s+/).map(word => word[0]).join("").slice(0, 2).toLocaleUpperCase("pt-BR");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="${escapeHtml(`${name} ${roman}`)}">
  <rect x="2" y="2" width="60" height="60" rx="12" fill="${background}" stroke="${accent}" stroke-width="3"/>
  <path d="${categoryMotifs.get(sectionInfo.category)}" fill="none" stroke="${accent}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" opacity=".38"/>
  <circle cx="30" cy="31" r="14" fill="${background}" stroke="${accent}" stroke-width="2"/>
  <text x="30" y="37" text-anchor="middle" font-family="Georgia,serif" font-size="15" font-weight="700" fill="${accent}">${escapeHtml(initials)}</text>
  <rect x="43" y="7" width="14" height="14" rx="4" fill="#241d27" stroke="${accent}"/>
  <text x="50" y="18" text-anchor="middle" font-family="Georgia,serif" font-size="9" font-weight="700" fill="${accent}">${roman}</text>
  <text x="12" y="56" text-anchor="middle" font-family="Georgia,serif" font-size="14" font-weight="700" fill="${accent}">${sign}</text>
</svg>
`;
}

await rm(sourceDir, { recursive: true, force: true });
await rm(iconDir, { recursive: true, force: true });
await mkdir(sourceDir, { recursive: true });
await mkdir(iconDir, { recursive: true });

const rootFolders = new Map();
for ( const [index, kind] of ["Bônus", "Ônus"].entries() ) {
  const folderId = idFor(`folder:${kind}`);
  rootFolders.set(kind, folderId);
  const folder = {
    name: kind, type: "Item", folder: null, sorting: "a", sort: (index + 1) * 100000,
    color: kind === "Bônus" ? "#b58a3b" : "#8a3945", description: `${kind} do sistema Veritas.`,
    flags: { "veritas-features": { category: "bonus-onus", kind } },
    _stats: { coreVersion: "13.351", systemId: "dnd5e", systemVersion: "5.3.3", createdTime: 0, modifiedTime: 0, lastModifiedBy: null },
    _id: folderId, _key: `!folders!${folderId}`
  };
  await writeFile(resolve(sourceDir, `_folder-${slugify(kind)}.json`), `${JSON.stringify(folder, null, 2)}\n`, "utf8");
}

let globalSort = 0;
for ( const [sectionIndex, sectionInfo] of sections.entries() ) {
  const categoryName = categoryNames.get(sectionInfo.category);
  const folderKey = `${sectionInfo.kind}:${categoryName}`;
  const folderId = idFor(`folder:${folderKey}`);
  const folder = {
    name: categoryName, type: "Item", folder: rootFolders.get(sectionInfo.kind), sorting: "a", sort: (sectionIndex + 1) * 100000,
    color: categoryColors.get(sectionInfo.category), description: `${sectionInfo.kind} ${categoryName.toLocaleLowerCase("pt-BR")} do sistema Veritas.`,
    flags: { "veritas-features": { category: "bonus-onus", kind: sectionInfo.kind, group: categoryName } },
    _stats: { coreVersion: "13.351", systemId: "dnd5e", systemVersion: "5.3.3", createdTime: 0, modifiedTime: 0, lastModifiedBy: null },
    _id: folderId, _key: `!folders!${folderId}`
  };
  await writeFile(resolve(sourceDir, `_folder-${slugify(folderKey)}.json`), `${JSON.stringify(folder, null, 2)}\n`, "utf8");

  for ( const entry of sectionInfo.entries ) {
    const descriptionParagraphs = paragraphs(entry.body);
    for ( let cost = entry.start; cost <= entry.end; cost++ ) {
      globalSort += 100000;
      const roman = valueRomans.get(cost);
      const displayName = `${entry.name} ${roman}`;
      const uniqueKey = `${sectionInfo.kind}:${categoryName}:${displayName}`;
      const slug = slugify(uniqueKey);
      const itemId = idFor(uniqueKey);
      const body = descriptionParagraphs.map(paragraph => `<p>${escapeHtml(paragraph)}</p>`).join("");
      const adaptation = entry.adaptation ? `<p><strong>Adaptação.</strong> ${escapeHtml(entry.adaptation.replace(/^TA\s*-\s*/, ""))}</p>` : "";
      const className = sectionInfo.kind === "Ônus" ? "vf-bonus-onus vf-onus" : "vf-bonus-onus vf-bonus";
      const description = `<section class="${className}">${body}${adaptation}<p class="vf-cost"><strong>${sectionInfo.kind} — custo ${roman}.</strong> ${cost} ${cost === 1 ? "ponto" : "pontos"}.</p></section>`;
      const item = {
        name: displayName,
        type: "feat",
        img: `modules/veritas-features/assets/bonus-onus/${slug}.svg`,
        system: {
          description: { value: description, chat: "" },
          source: { custom: `Veritas — ${sectionInfo.kind} ${categoryName}`, book: "", page: "", license: "", revision: 1, rules: "2014" },
          uses: { max: null, recovery: [], spent: 0 },
          type: { value: "feat", subtype: "" },
          prerequisites: { level: null }, properties: [],
          requirements: `${sectionInfo.kind} ${categoryName} — ${cost} ${cost === 1 ? "ponto" : "pontos"}`,
          activities: {}, enchantment: null, identifier: slug
        },
        effects: [], folder: folderId,
        flags: { "veritas-features": { category: "bonus-onus", kind: sectionInfo.kind, group: categoryName, baseName: entry.name, cost, adaptation: entry.adaptation } },
        _stats: { coreVersion: "13.351", systemId: "dnd5e", systemVersion: "5.3.3", createdTime: 0, modifiedTime: 0, lastModifiedBy: null },
        ownership: { default: 0 }, _id: itemId, sort: globalSort, _key: `!items!${itemId}`
      };
      await writeFile(resolve(sourceDir, `${slug}.json`), `${JSON.stringify(item, null, 2)}\n`, "utf8");
      await writeFile(resolve(iconDir, `${slug}.svg`), svgFor(entry.name, roman, cost, sectionInfo), "utf8");
    }
  }
}

console.log(`Geradas ${featureCount} features a partir de ${baseEntryCount} características, organizadas em ${sections.length + 2} pastas.`);
