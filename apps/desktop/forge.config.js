/**
 * Electron Forge configuration.
 * Builds distributables for Windows (Squirrel), Linux (deb), macOS (dmg + zip).
 */

module.exports = {
  packagerConfig: {
    name: "Constellia",
    executableName: "constellia",
    icon: "assets/icon",
    asar: true,
  },
  rebuildConfig: {},
  makers: [
    {
      name: "@electron-forge/maker-squirrel",
      platforms: ["win32"],
      config: {
        name: "Constellia",
        setupIcon: "assets/icon.ico",
      },
    },
    {
      name: "@electron-forge/maker-zip",
      platforms: ["darwin"],
    },
    {
      name: "@electron-forge/maker-dmg",
      platforms: ["darwin"],
      config: {
        background: "assets/dmg-background.png",
        format: "ULFO",
      },
    },
    {
      name: "@electron-forge/maker-deb",
      platforms: ["linux"],
      config: {
        options: {
          maintainer: "Constellia Contributors",
          homepage: "https://github.com/constellia/constellia",
          categories: ["Network", "Chat"],
        },
      },
    },
  ],
};
