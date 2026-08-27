import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sourceDir = resolve(root, "_source", "naturezas");
const iconDir = resolve(root, "assets", "naturezas");
const markdown = await readFile(resolve(root, "naturezas.md"), "utf8");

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

const idFor = value => createHash("sha256").update(`veritas-features:natureza:${value}`).digest("hex").slice(0, 16);

const lines = markdown.replaceAll("\r\n", "\n").split("\n");
const firstEntry = lines.findIndex(line => line.trim() === "Arquiteto");
if ( firstEntry < 0 ) throw new Error("Não foi possível localizar a primeira natureza: Arquiteto.");

const entries = [];
let cursor = firstEntry;
while ( cursor < lines.length ) {
  while ( cursor < lines.length && !lines[cursor].trim() ) cursor++;
  if ( cursor >= lines.length ) break;

  const name = lines[cursor].trim();
  const body = [];
  let reward = "";
  cursor++;

  while ( cursor < lines.length ) {
    const line = lines[cursor];
    if ( /^\s*-\s*(?:Recupere|Quando|Feitos)/i.test(line) ) {
      reward = line.replace(/^\s*-\s*/, "").trim();
      cursor++;
      break;
    }
    body.push(line);
    cursor++;
  }

  if ( !reward ) throw new Error(`A natureza "${name}" não possui gatilho de Inspiração.`);
  entries.push({ name, body, reward });
}

const totals = new Map();
for ( const entry of entries ) totals.set(entry.name, (totals.get(entry.name) ?? 0) + 1);
const occurrences = new Map();

const palette = [
  ["#392759", "#d5b45b"], ["#263e56", "#72b6c9"], ["#55322d", "#d8896f"],
  ["#25483c", "#75b98f"], ["#4e2947", "#ca80bb"], ["#4b4427", "#d1c36d"]
];

const motifs = [
  "M32 13v38M13 32h38M19 19l26 26M45 19L19 45",
  "M32 11l6 13 14 2-10 10 3 15-13-7-13 7 3-15-10-10 14-2z",
  "M14 43l9-22 9 13 9-20 9 29zM14 48h36",
  "M32 12c-12 7-17 17-12 27 3 7 8 11 12 13 4-2 9-6 12-13 5-10 0-20-12-27z",
  "M12 32c8-14 32-14 40 0-8 14-32 14-40 0zM32 26a6 6 0 1 0 0 12 6 6 0 0 0 0-12z",
  "M18 50V23l14-11 14 11v27M25 50V36h14v14",
  "M14 20h36M20 14v36M44 14v36M14 44h36",
  "M15 45l17-31 17 31zM23 45l9-16 9 16",
  "M13 39c9-2 12-14 19-24 7 10 10 22 19 24-9 0-14 5-19 11-5-6-10-11-19-11z",
  "M16 18c9 0 16 5 16 14 0-9 7-14 16-14-1 18-7 30-16 34-9-4-15-16-16-34z",
  "M12 32h40M32 12v40M18 18l28 28M46 18L18 46",
  "M16 44c7-1 9-9 9-16 5 4 9 4 14 0 0 7 2 15 9 16-8 8-24 8-32 0z"
];

function paragraphs(body) {
  const result = [];
  let current = [];
  for ( const raw of body ) {
    const line = raw.trim();
    if ( !line ) {
      if ( current.length ) result.push(current.join(" "));
      current = [];
    } else current.push(line);
  }
  if ( current.length ) result.push(current.join(" "));
  return result;
}

function svgFor(name, index) {
  const [background, accent] = palette[index % palette.length];
  const motif = motifs[index % motifs.length];
  const initials = name.split(/\s+/).map(word => word[0]).join("").slice(0, 2).toLocaleUpperCase("pt-BR");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="${escapeHtml(name)}">
  <rect x="2" y="2" width="60" height="60" rx="12" fill="${background}" stroke="${accent}" stroke-width="3"/>
  <path d="${motif}" fill="none" stroke="${accent}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" opacity=".38"/>
  <circle cx="32" cy="32" r="15" fill="${background}" stroke="${accent}" stroke-width="2"/>
  <text x="32" y="38" text-anchor="middle" font-family="Georgia,serif" font-size="16" font-weight="700" fill="${accent}">${escapeHtml(initials)}</text>
</svg>
`;
}

await rm(sourceDir, { recursive: true, force: true });
await rm(iconDir, { recursive: true, force: true });
await mkdir(sourceDir, { recursive: true });
await mkdir(iconDir, { recursive: true });

for ( const [index, entry] of entries.entries() ) {
  const occurrence = (occurrences.get(entry.name) ?? 0) + 1;
  occurrences.set(entry.name, occurrence);
  const duplicate = totals.get(entry.name) > 1;
  const displayName = duplicate ? `${entry.name} (Variação ${occurrence})` : entry.name;
  const slug = slugify(displayName);
  const iconPath = `modules/veritas-features/assets/naturezas/${slug}.svg`;
  const content = paragraphs(entry.body).map(paragraph => `<p>${escapeHtml(paragraph)}</p>`).join("");
  const description = `<section class="vf-natureza">${content}<p class="vf-inspiration"><strong>Recuperação de Inspiração.</strong> ${escapeHtml(entry.reward)}</p></section>`;
  const item = {
    name: displayName,
    type: "feat",
    img: iconPath,
    system: {
      description: { value: description, chat: "" },
      source: { custom: "Veritas — Naturezas Psicológicas", book: "", page: "", license: "", revision: 1, rules: "2014" },
      uses: { max: null, recovery: [], spent: 0 },
      type: { value: "feat", subtype: "" },
      prerequisites: { level: null },
      properties: [],
      requirements: "Natureza Psicológica",
      activities: {},
      enchantment: null,
      identifier: slug
    },
    effects: [],
    folder: null,
    flags: { "veritas-features": { category: "natureza-psicologica", originalName: entry.name, variation: occurrence } },
    _stats: { coreVersion: "13.351", systemId: "dnd5e", systemVersion: "5.3.3", createdTime: 0, modifiedTime: 0, lastModifiedBy: null },
    ownership: { default: 0 },
    _id: idFor(displayName),
    sort: (index + 1) * 100000,
    _key: `!items!${idFor(displayName)}`
  };

  await writeFile(resolve(sourceDir, `${slug}.json`), `${JSON.stringify(item, null, 2)}\n`, "utf8");
  await writeFile(resolve(iconDir, `${slug}.svg`), svgFor(entry.name, index), "utf8");
}

console.log(`Geradas ${entries.length} naturezas em ${sourceDir}.`);
