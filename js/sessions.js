(function (global) {
  const C = global.Citador = global.Citador || {};
  const U = C.Utils;
  const STORAGE_KEY = "citador-investigacion-session-v2";
  const APP_ID = "citador-trabajos-investigacion";
  const SESSION_VERSION = 3;
  const NORMS = new Set(["AAA", "APA7", "ASA", "CHICAGO", "CSE", "HARDVARD", "MLA", "TURABIAN"]);

  function normalizeData(input) {
    const output = {};
    if (!input || typeof input !== "object" || Array.isArray(input)) return output;
    Object.keys(input).forEach(key => {
      const value = input[key];
      if (key === "_authors" && value && typeof value === "object" && !Array.isArray(value)) {
        output._authors = {};
        Object.keys(value).forEach(fieldId => {
          const list = Array.isArray(value[fieldId]) ? value[fieldId] : [];
          output._authors[fieldId] = list.map(person => ({
            fn: U.clean(person && person.fn),
            mn: U.clean(person && person.mn),
            ln1: U.clean(person && person.ln1),
            ln2: U.clean(person && person.ln2)
          })).filter(person => person.fn || person.mn || person.ln1 || person.ln2);
        });
      } else if (typeof value === "string" || typeof value === "number") {
        output[key] = String(value);
      }
    });
    return output;
  }

  function normalizeSource(source) {
    if (!source || typeof source !== "object" || Array.isArray(source)) return null;
    const data = normalizeData(source.data);
    const hasData = Object.keys(data).some(key => {
      if (key === "_authors") return Object.values(data._authors).some(list => list.length);
      return U.clean(data[key]) !== "";
    });
    if (!hasData) return null;
    return {
      id: String(source.id || U.makeId()),
      normId: String(source.normId || "APA7"),
      docType: String(source.docType || "VARIOS"),
      data,
      selected: source.selected !== false,
      createdAt: source.createdAt || new Date().toISOString()
    };
  }

  function normalizeSources(raw) {
    if (!Array.isArray(raw)) throw new Error("La sesión no contiene una lista válida de fuentes.");
    const sources = raw.map(normalizeSource);
    if (sources.some(source => !source)) {
      throw new Error("El archivo contiene una fuente con estructura inválida.");
    }
    return sources;
  }

  function normalizePerson(person) {
    return {
      fn: U.clean(person && person.fn),
      mn: U.clean(person && person.mn),
      ln1: U.clean(person && person.ln1),
      ln2: U.clean(person && person.ln2)
    };
  }

  function normalizeDraft(draft) {
    if (!draft || typeof draft !== "object" || Array.isArray(draft)) {
      throw new Error("El borrador tiene una estructura inválida.");
    }
    if (draft.fields != null && (typeof draft.fields !== "object" || Array.isArray(draft.fields))) {
      throw new Error("El borrador contiene campos con estructura inválida.");
    }
    if (draft.authors != null && (typeof draft.authors !== "object" || Array.isArray(draft.authors))) {
      throw new Error("El borrador contiene autores con estructura inválida.");
    }
    if (draft.personalAuthorData != null
      && (typeof draft.personalAuthorData !== "object" || Array.isArray(draft.personalAuthorData))) {
      throw new Error("El borrador contiene datos de autor con estructura inválida.");
    }
    const fields = normalizeData(draft.fields);
    const authorData = normalizeData({ _authors: draft.authors || {} });
    const personal = draft.personalAuthorData && typeof draft.personalAuthorData === "object"
      ? {
        fields: String(draft.personalAuthorData.fields || ""),
        authors: Array.isArray(draft.personalAuthorData.authors)
          ? draft.personalAuthorData.authors.map(normalizePerson)
          : []
      }
      : null;
    return {
      fields,
      authors: authorData._authors || {},
      corporateAuthor: Boolean(draft.corporateAuthor),
      ...(personal ? { personalAuthorData: personal } : {})
    };
  }

  function normalizeAuthorEditor(editor) {
    if (editor == null) return null;
    if (!editor || typeof editor !== "object" || Array.isArray(editor)
      || typeof editor.fieldId !== "string" || typeof editor.label !== "string"
      || !Array.isArray(editor.working)) {
      throw new Error("El editor de nombres tiene una estructura inválida.");
    }
    const inputs = editor.inputs && typeof editor.inputs === "object" ? editor.inputs : {};
    return {
      fieldId: editor.fieldId,
      label: editor.label,
      working: editor.working.map(normalizePerson),
      editingIndex: Number.isInteger(editor.editingIndex) ? editor.editingIndex : null,
      inputs: {
        fn: U.clean(inputs.fn),
        mn: U.clean(inputs.mn),
        ln1: U.clean(inputs.ln1),
        ln2: U.clean(inputs.ln2)
      }
    };
  }

  function normalizeDocument(input) {
    const legacyArray = Array.isArray(input);
    if (!legacyArray && (!input || typeof input !== "object")) {
      throw new Error("La estructura del archivo no es una sesión reconocible.");
    }
    if (!legacyArray && input.app && input.app !== APP_ID) {
      throw new Error("El archivo no pertenece a esta aplicación.");
    }
    const rawSources = legacyArray ? input : input.sources;
    const sources = normalizeSources(rawSources);
    const document = {
      app: APP_ID,
      version: SESSION_VERSION,
      sources,
      currentNormId: "APA7",
      currentDocType: null,
      turabianSystem: "notes-bibliography",
      cseSystem: "citation-sequence",
      drafts: {},
      authorEditor: null,
      citationOptions: {
        inicio: { author: false, year: false, title: false },
        final: { author: false, year: false, title: false }
      },
      editingSourceId: null
    };
    if (legacyArray) return document;

    const normId = String(input.currentNormId || "APA7").toUpperCase();
    if (!NORMS.has(normId)) throw new Error("El archivo contiene una norma no reconocida.");
    document.currentNormId = normId;
    document.currentDocType = typeof input.currentDocType === "string" ? input.currentDocType : null;
    document.turabianSystem = input.turabianSystem === "author-date" ? "author-date" : "notes-bibliography";
    document.cseSystem = ["name-year", "citation-name", "citation-sequence"].includes(input.cseSystem)
      ? input.cseSystem
      : "citation-sequence";
    if (input.drafts != null) {
      if (typeof input.drafts !== "object" || Array.isArray(input.drafts)) {
        throw new Error("El archivo contiene borradores con estructura inválida.");
      }
      Object.keys(input.drafts).forEach(key => {
        document.drafts[key] = normalizeDraft(input.drafts[key]);
      });
    }
    document.authorEditor = normalizeAuthorEditor(input.authorEditor);
    if (input.citationOptions != null
      && (typeof input.citationOptions !== "object" || Array.isArray(input.citationOptions))) {
      throw new Error("El archivo contiene opciones de cita con estructura inválida.");
    }
    if (input.citationOptions) {
      ["inicio", "final"].forEach(type => {
        const options = input.citationOptions[type];
        if (!options || typeof options !== "object") return;
        ["author", "year", "title"].forEach(field => {
          document.citationOptions[type][field] = options[field] === true;
        });
      });
    }
    document.editingSourceId = typeof input.editingSourceId === "string" ? input.editingSourceId : null;
    return document;
  }

  function saveLocal(document) {
    try {
      const normalized = normalizeDocument(document);
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
      return true;
    } catch (error) {
      U.showToast("No se pudo guardar el borrador local. Exporta una copia de respaldo.");
      return false;
    }
  }

  function loadLocal() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      return raw ? normalizeDocument(JSON.parse(raw)) : null;
    } catch (error) {
      U.showToast("No se pudo recuperar el borrador local. Puedes importar una copia JSON.");
      return null;
    }
  }

  function clearLocal() {
    try {
      global.localStorage.removeItem(STORAGE_KEY);
      return true;
    } catch (error) {
      U.showToast("No se pudo limpiar el borrador local.");
      return false;
    }
  }

  function serialize(document) {
    const normalized = normalizeDocument(document);
    return JSON.stringify({ ...normalized, exportedAt: new Date().toISOString() }, null, 2);
  }

  function exportDocument(document) {
    const blob = new Blob([serialize(document)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = global.document.createElement("a");
    anchor.href = url;
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    anchor.download = `citador_respaldo_${stamp}.json`;
    global.document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    global.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function importDocument(file) {
    if (!file) return null;
    let parsed;
    try {
      const text = typeof file.text === "function"
        ? await file.text()
        : await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ""));
          reader.onerror = () => reject(reader.error);
          reader.readAsText(file);
        });
      parsed = JSON.parse(text);
    } catch (error) {
      throw new Error("El archivo no contiene un JSON válido.");
    }
    return normalizeDocument(parsed);
  }

  async function writeFile(handle, document) {
    const writable = await handle.createWritable();
    try {
      await writable.write(serialize(document));
      await writable.close();
    } catch (error) {
      await writable.abort();
      throw error;
    }
  }

  function comparable(document) {
    const normalized = normalizeDocument(document);
    return JSON.stringify(normalized);
  }

  C.Sessions = {
    clearLocal,
    comparable,
    exportDocument,
    importDocument,
    loadLocal,
    normalizeDocument,
    saveLocal,
    writeFile
  };
})(window);
