import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sourceDir = resolve(root, "_source", "armas");
const iconDir = resolve(root, "assets", "armas");
const text = await readFile(resolve(root, "armas.md"), "utf8");

const escapeHtml = value => value
  .replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const slugify = value => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const normalized = value => slugify(value).replaceAll("-", " ");
const idFor = value => createHash("sha256").update(`veritas-features:arma:${value}`).digest("hex").slice(0, 16);

const lines = text.replaceAll("\r\n", "\n").split("\n");
const tableStarts = lines.reduce((result, line, index) => {
  if ( line.startsWith("Nome\tCusto\tDano\tAlcance\tCrítico\tPeso") ) result.push(index);
  return result;
}, []);
if ( tableStarts.length !== 2 ) throw new Error(`Esperadas 2 tabelas de armas, encontradas ${tableStarts.length}.`);

const groupData = [
  { name: "Especiais", start: tableStarts[0], end: tableStarts[1] },
  { name: "Projétil", start: tableStarts[1], end: lines.length }
];
const aliases = new Map([
  ["cajado feiticaria", "cajado da feiticaria"],
  ["corrente foice", "corrente e foice"],
  ["adagas de arremesso", "adaga de arremesso"],
  ["pergaminho de bamboo", "pergaminho de bambu"]
]);

function parseTable(group) {
  const rows = [];
  for ( let index = group.start + 1; index < group.end; index++ ) {
    const columns = lines[index].split("\t").map(value => value.trim());
    if ( columns.length !== 15 ) break;
    const [name, cost, damage, range, critical, weight, ...attributes] = columns;
    rows.push({ name, cost, damage, range, critical, weight, attributes, rowIndex: index });
  }
  return rows;
}

const groups = groupData.map(group => ({ ...group, weapons: parseTable(group) }));
const allWeapons = groups.flatMap(group => group.weapons.map(weapon => ({ ...weapon, group: group.name })));
if ( allWeapons.length !== 34 ) throw new Error(`Esperadas 34 armas, encontradas ${allWeapons.length}.`);

const headerFor = weapon => aliases.get(normalized(weapon.name)) ?? normalized(weapon.name);
for ( const weapon of allWeapons ) {
  weapon.headerIndex = lines.findIndex((line, index) => index > weapon.rowIndex && normalized(line.trim()) === headerFor(weapon));
  if ( weapon.headerIndex < 0 ) throw new Error(`Descrição não encontrada: ${weapon.name}.`);
}
const headerIndexes = new Set(allWeapons.map(weapon => weapon.headerIndex));

function descriptionLines(weapon) {
  const body = [];
  for ( let index = weapon.headerIndex + 1; index < lines.length; index++ ) {
    if ( headerIndexes.has(index) || index === tableStarts[1] - 3 ) break;
    body.push(lines[index]);
  }
  while ( body.length && !body.at(-1).trim() ) body.pop();
  return body;
}

function expandWeapon(weapon) {
  const body = descriptionLines(weapon);
  if ( weapon.name === "Bumerangue" ) {
    return ["Corte", "Concussão"].map(subtype => ({
      ...weapon,
      name: `Bumerangue — ${subtype}`,
      baseName: weapon.name,
      subtype,
      body: body.filter(line => {
        const value = normalized(line);
        if ( line.startsWith("Dependendo do tipo") ) return true;
        if ( subtype === "Corte" && value.includes("concussao") ) return false;
        if ( subtype === "Concussão" && (value.includes("corte") || value.includes("cortante")) ) return false;
        return true;
      }).map(line => line.startsWith("Dependendo do tipo")
        ? `Bumerangue de ${subtype}, com propriedade de retorno. Ao final do seu turno, a arma estará de volta em sua mão, a menos que algo a impeça.`
        : line.replace("Ambos conseguem", "Consegue"))
    }));
  }
  if ( weapon.name === "Relicário" ) {
    const intro = body[0];
    const elementalStart = body.findIndex(line => line.startsWith("Relicários Elementais:"));
    const arcaneStart = body.findIndex(line => line.startsWith("Relicários Arcanos:"));
    const elementalBody = [intro, body[elementalStart], ...body.slice(elementalStart + 1, arcaneStart).filter(line => line.trim())];
    const sharedArcane = body.filter(line => /^M[2-5]\s/i.test(line.trim()));
    const arcaneTypes = ["Cajado", "Cristal", "Orbe", "Varinha", "Cetro", "Grimório"];
    const arcaneLabels = new Map([["Cajado", "cajados"], ["Cristal", "cristais"], ["Orbe", "orbes"], ["Varinha", "varinhas"], ["Cetro", "cetros"], ["Grimório", "grimorios"]]);
    const variants = [{
      ...weapon, name: "Relicário — Elemental", baseName: weapon.name, subtype: "Elemental", body: elementalBody
    }];
    for ( const subtype of arcaneTypes ) {
      const specific = body.find(line => /^M1\s/i.test(line.trim()) && normalized(line).includes(arcaneLabels.get(subtype)));
      if ( !specific ) throw new Error(`Regra do Relicário Arcano não encontrada: ${subtype}.`);
      variants.push({
        ...weapon,
        name: `Relicário Arcano — ${subtype}`,
        baseName: weapon.name,
        subtype: `Arcano: ${subtype}`,
        body: [intro, `Relicário Arcano do tipo ${subtype}.`, specific.replace(/^M1\s+[^~]+~\s*/i, "M1 "), ...sharedArcane]
      });
    }
    return variants;
  }
  return [{ ...weapon, baseName: weapon.name, subtype: null, body }];
}

const generatedWeapons = allWeapons.flatMap(expandWeapon);
if ( generatedWeapons.length !== 41 ) throw new Error(`Esperados 41 feats após separar subtipos, encontrados ${generatedWeapons.length}.`);

function renderBody(body) {
  const chunks = [];
  let paragraph = [];
  let recipeRows = [];
  const flushParagraph = () => {
    if ( paragraph.length ) chunks.push(`<p>${escapeHtml(paragraph.join(" "))}</p>`);
    paragraph = [];
  };
  const flushRecipes = () => {
    if ( !recipeRows.length ) return;
    const rows = recipeRows.map(columns => `<tr>${columns.map(value => `<td>${escapeHtml(value)}</td>`).join("")}</tr>`).join("");
    chunks.push(`<table class="vf-weapon-recipes"><tbody>${rows}</tbody></table>`);
    recipeRows = [];
  };
  for ( const raw of body ) {
    const line = raw.trim();
    if ( !line ) { flushParagraph(); flushRecipes(); continue; }
    const columns = line.split("\t").map(value => value.trim());
    if ( columns.length >= 3 ) { flushParagraph(); recipeRows.push(columns); continue; }
    flushRecipes();
    const mastery = line.match(/^-?\s*M(\d+)\s*[-:]?\s*(.*)$/i);
    if ( mastery ) {
      flushParagraph();
      chunks.push(`<p class="vf-mastery" data-mastery="${mastery[1]}"><strong>M${mastery[1]}.</strong> ${escapeHtml(mastery[2])}</p>`);
    } else paragraph.push(line.replace(/^[-–]\s*/, ""));
  }
  flushParagraph(); flushRecipes();
  return chunks.join("");
}

function svgFor(weapon, index) {
  const projectile = weapon.group === "Projétil";
  const background = projectile ? "#263e56" : "#4e2947";
  const accent = projectile ? "#78bed4" : "#d2a7ca";
  const initials = weapon.name.split(/\s+/).map(word => word[0]).join("").slice(0, 2).toLocaleUpperCase("pt-BR");
  const motif = projectile ? "M13 34h34M39 24l10 10-10 10M17 25l8 9-8 9" : "M19 49l26-34M16 18l30 30M13 37l14 14M37 13l14 14";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="${escapeHtml(weapon.name)}">
  <rect x="2" y="2" width="60" height="60" rx="12" fill="${background}" stroke="${accent}" stroke-width="3"/>
  <path d="${motif}" fill="none" stroke="${accent}" stroke-width="3" stroke-linecap="round" opacity=".35"/>
  <circle cx="32" cy="32" r="15" fill="${background}" stroke="${accent}" stroke-width="2"/>
  <text x="32" y="38" text-anchor="middle" font-family="Georgia,serif" font-size="15" font-weight="700" fill="${accent}">${escapeHtml(initials)}</text>
</svg>\n`;
}

await rm(sourceDir, { recursive: true, force: true });
await rm(iconDir, { recursive: true, force: true });
await mkdir(sourceDir, { recursive: true });
await mkdir(iconDir, { recursive: true });

const attributeNames = ["For", "Des", "Con", "Car", "Man", "Apa", "Int", "Rac", "Sab"];
const folderIds = new Map();
for ( const [index, group] of groups.entries() ) {
  const id = idFor(`folder:${group.name}`);
  folderIds.set(group.name, id);
  const folder = {
    name: group.name, type: "Item", folder: null, sorting: "a", sort: (index + 1) * 100000,
    color: group.name === "Projétil" ? "#263e56" : "#4e2947", description: `Armas do grupo ${group.name}.`,
    flags: { "veritas-features": { category: "arma-maestria", weaponGroup: group.name } },
    _stats: { coreVersion: "13.351", systemId: "dnd5e", systemVersion: "5.3.3", createdTime: 0, modifiedTime: 0, lastModifiedBy: null },
    _id: id, _key: `!folders!${id}`
  };
  await writeFile(resolve(sourceDir, `_folder-${slugify(group.name)}.json`), `${JSON.stringify(folder, null, 2)}\n`, "utf8");
}

for ( const [index, weapon] of generatedWeapons.entries() ) {
  const slug = slugify(weapon.name);
  const attributes = Object.fromEntries(attributeNames.map((name, attributeIndex) => [name, weapon.attributes[attributeIndex]]));
  const usableAttributes = Object.entries(attributes).filter(([, value]) => value !== "-").map(([name, value]) => `${name} ${value}`).join(", ");
  const summary = `<dl class="vf-weapon-stats"><dt>Custo</dt><dd>${escapeHtml(weapon.cost)}</dd><dt>Dano</dt><dd>${escapeHtml(weapon.damage)}</dd><dt>Alcance</dt><dd>${escapeHtml(weapon.range)}</dd><dt>Crítico</dt><dd>${escapeHtml(weapon.critical)}</dd><dt>Peso</dt><dd>${escapeHtml(weapon.weight)}</dd></dl><p class="vf-weapon-attributes"><strong>Atributos:</strong> ${escapeHtml(usableAttributes || "—")}</p>`;
  const description = `<section class="vf-weapon-mastery">${summary}${renderBody(weapon.body)}</section>`;
  const item = {
    name: weapon.name, type: "feat", img: `modules/veritas-features/assets/armas/${slug}.svg`,
    system: {
      description: { value: description, chat: "" },
      source: { custom: `Veritas — Armas (${weapon.group})`, book: "", page: "", license: "", revision: 1, rules: "2014" },
      uses: { max: null, recovery: [], spent: 0 }, type: { value: "feat", subtype: "" }, prerequisites: { level: null },
      properties: [], requirements: `Arma (${weapon.group})`, activities: {}, enchantment: null, identifier: slug
    },
    effects: [], folder: folderIds.get(weapon.group),
    flags: { "veritas-features": { category: "arma-maestria", weaponGroup: weapon.group, baseWeapon: weapon.baseName, subtype: weapon.subtype, weapon: { cost: weapon.cost, damage: weapon.damage, range: weapon.range, critical: weapon.critical, weight: weapon.weight, attributes } } },
    _stats: { coreVersion: "13.351", systemId: "dnd5e", systemVersion: "5.3.3", createdTime: 0, modifiedTime: 0, lastModifiedBy: null },
    ownership: { default: 0 }, _id: idFor(weapon.name), sort: (index + 1) * 100000, _key: `!items!${idFor(weapon.name)}`
  };
  await writeFile(resolve(sourceDir, `${slug}.json`), `${JSON.stringify(item, null, 2)}\n`, "utf8");
  await writeFile(resolve(iconDir, `${slug}.svg`), svgFor(weapon, index), "utf8");
}

console.log(`Gerados ${generatedWeapons.length} feats de armas em ${groups.length} grupos (${allWeapons.length} armas-base).`);
