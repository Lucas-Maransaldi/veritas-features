import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sourceDir = resolve(root, "_source", "religioes");
const iconDir = resolve(root, "assets", "religioes");
const markdown = await readFile(resolve(root, "religioes.md"), "utf8");

const escapeHtml = value => value
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;");

const cleanMarkdown = value => value.replaceAll("**", "").replaceAll("_", "").trim();
const slugify = value => value.normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, "-")
  .replace(/^-|-$/g, "");
const idFor = value => createHash("sha256").update(`veritas-features:religiao:${value}`).digest("hex").slice(0, 16);

function paragraphs(lines) {
  const result = [];
  let current = [];
  for ( const raw of lines ) {
    const line = cleanMarkdown(raw);
    if ( !line || line === "---" ) {
      if ( current.length ) result.push(current.join(" "));
      current = [];
    } else current.push(line);
  }
  if ( current.length ) result.push(current.join(" "));
  return result;
}

const pantheonNames = new Map([
  ["Devoto dos Arai", "Arai"], ["Devoto dos Xarai", "Xarai"],
  ["Devoto do Elokai", "Elokai"], ["Devoto dos Malakai", "Malakai"]
]);
const lines = markdown.replaceAll("\r\n", "\n").split("\n");
const deities = [];
let pantheon = null;

for ( let index = 0; index < lines.length; index++ ) {
  const line = lines[index].trim();
  if ( pantheonNames.has(line) ) {
    pantheon = pantheonNames.get(line);
    continue;
  }
  let next = index + 1;
  while ( next < lines.length && !lines[next].trim() ) next++;
  if ( pantheon && next < lines.length && lines[next].trim().startsWith("Pode seguir esta divindade:") ) {
    deities.push({ name: line, pantheon, start: index });
  }
}

for ( const [index, deity] of deities.entries() ) {
  const nextDeity = deities[index + 1]?.start ?? lines.length;
  let nextPantheon = lines.length;
  for ( let cursor = deity.start + 1; cursor < nextDeity; cursor++ ) {
    if ( pantheonNames.has(lines[cursor].trim()) ) {
      nextPantheon = cursor;
      break;
    }
  }
  const end = Math.min(nextDeity, nextPantheon);
  const block = lines.slice(deity.start + 1, end).filter(line => line.trim() !== "---");
  deity.eligibility = cleanMarkdown(block.find(line => line.trim().startsWith("Pode seguir esta divindade:")) ?? "");
  deity.initial = cleanMarkdown(block.find(line => line.trim().startsWith("Divindade inicial para:")) ?? "");

  const markerPattern = /^(Bênção do Santuário|Seguidor|Devoto):\s*(.*)$/u;
  const firstMarker = block.findIndex(line => markerPattern.test(cleanMarkdown(line)));
  const initialIndex = block.findIndex(line => line.trim().startsWith("Divindade inicial para:"));
  deity.dogmas = paragraphs(block.slice(initialIndex + 1, firstMarker));
  deity.features = [];
  let feature = null;
  for ( const raw of block.slice(firstMarker) ) {
    const line = cleanMarkdown(raw);
    const marker = line.match(markerPattern);
    if ( marker ) {
      feature = { tier: marker[1], body: [marker[2]] };
      deity.features.push(feature);
    } else if ( feature ) feature.body.push(raw);
  }
  for ( const current of deity.features ) current.paragraphs = paragraphs(current.body);
}

if ( deities.length !== 40 ) throw new Error(`Esperadas 40 divindades, encontradas ${deities.length}.`);
const invalidDeities = deities.filter(deity => deity.features.length !== 3 || !deity.eligibility || !deity.initial || !deity.dogmas.length);
if ( invalidDeities.length ) throw new Error(`Blocos incompletos: ${invalidDeities.map(deity => deity.name).join(", ")}.`);

const pantheonColors = new Map([
  ["Arai", ["#735d2f", "#ead17b"]], ["Xarai", ["#344e73", "#93b9e2"]],
  ["Elokai", ["#35634f", "#8dd1a9"]], ["Malakai", ["#642f3e", "#e08b91"]]
]);
const pantheonMotifs = new Map([
  ["Arai", "M32 10v44M10 32h44M17 17l30 30M47 17L17 47"],
  ["Xarai", "M32 10l7 14 15 2-11 11 3 16-14-8-14 8 3-16-11-11 15-2z"],
  ["Elokai", "M14 43c10-2 11-16 18-29 7 13 8 27 18 29-8 0-13 4-18 10-5-6-10-10-18-10z"],
  ["Malakai", "M14 18l12 8 6-14 6 14 12-8-4 32H18zM24 38h16"]
]);
const tierLabels = new Map([["Bênção do Santuário", "B"], ["Seguidor", "S"], ["Devoto", "D"]]);

function svgFor(deity, tier) {
  const [background, accent] = pantheonColors.get(deity.pantheon);
  const initials = deity.name.split(/\s+/).map(word => word[0]).join("").slice(0, 2).toLocaleUpperCase("pt-BR");
  const badge = tier ? `<rect x="44" y="7" width="13" height="15" rx="4" fill="#211c25" stroke="${accent}"/>
  <text x="50.5" y="18" text-anchor="middle" font-family="Georgia,serif" font-size="10" font-weight="700" fill="${accent}">${tierLabels.get(tier)}</text>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="${escapeHtml(tier ? `${deity.name} — ${tier}` : deity.name)}">
  <rect x="2" y="2" width="60" height="60" rx="12" fill="${background}" stroke="${accent}" stroke-width="3"/>
  <path d="${pantheonMotifs.get(deity.pantheon)}" fill="none" stroke="${accent}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" opacity=".34"/>
  <circle cx="30" cy="32" r="15" fill="${background}" stroke="${accent}" stroke-width="2"/>
  <text x="30" y="38" text-anchor="middle" font-family="Georgia,serif" font-size="15" font-weight="700" fill="${accent}">${escapeHtml(initials)}</text>
  ${badge}
</svg>
`;
}

await rm(sourceDir, { recursive: true, force: true });
await rm(iconDir, { recursive: true, force: true });
await mkdir(sourceDir, { recursive: true });
await mkdir(iconDir, { recursive: true });

const pantheonFolders = new Map();
for ( const [index, name] of [...pantheonColors.keys()].entries() ) {
  const folderId = idFor(`folder:pantheon:${name}`);
  pantheonFolders.set(name, folderId);
  const folder = {
    name, type: "Item", folder: null, sorting: "a", sort: (index + 1) * 100000,
    color: pantheonColors.get(name)[0], description: `Divindades do panteão ${name}.`,
    flags: { "veritas-features": { category: "religiao", pantheon: name } },
    _stats: { coreVersion: "13.351", systemId: "dnd5e", systemVersion: "5.3.3", createdTime: 0, modifiedTime: 0, lastModifiedBy: null },
    _id: folderId, _key: `!folders!${folderId}`
  };
  await writeFile(resolve(sourceDir, `_folder-panteao-${slugify(name)}.json`), `${JSON.stringify(folder, null, 2)}\n`, "utf8");
}

let sort = 0;
for ( const [deityIndex, deity] of deities.entries() ) {
  const deityFolderId = idFor(`folder:deity:${deity.pantheon}:${deity.name}`);
  const folder = {
    name: deity.name, type: "Item", folder: pantheonFolders.get(deity.pantheon), sorting: "m", sort: (deityIndex + 1) * 100000,
    color: pantheonColors.get(deity.pantheon)[0], description: `${deity.name}, divindade do panteão ${deity.pantheon}.`,
    flags: { "veritas-features": { category: "religiao", pantheon: deity.pantheon, deity: deity.name } },
    _stats: { coreVersion: "13.351", systemId: "dnd5e", systemVersion: "5.3.3", createdTime: 0, modifiedTime: 0, lastModifiedBy: null },
    _id: deityFolderId, _key: `!folders!${deityFolderId}`
  };
  await writeFile(resolve(sourceDir, `_folder-divindade-${slugify(deity.pantheon)}-${slugify(deity.name)}.json`), `${JSON.stringify(folder, null, 2)}\n`, "utf8");

  const generatedFeatures = [{ tier: null, paragraphs: [] }, ...deity.features];
  for ( const feature of generatedFeatures ) {
    sort += 100000;
    const displayName = feature.tier ? `${deity.name} — ${feature.tier}` : deity.name;
    const uniqueKey = `${deity.pantheon}:${displayName}`;
    const slug = slugify(uniqueKey);
    const itemId = idFor(uniqueKey);
    const dogmas = deity.dogmas.map(paragraph => `<p class="vf-dogmas">${escapeHtml(paragraph)}</p>`).join("");
    const benefit = feature.paragraphs.map(paragraph => `<p>${escapeHtml(paragraph)}</p>`).join("");
    const featureBlock = feature.tier ? `<div class="vf-divine-feature"><h3>${escapeHtml(feature.tier)}</h3>${benefit}</div>` : "";
    const description = `<section class="vf-religiao"><p><strong>${escapeHtml(deity.eligibility)}</strong></p><p><strong>${escapeHtml(deity.initial)}</strong></p>${dogmas}${featureBlock}</section>`;
    const item = {
      name: displayName, type: "feat", img: `modules/veritas-features/assets/religioes/${slug}.svg`,
      system: {
        description: { value: description, chat: "" },
        source: { custom: `Veritas — Religiões: ${deity.pantheon}`, book: "", page: "", license: "", revision: 1, rules: "2014" },
        uses: { max: null, recovery: [], spent: 0 }, type: { value: "feat", subtype: "" },
        prerequisites: { level: null }, properties: [], requirements: `${deity.pantheon} — ${deity.name}`,
        activities: {}, enchantment: null, identifier: slug
      },
      effects: [], folder: deityFolderId,
      flags: { "veritas-features": { category: "religiao", pantheon: deity.pantheon, deity: deity.name, tier: feature.tier ?? "Divindade" } },
      _stats: { coreVersion: "13.351", systemId: "dnd5e", systemVersion: "5.3.3", createdTime: 0, modifiedTime: 0, lastModifiedBy: null },
      ownership: { default: 0 }, _id: itemId, sort, _key: `!items!${itemId}`
    };
    await writeFile(resolve(sourceDir, `${slug}.json`), `${JSON.stringify(item, null, 2)}\n`, "utf8");
    await writeFile(resolve(iconDir, `${slug}.svg`), svgFor(deity, feature.tier), "utf8");
  }
}

console.log(`Geradas ${deities.length * 4} features para ${deities.length} divindades em 4 panteões.`);
