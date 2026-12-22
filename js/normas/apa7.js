(function (global) {
  const C = global.Citador = global.Citador || {};
  C.Normas = C.Normas || {};

  const clean = value => String(value == null ? "" : value).trim();
  const escapeHtml = value => String(value == null ? "" : value)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const italic = value => clean(value) ? `<em>${escapeHtml(clean(value))}</em>` : "";

  function splitInitials(value) {
    return clean(value).split(/\s+/).filter(Boolean).map(part => `${Array.from(part)[0].toLocaleUpperCase("es")}.`);
  }

  function parseLegacyAuthor(raw) {
    return C.Utils && typeof C.Utils.parsePersonText === "function"
      ? C.Utils.parsePersonText(raw)
      : null;
  }

  function people(data, fieldId) {
    const stored = data && data._authors && data._authors[fieldId];
    if (Array.isArray(stored)) {
      return stored.filter(person => person && [person.fn, person.mn, person.ln1, person.ln2].some(v => clean(v)));
    }
    const raw = clean(data && data[fieldId]);
    if (!raw) return [];
    return raw.split(/\s*;\s*/).map(parseLegacyAuthor).filter(Boolean);
  }

  function personSurname(person) {
    return [person.ln1, person.ln2].map(clean).filter(Boolean).join(" ");
  }

  function formatPersonReference(person) {
    const surname = personSurname(person);
    const initials = splitInitials([person.fn, person.mn].filter(Boolean).join(" ")).join(" ");
    if (surname && initials) return `${surname}, ${initials}`;
    if (surname) return surname;
    return [person.fn, person.mn].map(clean).filter(Boolean).join(" ");
  }

  function formatPeopleReference(list) {
    const formatted = list.map(formatPersonReference).filter(Boolean);
    if (!formatted.length) return "";
    if (formatted.length === 1) return formatted[0];
    if (formatted.length > 20) {
      return `${formatted.slice(0, 19).join(", ")}, …, ${formatted[formatted.length - 1]}`;
    }
    if (formatted.length === 2) return `${formatted[0]}, & ${formatted[1]}`;
    return `${formatted.slice(0, -1).join(", ")}, & ${formatted[formatted.length - 1]}`;
  }

  function primaryAuthorField(docType) {
    if (docType === "FUNCIÓN") return "escritor";
    return "autor";
  }

  function editorRole(data, fieldId) {
    const list = people(data, fieldId);
    if (!list.length) return "";
    return `${formatPeopleReference(list)} (${list.length === 1 ? "Ed." : "Eds."})`;
  }

  function referenceAuthor(data, docType) {
    const field = primaryAuthorField(docType);
    const list = people(data, field);
    if (list.length) return formatPeopleReference(list);
    if (field !== "autor" && people(data, "autor").length) return formatPeopleReference(people(data, "autor"));
    if (docType === "LIBRO") {
      const editors = editorRole(data, "editor");
      if (editors) return editors;
    }
    return clean(data.autor_corp);
  }

  function citationAuthor(data, docType) {
    const field = primaryAuthorField(docType);
    const list = people(data, field);
    if (list.length) {
      const surnames = list.map(person => personSurname(person) || [person.fn, person.mn].map(clean).filter(Boolean).join(" "));
      if (list.length >= 3) return `${surnames[0]} et al.`;
      if (list.length === 2) return `${surnames[0]} & ${surnames[1]}`;
      return surnames[0];
    }
    if (field !== "autor" && people(data, "autor").length) return citationAuthor({ ...data, escritor: data.autor, _authors: { ...(data._authors || {}), escritor: people(data, "autor") } }, "FUNCIÓN");
    if (docType === "LIBRO") {
      const editors = people(data, "editor");
      if (editors.length) {
        const surnames = editors.map(person => personSurname(person) || [person.fn, person.mn].map(clean).filter(Boolean).join(" "));
        if (surnames.length >= 3) return `${surnames[0]} et al.`;
        if (surnames.length === 2) return `${surnames[0]} & ${surnames[1]}`;
        return surnames[0];
      }
    }
    return clean(data.autor_corp);
  }

  function yearValue(data) {
    return clean(data.anio) || "s.f.";
  }

  function dateValue(data, includeMonthDay) {
    const year = yearValue(data);
    if (year === "s.f.") return "(s.f.)";
    if (!includeMonthDay) return `(${year})`;
    const month = clean(data.mes);
    const day = clean(data.dia);
    if (!month && !day) return `(${year})`;
    return `(${year}${month ? `, ${month}` : ""}${day ? ` ${day}` : ""})`;
  }

  function citationTitle(data, docType) {
    const title = clean(data.titulo) || clean(data.titulo_libro) || clean(data.nombre_sitio) || clean(data.titulo_periodico) || "Sin título";
    return `“${title}”`;
  }

  function formatCitation(data, docType, options) {
    const suppress = options || {};
    const author = suppress.author ? "" : (citationAuthor(data, docType));
    let label = author;
    if (suppress.author && !suppress.title) label = citationTitle(data, docType);
    const year = suppress.year ? "" : yearValue(data);
    return { label, year };
  }

  function buildCitations(data, docType, rule, citationOptions) {
    const inicioOptions = citationOptions && citationOptions.inicio ? citationOptions.inicio : {};
    const finalOptions = citationOptions && citationOptions.final ? citationOptions.final : {};
    const inicio = formatCitation(data, docType, inicioOptions);
    const final = formatCitation(data, docType, finalOptions);
    let inicioText = "";
    if (inicio.label && inicio.year) inicioText = `${inicio.label} (${inicio.year})`;
    else if (inicio.label) inicioText = inicio.label;
    else if (inicio.year) inicioText = `(${inicio.year})`;

    let finalText = "";
    if (final.label && final.year) finalText = `(${final.label}, ${final.year})`;
    else if (final.label) finalText = `(${final.label})`;
    else if (final.year) finalText = `(${final.year})`;

    return { inicio: inicioText || "—", final: finalText || "—" };
  }

  function sentence(value) {
    const text = clean(value);
    if (!text) return "";
    return /[.!?]$/.test(text) ? text : `${text}.`;
  }

  function linkValue(data) {
    const doi = clean(data.doi);
    if (doi) {
      const normalized = doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").replace(/^doi:\s*/i, "");
      return `https://doi.org/${normalized}`;
    }
    return clean(data.url);
  }

  function coreParts(data, docType, options) {
    const opts = options || {};
    const author = referenceAuthor(data, docType);
    const date = dateValue(data, opts.includeMonthDay !== false);
    const title = clean(data[opts.titleKey || "titulo"]) || clean(opts.fallbackTitle && data[opts.fallbackTitle]) || "";
    const titleHtml = title ? (opts.italicTitle ? italic(title) : escapeHtml(title)) : "";
    const parts = [];
    if (author) parts.push(sentence(escapeHtml(author) + (opts.authorRole ? ` (${escapeHtml(opts.authorRole)})` : "")));
    else if (titleHtml) parts.push(sentence(titleHtml + (opts.titleSuffix || "")));
    else parts.push(sentence("Sin título"));
    parts.push(sentence(date));
    if (author && titleHtml) parts.push(sentence(titleHtml + (opts.titleSuffix || "")));
    return { parts, author, title, titleHtml };
  }

  function appendParts(parts, values) {
    values.forEach(value => { if (clean(value)) parts.push(value); });
  }

  function finish(parts, data, includeLink) {
    const htmlParts = parts.filter(Boolean);
    const link = includeLink === false ? "" : linkValue(data);
    let html = htmlParts.join(" ").replace(/\s+/g, " ").trim();
    if (link) html = `${html}${html ? " " : ""}${escapeHtml(link)}`;
    html = html.replace(/\s+\./g, ".").replace(/\.\./g, ".");
    const text = html.replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
    return { html, text };
  }

  function formatEditors(data, fieldId) {
    const list = people(data, fieldId);
    return list.length ? formatPeopleReference(list) : "";
  }

  function buildBook(data, docType) {
    const core = coreParts(data, docType, { italicTitle: true, includeMonthDay: false });
    const parts = [...core.parts];
    const details = [];
    if (clean(data.edicion)) details.push(`${escapeHtml(clean(data.edicion))}`);
    if (clean(data.volumen)) details.push(`Vol. ${escapeHtml(clean(data.volumen))}`);
    if (clean(data.traductor)) details.push(`Trad. ${escapeHtml(formatEditors(data, "traductor") || clean(data.traductor))}`);
    if (details.length && core.titleHtml && core.author) {
      const titleIndex = 2;
      if (parts[titleIndex]) parts[titleIndex] = parts[titleIndex].replace(/\.$/, ` (${details.join("; ")}).`);
    } else if (details.length && !core.author && parts[0]) {
      parts[0] = parts[0].replace(/\.$/, ` (${details.join("; ")}).`);
    }
    appendParts(parts, [sentence(escapeHtml(data.editorial))]);
    return finish(parts, data);
  }

  function buildChapter(data, docType) {
    const core = coreParts(data, docType, { includeMonthDay: false });
    const parts = [...core.parts];
    const editor = formatEditors(data, "editor");
    const editorCount = people(data, "editor").length;
    const bookAuthor = formatEditors(data, "autor_libro");
    const contributor = editor ? `${escapeHtml(editor)} (${editorCount === 1 ? "Ed." : "Eds."})` : bookAuthor ? escapeHtml(bookAuthor) : "";
    const bookTitle = clean(data.titulo_libro);
    let container = "";
    if (contributor || bookTitle) {
      container = "En ";
      if (contributor) container += `${contributor}${bookTitle ? ", " : ""}`;
      if (bookTitle) container += italic(bookTitle);
      if (clean(data.paginas)) container += ` (pp. ${escapeHtml(data.paginas)})`;
      container = sentence(container);
    } else if (clean(data.paginas)) {
      container = sentence(`pp. ${escapeHtml(data.paginas)}`);
    }
    appendParts(parts, [container, sentence(escapeHtml(data.editorial))]);
    return finish(parts, data);
  }

  function buildJournal(data, docType) {
    const core = coreParts(data, docType, { includeMonthDay: true });
    const parts = [...core.parts];
    const journal = clean(data.nombre_journal);
    const volume = clean(data.volumen);
    const issue = clean(data.numero);
    const pages = clean(data.paginas);
    let publication = "";
    if (journal) publication += italic(journal);
    if (volume) publication += `${publication ? ", " : ""}${italic(volume)}`;
    if (issue) publication += `(${escapeHtml(issue)})`;
    if (pages) publication += `${publication ? ", " : ""}${escapeHtml(pages)}`;
    appendParts(parts, [sentence(publication)]);
    return finish(parts, data);
  }

  function buildNewspaper(data, docType) {
    const core = coreParts(data, docType, { includeMonthDay: true });
    const parts = [...core.parts];
    appendParts(parts, [sentence(italic(data.titulo_periodico))]);
    return finish(parts, data);
  }

  function buildConference(data, docType) {
    const core = coreParts(data, docType, { includeMonthDay: false });
    const parts = [...core.parts];
    const editor = formatEditors(data, "editor");
    const editorCount = people(data, "editor").length;
    const name = clean(data.nombre_conf);
    let proceedings = "";
    if (editor || name) {
      proceedings = "En ";
      if (editor) proceedings += `${escapeHtml(editor)} (${editorCount === 1 ? "Ed." : "Eds."})${name ? ", " : ""}`;
      if (name) proceedings += italic(name);
      if (clean(data.paginas)) proceedings += ` (pp. ${escapeHtml(data.paginas)})`;
      proceedings = sentence(proceedings);
    }
    appendParts(parts, [proceedings, sentence(escapeHtml(data.editorial))]);
    return finish(parts, data);
  }

  function buildReport(data, docType) {
    const core = coreParts(data, docType, { italicTitle: true, includeMonthDay: false });
    const parts = [...core.parts];
    const reportType = clean(data.tipo_informe);
    if (reportType) appendParts(parts, [sentence(`(${escapeHtml(reportType)})`)]);
    appendParts(parts, [sentence(escapeHtml(data.institucion)), sentence(escapeHtml(data.editorial))]);
    return finish(parts, data);
  }

  function buildWebsite(data, docType) {
    const title = clean(data.titulo) || clean(data.nombre_sitio);
    const author = referenceAuthor(data, docType);
    const year = dateValue(data, true);
    const parts = [];
    if (author) parts.push(sentence(escapeHtml(author)));
    else parts.push(sentence(escapeHtml(title || "Sin título")));
    parts.push(sentence(year));
    if (author && title) parts.push(sentence(italic(title)));
    const site = clean(data.nombre_sitio);
    const normalizedSite = site.toLocaleLowerCase("es");
    const normalizedTitle = title.toLocaleLowerCase("es");
    const normalizedAuthor = (author || "").toLocaleLowerCase("es");
    if (site && normalizedSite !== normalizedAuthor && normalizedSite !== normalizedTitle) {
      parts.push(sentence(escapeHtml(site)));
    }
    return finish(parts, data);
  }

  function buildElectronic(data, docType) {
    const core = coreParts(data, docType, { italicTitle: true, includeMonthDay: true });
    const parts = [...core.parts];
    appendParts(parts, [sentence(italic(data.titulo_pub))]);
    return finish(parts, data);
  }

  function buildArtwork(data, docType) {
    const core = coreParts(data, docType, { italicTitle: true, includeMonthDay: false });
    const parts = [...core.parts];
    const medium = clean(data.medio) || "Obra de arte";
    appendParts(parts, [sentence(`[${escapeHtml(medium)}]`), sentence(escapeHtml(data.institucion))]);
    if (clean(data.ciudad)) appendParts(parts, [sentence(escapeHtml(data.ciudad))]);
    return finish(parts, data);
  }

  function buildSound(data, docType) {
    const core = coreParts(data, docType, { includeMonthDay: false });
    const parts = [...core.parts];
    const album = clean(data.titulo_album);
    const label = clean(data.productora);
    const title = clean(data.titulo);
    if (title) {
      const titleIndex = core.author ? 2 : 0;
      if (parts[titleIndex]) parts[titleIndex] = sentence(`${escapeHtml(title)} [Grabación de audio]`);
    }
    if (album) appendParts(parts, [sentence(`En ${italic(album)}`)]);
    if (label) appendParts(parts, [sentence(escapeHtml(label))]);
    if (clean(data.medio)) appendParts(parts, [sentence(`[${escapeHtml(data.medio)}]`)]);
    return finish(parts, data);
  }

  function buildPerformance(data, docType) {
    const core = coreParts(data, docType, { italicTitle: true, includeMonthDay: false, titleKey: "titulo" });
    const parts = [...core.parts];
    appendParts(parts, [sentence("[Obra teatral]"), sentence(escapeHtml(data.teatro)), sentence(escapeHtml(data.ciudad))]);
    return finish(parts, data);
  }

  function buildFilm(data, docType) {
    const core = coreParts(data, docType, { italicTitle: true, includeMonthDay: false });
    const parts = [...core.parts];
    if (core.author && parts[0]) parts[0] = parts[0].replace(/\.$/, " (Director).");
    appendParts(parts, [sentence("[Película]"), sentence(escapeHtml(data.distribuidora))]);
    return finish(parts, data);
  }

  function buildInterview(data, docType) {
    const core = coreParts(data, docType, { includeMonthDay: true });
    const parts = [...core.parts];
    const interviewer = formatEditors(data, "entrevistador");
    if (interviewer) appendParts(parts, [sentence(`Entrevista por ${escapeHtml(interviewer)}`)]);
    if (clean(data.medio)) appendParts(parts, [sentence(italic(data.medio))]);
    return finish(parts, data);
  }

  function buildPatent(data, docType) {
    const core = coreParts(data, docType, { includeMonthDay: false });
    const parts = [...core.parts];
    if (clean(data.num_patente)) appendParts(parts, [sentence(`Patente n.º ${escapeHtml(data.num_patente)}`)]);
    if (clean(data.pais)) appendParts(parts, [sentence(escapeHtml(data.pais))]);
    return finish(parts, data, false);
  }

  function buildCase(data) {
    const title = clean(data.titulo) || "Sin título";
    const number = clean(data.num_caso);
    const court = clean(data.tribunal);
    const year = clean(data.anio) || "s.f.";
    const citation = `${escapeHtml(title)}${number ? `, ${escapeHtml(number)}` : ""}${court ? ` (${escapeHtml(court)} ${escapeHtml(year)})` : ` (${escapeHtml(year)})`}`;
    return finish([citation], data, false);
  }

  function buildMisc(data, docType) {
    const core = coreParts(data, docType, { italicTitle: true, includeMonthDay: true });
    const parts = [...core.parts];
    appendParts(parts, [sentence(italic(data.titulo_pub)), sentence(escapeHtml(data.editorial))]);
    return finish(parts, data);
  }

  function buildReference(data, docType) {
    switch (docType) {
      case "LIBRO": return buildBook(data, docType);
      case "SECCIÓN DE LIBRO": return buildChapter(data, docType);
      case "ARTICULO DE JOURNAL": return buildJournal(data, docType);
      case "ARTICULO DE PERIÓDICO": return buildNewspaper(data, docType);
      case "ACTAS DE CONFERENCIA": return buildConference(data, docType);
      case "INFORME": return buildReport(data, docType);
      case "SITIO WEB":
      case "DOCUMENTO DE SITIO WEB": return buildWebsite(data, docType);
      case "MEDIOS ELECTRÓNICOS": return buildElectronic(data, docType);
      case "ARTE": return buildArtwork(data, docType);
      case "GRABACIÓN DE SONIDO": return buildSound(data, docType);
      case "FUNCIÓN": return buildPerformance(data, docType);
      case "PELÍCULA": return buildFilm(data, docType);
      case "ENTREVISTA": return buildInterview(data, docType);
      case "PATENTE": return buildPatent(data, docType);
      case "CASO": return buildCase(data, docType);
      default: return buildMisc(data, docType);
    }
  }

  C.Normas.APA7 = {
    buildCitations,
    buildReference,
    parseLegacyAuthor,
    formatPeopleReference
  };
})(window);
