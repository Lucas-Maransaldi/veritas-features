import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sourceDir = resolve(root, "_source", "antecedentes");
const iconDir = resolve(root, "assets", "antecedentes");
const markdown = await readFile(resolve(root, "antecedentes.md"), "utf8");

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

const idFor = value => createHash("sha256").update(`veritas-features:antecedente:${value}`).digest("hex").slice(0, 16);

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
const headingPattern = /^([\p{Lu} ]+):\s*$/u;
const rankPattern = /^(I|II|III|IV|V):\s*(.*?)\s*::\s*$/u;
const headings = [];

for ( let index = 0; index < lines.length; index++ ) {
  const match = lines[index].trim().match(headingPattern);
  if ( match ) headings.push({ index, name: match[1].trim() });
}

const antecedents = headings.map((heading, headingIndex) => {
  const end = headings[headingIndex + 1]?.index ?? lines.length;
  const section = lines.slice(heading.index + 1, end);
  const firstRank = section.findIndex(line => rankPattern.test(line.trim()));
  if ( firstRank < 0 ) throw new Error(`O antecedente "${heading.name}" não possui intensidades.`);
  const description = paragraphs(section.slice(0, firstRank));
  const ranks = section.slice(firstRank)
    .map(line => line.trim().match(rankPattern))
    .filter(Boolean)
    .map(match => ({ roman: match[1], description: match[2].trim() }));
  if ( ranks.length !== 5 ) throw new Error(`Esperadas 5 intensidades para "${heading.name}", encontradas ${ranks.length}.`);
  return { name: heading.name, description, ranks };
});

const expected = ["ALIADOS", "CONTATOS", "IDENTIDADE ALTERNATIVA", "DOMÍNIO", "FAMA", "INFLUÊNCIA", "MENTOR", "RECURSOS", "STATUS"];
if ( antecedents.length !== expected.length ) throw new Error(`Esperados ${expected.length} antecedentes, encontrados ${antecedents.length}.`);

const colors = ["#6d4c41", "#315b73", "#563d73", "#486447", "#8a5b24", "#7a3945", "#365f5a", "#786126", "#514b69"];
const motifs = {
  "ALIADOS": "M17 46c1-9 6-14 15-14s14 5 15 14M23 23a9 9 0 1 0 18 0 9 9 0 0 0-18 0z",
  "CONTATOS": "M13 20h38M13 32h38M13 44h38M20 13v38M32 13v38M44 13v38",
  "IDENTIDADE ALTERNATIVA": "M15 23c8-9 26-9 34 0-2 17-8 27-17 29-9-2-15-12-17-29zM24 29h1M39 29h1M25 41c5 3 9 3 14 0",
  "DOMÍNIO": "M13 50h38M17 50V26l15-13 15 13v24M25 50V37h14v13",
  "FAMA": "M32 11l6 13 14 2-10 10 3 15-13-7-13 7 3-15-10-10 14-2z",
  "INFLUÊNCIA": "M13 45c8-12 15-18 19-18s11 6 19 18M20 49h24M32 15v30",
  "MENTOR": "M16 46c3-11 8-17 16-17s13 6 16 17M24 19a8 8 0 1 0 16 0 8 8 0 0 0-16 0zM32 29v20",
  "RECURSOS": "M14 24h36v26H14zM21 24v-7h22v7M14 34h36M27 34v5h10v-5",
  "STATUS": "M18 50V19l14-7 14 7v31M24 28h16M24 37h16M24 46h16"
};

function svgFor(name, roman, level, color) {
  const motif = motifs[name];
  const dots = Array.from({ length: 5 }, (_, index) => `<circle cx="${20 + index * 6}" cy="53" r="2" fill="${index < level ? "#e0bd69" : "#867852"}"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="${escapeHtml(`${name} ${roman}`)}">
  <rect x="2" y="2" width="60" height="60" rx="12" fill="${color}" stroke="#e0bd69" stroke-width="3"/>
  <path d="${motif}" fill="none" stroke="#e0bd69" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
  <rect x="42" y="8" width="14" height="14" rx="4" fill="#241d27" stroke="#e0bd69"/>
  <text x="49" y="19" text-anchor="middle" font-family="Georgia,serif" font-size="10" font-weight="700" fill="#e0bd69">${roman}</text>
  ${dots}
</svg>
`;
}

await rm(sourceDir, { recursive: true, force: true });
await rm(iconDir, { recursive: true, force: true });
await mkdir(sourceDir, { recursive: true });
await mkdir(iconDir, { recursive: true });

let sort = 0;
for ( const [antecedentIndex, antecedent] of antecedents.entries() ) {
  const title = antecedent.name.toLocaleLowerCase("pt-BR").replace(/(^|\s)\p{L}/gu, letter => letter.toLocaleUpperCase("pt-BR"));
  const folderId = idFor(`folder:${antecedent.name}`);
  const folder = {
    name: title,
    type: "Item",
    folder: null,
    sorting: "a",
    sort: (antecedentIndex + 1) * 100000,
    color: colors[antecedentIndex],
    description: `Intensidades do antecedente ${title}.`,
    flags: { "veritas-features": { category: "antecedente" } },
    _stats: { coreVersion: "13.351", systemId: "dnd5e", systemVersion: "5.3.3", createdTime: 0, modifiedTime: 0, lastModifiedBy: null },
    _id: folderId,
    _key: `!folders!${folderId}`
  };
  await writeFile(resolve(sourceDir, `_folder-${slugify(title)}.json`), `${JSON.stringify(folder, null, 2)}\n`, "utf8");

  for ( const [rankIndex, rank] of antecedent.ranks.entries() ) {
    sort += 100000;
    const displayName = `${title} ${rank.roman}`;
    const slug = slugify(displayName);
    const itemId = idFor(displayName);
    const overview = antecedent.description.map(paragraph => `<p>${escapeHtml(paragraph)}</p>`).join("");
    const description = `<section class="vf-antecedente">${overview}<p class="vf-intensity"><strong>Intensidade ${rank.roman}.</strong> ${escapeHtml(rank.description)}</p></section>`;
    const item = {
      name: displayName,
      type: "feat",
      img: `modules/veritas-features/assets/antecedentes/${slug}.svg`,
      system: {
        description: { value: description, chat: "" },
        source: { custom: "Veritas — Antecedentes", book: "", page: "", license: "", revision: 1, rules: "2014" },
        uses: { max: null, recovery: [], spent: 0 },
        type: { value: "feat", subtype: "" },
        prerequisites: { level: null },
        properties: [],
        requirements: `Antecedente — Intensidade ${rank.roman}`,
        activities: {},
        enchantment: null,
        identifier: slug
      },
      effects: [],
      folder: folderId,
      flags: { "veritas-features": { category: "antecedente", antecedent: title, intensity: rankIndex + 1 } },
      _stats: { coreVersion: "13.351", systemId: "dnd5e", systemVersion: "5.3.3", createdTime: 0, modifiedTime: 0, lastModifiedBy: null },
      ownership: { default: 0 },
      _id: itemId,
      sort,
      _key: `!items!${itemId}`
    };
    await writeFile(resolve(sourceDir, `${slug}.json`), `${JSON.stringify(item, null, 2)}\n`, "utf8");
    await writeFile(resolve(iconDir, `${slug}.svg`), svgFor(antecedent.name, rank.roman, rankIndex + 1, colors[antecedentIndex]), "utf8");
  }
}

console.log(`Gerados ${antecedents.length} antecedentes, ${antecedents.length * 5} features e ${antecedents.length} pastas.`);
