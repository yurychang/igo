const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("platform", process.platform);
contextBridge.exposeInMainWorld("matchStudy", {
  open: (sgf) => ipcRenderer.send("study:open", sgf),
});
contextBridge.exposeInMainWorld("files", {
  open: () => ipcRenderer.invoke("sgf:open"),
  save: (text, id) => ipcRenderer.invoke("sgf:save", text, id),
});
contextBridge.exposeInMainWorld("foxwq", {
  list: (name) => ipcRenderer.invoke("foxwq:list", name),
  get: (id) => ipcRenderer.invoke("foxwq:get", id),
});
contextBridge.exposeInMainWorld("ai", {
  warm: (settings) => ipcRenderer.send("ai:warm", settings),
  generate: (query, settings) =>
    ipcRenderer.invoke("ai:generate", query, settings),
  stop: () => ipcRenderer.send("ai:stop"),
  cancel: () => ipcRenderer.send("ai:cancel"),
  paths: () => ipcRenderer.invoke("ai:paths"),
  choose: (key, reset) => ipcRenderer.invoke("ai:choose", key, reset),
});
contextBridge.exposeInMainWorld("analysis", {
  start: (job) => ipcRenderer.invoke("analysis:start", job),
  warm: (backend) => ipcRenderer.send("analysis:warm", backend),
  cancel: (id) => ipcRenderer.send("analysis:cancel", id),
  close: () => ipcRenderer.send("analysis:close"),
  subscribe: (cb) => {
    const listener = (_, update) => cb(update);
    ipcRenderer.on("analysis:update", listener);
    return () => ipcRenderer.off("analysis:update", listener);
  },
});
contextBridge.exposeInMainWorld("archive", {
  save: (row) => ipcRenderer.invoke("library:save", row),
  list: (name, date, result, sources) =>
    ipcRenderer.invoke("library:list", name, date, result, sources),
  get: (id) => ipcRenderer.invoke("library:get", id),
  find: (sgf) => ipcRenderer.invoke("library:find", sgf),
  review: (line) => ipcRenderer.invoke("review:get", line),
  saveReview: (line, data) => ipcRenderer.invoke("review:save", line, data),
  evaluate: (id, query, visits, backend, options) =>
    ipcRenderer.invoke("library:evaluate", id, query, visits, backend, options),
  subscribe: (cb) => {
    const listener = (_, update) => cb(update);
    ipcRenderer.on("library:status", listener);
    return () => ipcRenderer.off("library:status", listener);
  },
  cancel: (id) => ipcRenderer.send("library:cancel", id),
});
contextBridge.exposeInMainWorld("updates", {
  get: () => ipcRenderer.invoke("updates:get"),
  enable: (flag) => ipcRenderer.invoke("updates:enable", flag),
  check: () => ipcRenderer.send("updates:check"),
  cancel: () => ipcRenderer.send("updates:cancel"),
  install: () => ipcRenderer.invoke("updates:install"),
  subscribe: (cb) => {
    const listener = (_, s) => cb(s);
    ipcRenderer.on("updates:state", listener);
    return () => ipcRenderer.off("updates:state", listener);
  },
});
contextBridge.exposeInMainWorld("win", {
  minimize: () => ipcRenderer.send("window:minimize"),
  maximize: () => ipcRenderer.send("window:maximize"),
  close: () => ipcRenderer.send("window:close"),
  isMaximized: () => ipcRenderer.invoke("window:maximized"),
  subscribe: (cb) => {
    const listener = (_, maximized) => cb(maximized);
    ipcRenderer.on("window:state", listener);
    return () => ipcRenderer.off("window:state", listener);
  },
});
contextBridge.exposeInMainWorld("gpu", {
  subscribe: (cb) => {
    const listener = (_, state) => cb(state);
    ipcRenderer.on("gpu:status", listener);
    return () => ipcRenderer.off("gpu:status", listener);
  },
});
