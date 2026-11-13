# Veritas Features

Módulo para Foundry VTT 13.351–14 e D&D5e 5.2.4–6.0.6.

## Instalação

No Foundry VTT, abra **Add-on Modules**, escolha **Install Module** e cole esta URL em **Manifest URL**:

```text
https://raw.githubusercontent.com/Lucas-Maransaldi/veritas-features/main/module.json
```

Também é possível baixar o ZIP da versão mais recente pela página de releases do GitHub.

## Objetivo

Adicionar recursos customizados e automações do sistema Veritas, mantendo as funcionalidades desacopladas do módulo `veritas-status-effects`.

## Estrutura

- `scripts/main.mjs`: ciclo de vida e API pública do módulo.
- `scripts/features/`: implementações das features.
- `scripts/automations/`: regras acionadas por hooks do Foundry e do D&D5e.
- `templates/`: interfaces Handlebars.
- `styles/`: estilos isolados pelo prefixo `vf`.
- `assets/`: ícones e recursos visuais.
- `lang/`: traduções.

## Compêndios

- **Veritas: Naturezas Psicológicas**: 48 features descritivas baseadas em `naturezas.md`, cada uma com seu próprio ícone SVG.
- **Veritas: Antecedentes**: 45 features baseadas em `antecedentes.md`, organizadas em nove pastas e separadas por intensidade de I a V.
- **Veritas: Bônus e Ônus**: 166 features baseadas em `bonus-onus.md`, organizadas por natureza e categoria, com cada custo disponível separadamente.
- **Veritas: Religiões**: 160 features de 40 divindades baseadas em `religioes.md`, organizadas por panteão e divindade. Cada divindade possui uma feature descritiva e três benefícios (`Bênção`, `Seguidor` e `Devoto`).
- **Veritas: Armas (Maestria)**: 41 feats baseados em `armas`, organizados em Especiais e Projétil para serem arrastados à aba de armas do `magias-e-skills`. Armas com escolhas incompatíveis, como Relicários e Bumerangues, são separadas por subtipo.
- **Veritas: Encantamentos**: feats baseados em `encantamentos.md`, organizados por aplicação e categoria, com nível mínimo e efeito descritos individualmente.

Para reconstruir o compêndio depois de editar o documento-fonte:

```powershell
node tools/build-naturezas.mjs
npx --yes --package @foundryvtt/foundryvtt-cli@3.0.4 fvtt package pack -n naturezas --inputDirectory _source/naturezas --outputDirectory packs
```

Para reconstruir os antecedentes:

```powershell
node tools/build-antecedentes.mjs
npx --yes --package @foundryvtt/foundryvtt-cli@3.0.4 fvtt package pack -n antecedentes --inputDirectory _source/antecedentes --outputDirectory packs
```

Para reconstruir os bônus e ônus:

```powershell
node tools/build-bonus-onus.mjs
npx --yes --package @foundryvtt/foundryvtt-cli@3.0.4 fvtt package pack -n bonus-onus --inputDirectory _source/bonus-onus --outputDirectory packs
```

Para reconstruir as religiões:

```powershell
node tools/build-religioes.mjs
npx --yes --package @foundryvtt/foundryvtt-cli@3.0.4 fvtt package pack -n religioes --inputDirectory _source/religioes --outputDirectory packs
```

Para reconstruir as armas:

```powershell
node tools/build-armas.mjs
npx --yes --package @foundryvtt/foundryvtt-cli@3.0.4 fvtt package pack -n armas --inputDirectory _source/armas --outputDirectory packs
```

Para reconstruir os encantamentos:

```powershell
node tools/build-encantamentos.mjs
npx.cmd --yes --package @foundryvtt/foundryvtt-cli@3.0.4 fvtt package pack -n encantamentos --inputDirectory _source/encantamentos --outputDirectory packs
```

## API

Após o hook `ready`, a base do módulo fica disponível em:

```js
game.veritasFeatures
```

Outros módulos e macros podem aguardar:

```js
Hooks.once("veritasFeatures.ready", api => {
  console.log(api);
});
```

## Instalação para desenvolvimento

Vincule esta pasta como `Data/modules/veritas-features`, ative o módulo no mundo D&D5e e recarregue o Foundry.
