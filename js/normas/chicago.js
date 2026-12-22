(function (global) {
  const C = global.Citador = global.Citador || {};
  C.Normas = C.Normas || {};

  const clean = value => String(value == null ? "" : value).trim();
  const escapeHtml = value => String(value == null ? "" : value)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const italic = value => clean(value) ? `<em>${escapeHtml(clean(value))}</em>` : "";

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

  function surname(person) {
    return [person.ln1, person.ln2].map(clean).filter(Boolean).join(" ");
  }

  function givenNames(person) {
    return [person.fn, person.mn].map(clean).filter(Boolean).join(" ");
  }

  function chicagoPerson(person) {
    const last = surname(person);
    const given = givenNames(person);
    if (last && given) return `${last}, ${given}`;
    return last || given;
  }

  function formatPeopleReference(list) {
    return list.map(chicagoPerson).filter(Boolean).join(", ");
  }

  function primaryList(data, docType) {
    let field = "autor";
    if (docType === "FUNCIÓN") field = "escritor";
    if (docType === "PELÍCULA") field = "autor";
    const list = people(data, field);
    if (list.length) return list;
    return people(data, "autor");
  }

  function authorShort(data, docType) {
    const list = primaryList(data, docType);
    if (list.length) {
      const names = list.map(person => surname(person) || givenNames(person));
      if (names.length >= 4) return `${names[0]} et al.`;
      if (names.length === 3) return `${names[0]}, ${names[1]}, and ${names[2]}`;
      if (names.length === 2) return `${names[0]} and ${names[1]}`;
      return names[0];
    }
    return clean(data.autor_corp);
  }

  function yearValue(data) {
    return clean(data.anio) || "n.d.";
  }

  function titleValue(data, docType) {
    return clean(data.titulo)
      || clean(data.titulo_libro)
      || clean(data.titulo_periodico)
      || clean(data.nombre_sitio)
      || clean(data.titulo_pub)
      || clean(data.titulo_album)
      || "Sin título";
  }

  function formatCitation(data, docType, options) {
    const suppress = options || {};
    const author = suppress.author ? "" : authorShort(data, docType);
    const year = suppress.year ? "" : yearValue(data);
    const title = suppress.author && !suppress.title ? `“${titleValue(data, docType)}”` : "";
    const label = author || title;
    return { label, year };
  }

  function buildCitations(data, docType, rule, citationOptions) {
    const inicio = formatCitation(data, docType, citationOptions && citationOptions.inicio);
    const final = formatCitation(data, docType, citationOptions && citationOptions.final);
    const narrative = item => item.label && item.year
      ? `${item.label} (${item.year})`
      : item.label || (item.year ? `(${item.year})` : "—");
    const parenthetical = item => item.label && item.year
      ? `(${item.label} ${item.year})`
      : item.label ? `(${item.label})`
      : item.year ? `(${item.year})` : "—";
    return { inicio: narrative(inicio), final: parenthetical(final) };
  }

  function authorReference(data, docType) {
    const list = primaryList(data, docType);
    if (list.length) return formatPeopleReference(list);
    return clean(data.autor_corp);
  }

  function placePublisher(data) {
    const place = clean(data.ciudad) || clean(data.pais);
    const publisher = clean(data.editorial) || clean(data.distribuidora) || clean(data.productora);
    if (place && publisher) return `${escapeHtml(place)}: ${escapeHtml(publisher)}`;
    return escapeHtml(place || publisher);
  }

  function finish(parts, data, includeLink) {
    const html = parts.filter(Boolean).join(". ").replace(/\s+/g, " ").trim()
      .replace(/\s+\./g, ".").replace(/\.\./g, ".");
    let result = html;
    if (includeLink !== false) {
      const doi = clean(data.doi);
      const url = clean(data.url);
      const link = doi
        ? `https://doi.org/${doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").replace(/^doi:\s*/i, "")}`
        : url;
      if (link) result += `${result ? ". " : ""}${escapeHtml(link)}`;
    }
    const text = result.replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
    return { html: result, text };
  }

  function baseReference(data, docType, options) {
    options = options || {};
    const author = authorReference(data, docType);
    const year = yearValue(data);
    const title = titleValue(data, docType);
    const parts = [];
    if (author) parts.push(escapeHtml(author));
    parts.push(escapeHtml(year));
    if (title) parts.push(options.italicTitle ? italic(title) : escapeHtml(title));
    return { parts, author, title, year };
  }

  function buildBook(data, docType) {
    const core = baseReference(data, docType, { italicTitle: true });
    if (clean(data.edicion)) core.parts.push(escapeHtml(`${clean(data.edicion)} ed.`));
    if (clean(data.volumen)) core.parts.push(`Vol. ${escapeHtml(clean(data.volumen))}`);
    if (clean(data.traductor)) core.parts.push(`Translated by ${escapeHtml(formatPeopleReference(people(data, "traductor")))}`);
    const publication = placePublisher(data);
    if (publication) core.parts.push(publication);
    return finish(core.parts, data);
  }

  function buildChapter(data, docType) {
    const core = baseReference(data, docType);
    const editors = people(data, "editor");
    const bookTitle = clean(data.titulo_libro);
    if (bookTitle) {
      const editorText = editors.length
        ? `, edited by ${escapeHtml(formatPeopleReference(editors))}`
        : "";
      core.parts.push(`In ${italic(bookTitle)}${editorText}`);
    }
    if (clean(data.paginas)) core.parts.push(`${escapeHtml(clean(data.paginas))}`);
    const publication = placePublisher(data);
    if (publication) core.parts.push(publication);
    return finish(core.parts, data);
  }

  function buildJournal(data) {
    const core = baseReference(data, "ARTICULO DE JOURNAL");
    if (clean(data.nombre_journal)) core.parts.push(italic(data.nombre_journal));
    const volume = clean(data.volumen);
    const issue = clean(data.numero);
    if (volume) core.parts.push(`${escapeHtml(volume)}${issue ? `, no. ${escapeHtml(issue)}` : ""}`);
    if (clean(data.paginas)) core.parts.push(escapeHtml(clean(data.paginas)));
    const date = [clean(data.mes), clean(data.dia)].filter(Boolean).join(" ");
    if (date) core.parts.push(escapeHtml(date));
    return finish(core.parts, data);
  }

  function buildNewspaper(data) {
    const core = baseReference(data, "ARTICULO DE PERIÓDICO");
    if (clean(data.titulo_periodico)) core.parts.push(italic(data.titulo_periodico));
    const date = [clean(data.mes), clean(data.dia)].filter(Boolean).join(" ");
    if (date) core.parts.push(escapeHtml(date));
    if (clean(data.paginas)) core.parts.push(escapeHtml(clean(data.paginas)));
    return finish(core.parts, data);
  }

  function buildConference(data) {
    const core = baseReference(data, "ACTAS DE CONFERENCIA");
    if (clean(data.nombre_conf)) core.parts.push(`In ${italic(data.nombre_conf)}`);
    if (clean(data.paginas)) core.parts.push(`Pp. ${escapeHtml(clean(data.paginas))}`);
    const publication = placePublisher(data);
    if (publication) core.parts.push(publication);
    return finish(core.parts, data);
  }

  function buildReport(data, docType) {
    const core = baseReference(data, docType, { italicTitle: true });
    if (clean(data.tipo_informe)) core.parts.push(escapeHtml(clean(data.tipo_informe)));
    const organization = clean(data.institucion) || clean(data.departamento) || placePublisher(data);
    if (organization) core.parts.push(escapeHtml(organization));
    return finish(core.parts, data);
  }

  function buildWebsite(data, docType) {
    const core = baseReference(data, docType, { italicTitle: true });
    if (clean(data.nombre_sitio) && clean(data.nombre_sitio) !== core.title) core.parts.push(escapeHtml(clean(data.nombre_sitio)));
    const date = [clean(data.mes), clean(data.dia)].filter(Boolean).join(" ");
    if (date) core.parts.push(escapeHtml(date));
    core.parts.push("Accessed");
    return finish(core.parts, data);
  }

  function buildArtwork(data) {
    const core = baseReference(data, "ARTE", { italicTitle: true });
    if (clean(data.medio)) core.parts.push(escapeHtml(clean(data.medio)));
    const location = [clean(data.institucion), clean(data.ciudad)].filter(Boolean).join(", ");
    if (location) core.parts.push(escapeHtml(location));
    return finish(core.parts, data, false);
  }

  function buildSound(data) {
    const core = baseReference(data, "GRABACIÓN DE SONIDO", { italicTitle: true });
    if (clean(data.titulo_album)) core.parts.push(`On ${italic(data.titulo_album)}`);
    if (clean(data.productora)) core.parts.push(escapeHtml(clean(data.productora)));
    if (clean(data.medio)) core.parts.push(`[${escapeHtml(clean(data.medio))}]`);
    return finish(core.parts, data, false);
  }

  function buildPerformance(data) {
    const core = baseReference(data, "FUNCIÓN", { italicTitle: true });
    if (clean(data.teatro)) core.parts.push(escapeHtml(clean(data.teatro)));
    if (clean(data.ciudad)) core.parts.push(escapeHtml(clean(data.ciudad)));
    core.parts.push("[Theatre]");
    return finish(core.parts, data, false);
  }

  function buildFilm(data) {
    const core = baseReference(data, "PELÍCULA", { italicTitle: true });
    if (clean(data.distribuidora)) core.parts.push(escapeHtml(clean(data.distribuidora)));
    core.parts.push("[Film]");
    return finish(core.parts, data, false);
  }

  function buildInterview(data) {
    const core = baseReference(data, "ENTREVISTA");
    if (clean(data.entrevistador)) core.parts.push(`Interviewed by ${escapeHtml(formatPeopleReference(people(data, "entrevistador")))}`);
    if (clean(data.medio)) core.parts.push(escapeHtml(clean(data.medio)));
    return finish(core.parts, data, false);
  }

  function buildPatent(data) {
    const core = baseReference(data, "PATENTE");
    if (clean(data.num_patente)) core.parts.push(`Patent ${escapeHtml(clean(data.num_patente))}`);
    if (clean(data.pais)) core.parts.push(escapeHtml(clean(data.pais)));
    return finish(core.parts, data, false);
  }

  function buildCase(data) {
    const title = clean(data.titulo) || "Sin título";
    const number = clean(data.num_caso);
    const court = clean(data.tribunal);
    const year = yearValue(data);
    const citation = `${escapeHtml(title)}${number ? `, ${escapeHtml(number)}` : ""}${court ? ` (${escapeHtml(court)} ${escapeHtml(year)})` : ` (${escapeHtml(year)})`}`;
    return finish([citation], data, false);
  }

  function buildMisc(data, docType) {
    const core = baseReference(data, docType, { italicTitle: true });
    if (clean(data.titulo_pub)) core.parts.push(italic(data.titulo_pub));
    const publication = placePublisher(data);
    if (publication) core.parts.push(publication);
    return finish(core.parts, data);
  }

  function buildReference(data, docType) {
    switch (docType) {
      case "LIBRO": return buildBook(data, docType);
      case "SECCIÓN DE LIBRO": return buildChapter(data, docType);
      case "ARTICULO DE JOURNAL": return buildJournal(data);
      case "ARTICULO DE PERIÓDICO": return buildNewspaper(data);
      case "ACTAS DE CONFERENCIA": return buildConference(data);
      case "INFORME": return buildReport(data, docType);
      case "SITIO WEB":
      case "DOCUMENTO DE SITIO WEB": return buildWebsite(data, docType);
      case "MEDIOS ELECTRÓNICOS": return buildMisc(data, docType);
      case "ARTE": return buildArtwork(data);
      case "GRABACIÓN DE SONIDO": return buildSound(data);
      case "FUNCIÓN": return buildPerformance(data);
      case "PELÍCULA": return buildFilm(data);
      case "ENTREVISTA": return buildInterview(data);
      case "PATENTE": return buildPatent(data);
      case "CASO": return buildCase(data);
      default: return buildMisc(data, docType);
    }
  }

  C.Normas.CHICAGO = { buildCitations, buildReference, parseLegacyAuthor, formatPeopleReference };
})(window);
