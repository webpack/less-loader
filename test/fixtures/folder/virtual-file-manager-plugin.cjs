module.exports = {
  install(less, pluginManager) {
    class VirtualFileManager extends less.FileManager {
      supports(filename) {
        return filename === "virtual-colors.less";
      }

      supportsSync(filename) {
        return filename === "virtual-colors.less";
      }

      loadFile(filename) {
        return Promise.resolve({ filename, contents: "@color: red;" });
      }

      loadFileSync(filename) {
        return { filename, contents: "@color: red;" };
      }
    }

    pluginManager.addFileManager(new VirtualFileManager());
  },
};
