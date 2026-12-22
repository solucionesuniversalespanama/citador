(function (global) {
  const C = global.Citador = global.Citador || {};
  const U = C.Utils;
  const STORAGE_KEY = "citador-investigacion-session-v2";
  const SESSION_VERSION = 2;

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
    const list = Array.isArray(raw) ? raw : [];
    return list.map(normalizeSource).filter(Boolean);
  }

  function saveLocal(sources) {
    try {
      const normalized = normalizeSources(sources);
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
      return true;
    } catch (error) {
      U.showToast("No se pudo guardar la sesión en este navegador.");
      return false;
    }
  }

  function loadLocal() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      return normalizeSources(JSON.parse(raw));
    } catch (error) {
      return [];
    }
  }

  function exportSession(sources) {
    if (!sources.length) {
      U.showToast("No hay fuentes guardadas para exportar.");
      return;
    }
    const payload = {
      app: "citador-trabajos-investigacion",
      version: SESSION_VERSION,
      exportedAt: new Date().toISOString(),
      sources
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    anchor.download = `citador_sesion_${stamp}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    U.showToast("Sesión descargada en formato JSON.");
  }

  async function importSession(file) {
    if (!file) return null;
    let parsed;
    try {
      let text;
      if (typeof file.text === "function") {
        text = await file.text();
      } else {
        text = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ""));
          reader.onerror = () => reject(reader.error);
          reader.readAsText(file);
        });
      }
      parsed = JSON.parse(text);
    } catch (error) {
      throw new Error("El archivo no contiene un JSON válido.");
    }
    // Compatibilidad: también acepta el arreglo plano exportado por la primera versión.
    const rawSources = Array.isArray(parsed) ? parsed : parsed && Array.isArray(parsed.sources) ? parsed.sources : null;
    if (!rawSources) throw new Error("La estructura del archivo no es una sesión reconocible.");
    const normalized = normalizeSources(rawSources);
    if (rawSources.length && !normalized.length) {
      throw new Error("No se encontraron fuentes válidas dentro de la sesión.");
    }
    return normalized;
  }

  C.Sessions = { saveLocal, loadLocal, exportSession, importSession, normalizeSources };
})(window);
