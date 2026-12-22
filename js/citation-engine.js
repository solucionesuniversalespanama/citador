(function (global) {
  const C = global.Citador = global.Citador || {};

  function build(data, docType, rule, citationOptions) {
    if (!rule || !rule.id) throw new Error("No se ha cargado la configuración de la norma.");
    const formatter = C.Normas && C.Normas[rule.id];
    if (!formatter || typeof formatter.buildReference !== "function") {
      throw new Error(`No se encontró el generador para la norma ${rule.name || rule.id}.`);
    }
    const citations = formatter.buildCitations(data || {}, docType, rule, citationOptions);
    const reference = formatter.buildReference(data || {}, docType, rule, citationOptions);
    return { citations, reference };
  }

  C.Engine = { build };
})(window);
