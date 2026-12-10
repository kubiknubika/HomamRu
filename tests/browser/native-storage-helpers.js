// Файлы живут в localStorage тестового браузера, а не в файловой системе Android.
export const fileNames = ["save-0.txt", "save-1.txt"];
const prefix = "mock-native-file:";

export async function installNativeStorage(page, { deferUpdates = false } = {}) {
  await page.addInitScript(
    ({ names, prefix: filePrefix, deferUpdates: deferred }) => {
      const missing = "OS-PLUG-FILE-0008";
      window.nativeCalls = [];
      window.pendingNativeSaveWrites = [];
      window.pendingNativeDumpWrites = [];
      window.updateRequests = [];
      window.androidBridge = {};
      window.Capacitor = {
        PluginHeaders: [
          {
            name: "Filesystem",
            methods: ["readdir", "readFile", "writeFile"].map((name) => ({
              name,
              rtype: "promise",
            })),
          },
          { name: "Share", methods: [{ name: "share", rtype: "promise" }] },
          {
            name: "GameUpdate",
            methods: ["check", "install"].map((name) => ({ name, rtype: "promise" })),
          },
        ],
        async nativePromise(plugin, method, options) {
          window.nativeCalls.push({ plugin, method, options });
          if (plugin === "GameUpdate") {
            if (deferred)
              return new Promise((resolve, reject) =>
                window.updateRequests.push({ method, options, resolve, reject }),
              );
            if (method === "check") return { available: false, buildId: "" };
            throw new Error(`Unexpected update method ${method}`);
          }
          if (plugin === "Share" && method === "share") return {};
          if (plugin !== "Filesystem") throw new Error(`Unexpected plugin ${plugin}.${method}`);
          if (method === "readdir") {
            if (sessionStorage.getItem("native-list") === "fail")
              throw new Error("directory denied");
            const files =
              sessionStorage.getItem("native-list") === "empty"
                ? []
                : names.filter((name) => localStorage.getItem(filePrefix + name) !== null);
            return { files: files.map((name) => ({ name })) };
          }
          if (method === "readFile") {
            if (sessionStorage.getItem("native-deny-read") === options.path)
              throw Object.assign(new Error("read denied"), { code: "OS-PLUG-FILE-0007" });
            if (sessionStorage.getItem("native-unknown-read") === options.path)
              throw Object.assign(new Error("file not found"), { code: "OS-PLUG-FILE-0013" });
            if (sessionStorage.getItem("native-bad-data") === options.path) return { data: null };
            const data = localStorage.getItem(filePrefix + options.path);
            if (data === null) throw Object.assign(new Error("missing"), { code: missing });
            return { data };
          }
          if (method === "writeFile") {
            if (options.directory === "CACHE") {
              if (sessionStorage.getItem("native-deny-cache") === "yes")
                throw new Error("cache denied");
              if (window.deferNativeDumpWrites) {
                await new Promise((resolve, reject) =>
                  window.pendingNativeDumpWrites.push({ resolve, reject }),
                );
              }
              return { uri: `file://cache/${options.path}` };
            }
            if (window.deferNativeSaveWrites) {
              await new Promise((resolve, reject) =>
                window.pendingNativeSaveWrites.push({ resolve, reject }),
              );
            }
            if (sessionStorage.getItem("native-deny-write") === options.path)
              throw new Error("write denied");
            localStorage.setItem(filePrefix + options.path, options.data);
            return { uri: `file://data/${options.path}` };
          }
          throw new Error(`Unexpected filesystem method ${method}`);
        },
      };
    },
    { names: fileNames, prefix, deferUpdates },
  );
}

export async function nativeCopies(page) {
  return page.evaluate(
    ({ names, prefix: filePrefix }) => names.map((name) => localStorage.getItem(filePrefix + name)),
    { names: fileNames, prefix },
  );
}

export async function nativeSaveWrites(page) {
  return page.evaluate(() =>
    window.nativeCalls.filter(
      (call) =>
        call.plugin === "Filesystem" &&
        call.method === "writeFile" &&
        call.options.directory === "DATA",
    ),
  );
}
