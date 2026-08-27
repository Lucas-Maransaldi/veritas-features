const MODULE_ID = "veritas-features";

Hooks.once("init", () => {
  registerSettings();

  console.info(`${MODULE_ID} | ${game.i18n.localize("VF.Log.Initializing")}`);
});

Hooks.once("setup", () => {
  game.veritasFeatures = {
    id: MODULE_ID,
    version: game.modules.get(MODULE_ID)?.version,
    features: new Map(),
    api: {}
  };
});

Hooks.once("ready", () => {
  if ( game.system.id !== "dnd5e" ) {
    ui.notifications.error(game.i18n.localize("VF.Notifications.WrongSystem"));
    return;
  }

  debug("Módulo pronto.");
  Hooks.callAll("veritasFeatures.ready", game.veritasFeatures);
});

function registerSettings() {
  game.settings.register(MODULE_ID, "debug", {
    name: "VF.Settings.Debug.Name",
    hint: "VF.Settings.Debug.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
    requiresReload: false
  });
}

function debug(...messages) {
  if ( !game.settings.get(MODULE_ID, "debug") ) return;
  console.debug(`${MODULE_ID} |`, ...messages);
}

export { MODULE_ID, debug };
