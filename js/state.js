(function (global) {
  const Citador = global.Citador = global.Citador || {};
  Citador.State = {
    sources: [],
    currentRule: null,
    ruleCache: {},
    currentNormId: "APA7",
    currentDocType: null,
    turabianSystem: "notes-bibliography",
    cseSystem: "citation-sequence",
    currentDraft: { fields: {}, authors: {} },
    drafts: {},
    authorEditor: null,
    editingSourceId: null,
    citationOptions: {
      inicio: { author: false, year: false, title: false },
      final: { author: false, year: false, title: false }
    },
    toastTimer: null,
    autoSaveTimer: null,
    fileHandle: null,
    fileName: "",
    fileWritePromise: Promise.resolve(),
    fileBaseline: null,
    changesEnArchivo: false,
    pendingLocalDraft: null,
    broadcastChannel: null,
    tabId: null,
    openTabs: new Set()
  };
})(window);
