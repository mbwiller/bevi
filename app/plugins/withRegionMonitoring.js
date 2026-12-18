const { withInfoPlist } = require('expo/config-plugins');

// SDK 57 auto-applies expo-task-manager's legacy plugin, which adds "fetch"
// even for an app that only monitors regions. Bevi schedules no fetch tasks.
module.exports = function withRegionMonitoring(config) {
  return withInfoPlist(config, (mod) => {
    const modes = mod.modResults.UIBackgroundModes;
    if (Array.isArray(modes)) mod.modResults.UIBackgroundModes = modes.filter((mode) => mode !== 'fetch');
    return mod;
  });
};
