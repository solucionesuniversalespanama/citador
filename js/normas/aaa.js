(function (global) {
  const C = global.Citador = global.Citador || {};
  C.Normas = C.Normas || {};

  const clean = value => String(value == null ? "" : value).trim();
  const escapeHtml = value => String(value == null ? "" : value)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const italic = value => clean(value) ? `<em>${escapeHtml(value)}</em>` : "";
  const quoted = value => clean(value) ? `“${escapeHtml(value)}”` : "";

  function parseLegacyAuthor(raw) {
    return C.Utils && typeof C.Utils.parsePersonText === "function"
      ? C.Utils.parsePersonText(raw)
      : null;
  }

  function people(data, fieldId) {
    const stored = data && data._authors && data._authors[fieldId];
    if (Array.isArray(stored)) {
      return stored.filter(person => person && [person.fn, person.mn, person.ln1, person.ln2].some(value => clean(value)));
    }
    const raw = clean(data && data[fieldId]);
    return raw ? raw.split(/\s*;\s*/).map(parseLegacyAuthor).filter(Boolean) : [];
  }

  function surname(person) {
    return [person.ln1, person.ln2].map(clean).filter(Boolean).join(" ");
  }

  function givenNames(person) {
    return [person.fn, person.mn].map(clean).filter(Boolean).join(" ");
  }

  function fullName(person, inverted) {
    const last = surname(person);
    const first = givenNames(person);
    if (inverted && last && first) return `${last}, ${first}`;
    return [first, last].filter(Boolean).join(" ");
  }

  function joinNames(names) {
    if (names.length < 2) return names[0] || "";
    if (names.length === 2) return `${names[0]} and ${names[1]}`;
    return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
  }

  function joinReferenceNames(names) {
    if (names.length < 2) return names[0] || "";
    if (names.length === 2) return `${names[0]}, and ${names[1]}`;
    return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
  }

  function primaryPeople(data, docType) {
    const fieldId = docType === "FUNCIÓN" ? "escritor" : "autor";
    return people(data, fieldId);
  }

  function authorReference(data, docType) {
    const list = primaryPeople(data, docType);
    if (list.length) {
      const formatted = list.map((person, index) => fullName(person, index === 0));
      if (formatted.length > 10) return `${formatted.slice(0, 7).join(", ")}, et al.`;
      return joinReferenceNames(formatted);
    }
    const editors = people(data, "editor");
    if (editors.length) return `${joinReferenceNames(editors.map((person, index) => fullName(person, index === 0)))}${editors.length === 1 ? ", editor" : ", editors"}`;
    return clean(data.autor_corp);
  }

  function citationAuthor(data, docType) {
    const list = primaryPeople(data, docType);
    if (!list.length) return clean(data.autor_corp) || titleValue(data);
    const surnames = list.map(person => surname(person) || givenNames(person)).filter(Boolean);
    if (surnames.length > 2) return `${surnames[0]} et al.`;
    return joinNames(surnames);
  }

  function yearValue(data) {
    return clean(data.anio) || "n.d.";
  }

  function titleValue(data) {
    return clean(data.titulo)
      || clean(data.titulo_libro)
      || clean(data.titulo_periodico)
      || clean(data.nombre_sitio)
      || clean(data.titulo_pub)
      || clean(data.titulo_album)
      || "Untitled";
  }

  function locator(data) {
    return clean(data.localizador);
  }

  function citedTitle(data, docType, suppress) {
    if (suppress.author && !suppress.title) {
      const title = titleValue(data);
      return ["LIBRO", "TESIS", "INFORME", "SITIO_WEB", "PELICULA", "PODCAST", "BASE_DATOS"].includes(docType)
        ? italic(title)
        : quoted(title);
    }
    return "";
  }

  function citation(data, docType, options, narrative) {
    const suppress = options || {};
    const authorList = primaryPeople(data, docType);
    const hasNamedAuthor = authorList.length > 0 || Boolean(clean(data.autor_corp));
    const author = suppress.author ? "" : citationAuthor(data, docType);
    const year = suppress.year ? "" : yearValue(data);
    const fallbackTitle = citedTitle(data, docType, { author: true, title: suppress.title });
    const name = suppress.author || !hasNamedAuthor ? fallbackTitle : escapeHtml(author);
    const page = locator(data);
    const date = [escapeHtml(year), page ? escapeHtml(page) : ""].filter(Boolean).join(", ");
    if (narrative && name) return date ? `${name} (${date})` : name;
    const inside = [name, date].filter(Boolean).join(" ");
    return inside ? `(${inside})` : "—";
  }

  function buildCitations(data, docType, rule, citationOptions) {
    const options = citationOptions || {};
    return {
      inicio: citation(data, docType, options.inicio, true),
      final: citation(data, docType, options.final, false)
    };
  }

  function title(data, docType) {
    const value = titleValue(data);
    return value === "Untitled" ? "" : value;
  }

  function addYearAfterAuthor(parts, author, data) {
    if (author) parts.push(escapeHtml(yearValue(data)));
  }

  function addYearAfterTitle(parts, author, data) {
    if (!author) parts.push(escapeHtml(yearValue(data)));
  }

  function placePublisher(data) {
    const city = clean(data.ciudad);
    const region = clean(data.provincia) || clean(data.pais);
    const place = city && region ? `${city} (${region})` : city || region;
    const publisher = clean(data.editorial) || clean(data.institucion) || clean(data.productora);
    if (place && publisher) return `${escapeHtml(place)}: ${escapeHtml(publisher)}`;
    return escapeHtml(place || publisher);
  }

  function doiOrUrl(data) {
    const doi = clean(data.doi).replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").replace(/^doi:\s*/i, "");
    return doi ? `https://doi.org/${doi}` : clean(data.url);
  }

  function finish(parts, data, includeLink) {
    let html = parts.filter(Boolean).join(". ").replace(/\s+/g, " ").replace(/\s+\./g, ".").trim();
    const link = includeLink === false ? "" : doiOrUrl(data);
    if (link) html += `${html ? " " : ""}${escapeHtml(link)}`;
    if (html && !link && !/[.!?]$/.test(html)) html += ".";
    const text = html.replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
    return { html, text };
  }

  function dateText(data) {
    return [clean(data.mes), clean(data.dia)].filter(Boolean).join(" ");
  }

  function accessDate(data) {
    const date = [clean(data.mes_consulta), clean(data.dia_consulta), clean(data.anio_consulta)].filter(Boolean);
    return date.length ? `Accessed ${date.join(" ")}` : "";
  }

  function buildBook(data, docType) {
    const parts = [];
    const author = authorReference(data, docType);
    if (author) parts.push(escapeHtml(author));
    addYearAfterAuthor(parts, author, data);
    if (title(data, docType)) parts.push(italic(title(data, docType)));
    addYearAfterTitle(parts, author, data);
    if (clean(data.edicion)) parts.push(escapeHtml(`${clean(data.edicion)} ed.`));
    if (clean(data.volumen)) parts.push(escapeHtml(`vol. ${clean(data.volumen)}`));
    if (clean(data.traductor)) parts.push(`Translated by ${escapeHtml(clean(data.traductor))}`);
    const pub = placePublisher(data);
    if (pub) parts.push(pub);
    if (clean(data.paginas)) parts.push(escapeHtml(clean(data.paginas)));
    return finish(parts, data);
  }

  function buildChapter(data) {
    const parts = [];
    const author = authorReference(data, "CAPITULO");
    if (author) parts.push(escapeHtml(author));
    addYearAfterAuthor(parts, author, data);
    if (title(data, "CAPITULO")) parts.push(quoted(title(data, "CAPITULO")));
    addYearAfterTitle(parts, author, data);
    const editors = people(data, "editor").map(person => fullName(person, false));
    const bookTitle = clean(data.titulo_libro);
    if (bookTitle) {
      const editorText = editors.length ? `, edited by ${escapeHtml(joinNames(editors))}` : "";
      parts.push(`In ${italic(bookTitle)}${editorText}`);
    }
    if (clean(data.edicion)) parts.push(escapeHtml(`${clean(data.edicion)} ed.`));
    if (clean(data.paginas)) parts.push(escapeHtml(clean(data.paginas)));
    const pub = placePublisher(data);
    if (pub) parts.push(pub);
    return finish(parts, data);
  }

  function buildJournal(data) {
    const parts = [];
    const author = authorReference(data, "ARTICULO_REVISTA");
    if (author) parts.push(escapeHtml(author));
    addYearAfterAuthor(parts, author, data);
    if (title(data, "ARTICULO_REVISTA")) parts.push(quoted(title(data, "ARTICULO_REVISTA")));
    addYearAfterTitle(parts, author, data);
    const journal = clean(data.nombre_journal);
    if (journal) parts.push(italic(journal));
    let volume = clean(data.volumen);
    if (clean(data.numero)) volume += `${volume ? " (" : ""}${clean(data.numero)}${volume ? ")" : ""}`;
    if (clean(data.paginas)) volume += `${volume ? ": " : ""}${clean(data.paginas)}`;
    if (volume) parts.push(escapeHtml(volume));
    return finish(parts, data);
  }

  function buildNewspaper(data) {
    const parts = [];
    const author = authorReference(data, "ARTICULO_PERIODICO");
    if (author) parts.push(escapeHtml(author));
    addYearAfterAuthor(parts, author, data);
    if (title(data, "ARTICULO_PERIODICO")) parts.push(quoted(title(data, "ARTICULO_PERIODICO")));
    addYearAfterTitle(parts, author, data);
    const publication = clean(data.titulo_periodico);
    const date = [clean(data.mes), clean(data.dia)].filter(Boolean).join(" ");
    if (publication && date) parts.push(`${italic(publication)}, ${escapeHtml(date)}`);
    else if (publication) parts.push(italic(publication));
    else if (date) parts.push(escapeHtml(date));
    if (clean(data.paginas)) parts.push(escapeHtml(clean(data.paginas)));
    return finish(parts, data);
  }

  function buildWebsite(data) {
    const parts = [];
    const author = authorReference(data, "SITIO_WEB");
    if (author) parts.push(escapeHtml(author));
    addYearAfterAuthor(parts, author, data);
    if (title(data, "SITIO_WEB")) parts.push(quoted(title(data, "SITIO_WEB")));
    addYearAfterTitle(parts, author, data);
    if (clean(data.nombre_sitio) && clean(data.nombre_sitio) !== title(data, "SITIO_WEB")) {
      parts.push(italic(data.nombre_sitio));
    }
    const date = [clean(data.mes), clean(data.dia)].filter(Boolean).join(" ");
    if (date) parts.push(escapeHtml(date));
    const accessed = accessDate(data);
    if (accessed) parts.push(escapeHtml(accessed));
    return finish(parts, data);
  }

  function buildThesis(data) {
    const parts = [];
    const author = authorReference(data, "TESIS");
    if (author) parts.push(escapeHtml(author));
    addYearAfterAuthor(parts, author, data);
    if (title(data, "TESIS")) parts.push(quoted(title(data, "TESIS")));
    addYearAfterTitle(parts, author, data);
    if (clean(data.tipo_informe)) parts.push(escapeHtml(clean(data.tipo_informe)));
    const institution = [clean(data.institucion), clean(data.ciudad)].filter(Boolean).join(", ");
    if (institution) parts.push(escapeHtml(institution));
    return finish(parts, data);
  }

  function buildReport(data) {
    const parts = [];
    const author = authorReference(data, "INFORME");
    if (author) parts.push(escapeHtml(author));
    addYearAfterAuthor(parts, author, data);
    if (title(data, "INFORME")) parts.push(italic(title(data, "INFORME")));
    addYearAfterTitle(parts, author, data);
    if (clean(data.tipo_informe)) parts.push(escapeHtml(clean(data.tipo_informe)));
    const institution = clean(data.institucion);
    const pub = placePublisher(data);
    if (pub) parts.push(pub);
    else if (institution) parts.push(escapeHtml(institution));
    return finish(parts, data);
  }

  function buildConference(data) {
    const parts = [];
    const author = authorReference(data, "CONFERENCIA");
    if (author) parts.push(escapeHtml(author));
    addYearAfterAuthor(parts, author, data);
    if (title(data, "CONFERENCIA")) parts.push(quoted(title(data, "CONFERENCIA")));
    addYearAfterTitle(parts, author, data);
    if (clean(data.titulo_libro)) parts.push(`In ${italic(data.titulo_libro)}`);
    if (clean(data.nombre_conf)) parts.push(escapeHtml(data.nombre_conf));
    if (dateText(data)) parts.push(escapeHtml(dateText(data)));
    const location = [clean(data.ciudad), clean(data.editorial)].filter(Boolean).join(": ");
    if (location) parts.push(escapeHtml(location));
    if (clean(data.paginas)) parts.push(escapeHtml(clean(data.paginas)));
    return finish(parts, data);
  }

  function buildInterview(data) {
    const parts = [];
    const author = authorReference(data, "ENTREVISTA");
    if (author) parts.push(escapeHtml(author));
    addYearAfterAuthor(parts, author, data);
    if (title(data, "ENTREVISTA")) parts.push(quoted(title(data, "ENTREVISTA")));
    addYearAfterTitle(parts, author, data);
    const interviewer = people(data, "entrevistador").map(person => fullName(person, false));
    if (interviewer.length) parts.push(`Interview by ${escapeHtml(joinNames(interviewer))}`);
    if (clean(data.nombre_sitio)) parts.push(italic(data.nombre_sitio));
    if (dateText(data)) parts.push(escapeHtml(dateText(data)));
    return finish(parts, data);
  }

  function buildArchive(data) {
    const parts = [];
    const author = authorReference(data, "ARCHIVO");
    if (author) parts.push(escapeHtml(author));
    if (author && clean(data.anio)) parts.push(escapeHtml(data.anio));
    if (title(data, "ARCHIVO")) parts.push(quoted(title(data, "ARCHIVO")));
    if (!author && clean(data.anio)) parts.push(escapeHtml(data.anio));
    const detail = [clean(data.coleccion), clean(data.ubicacion), clean(data.archivo), clean(data.ciudad)]
      .filter(Boolean).join(", ");
    if (detail) parts.push(escapeHtml(detail));
    return finish(parts, data, false);
  }

  function buildFilm(data) {
    const parts = [];
    const author = authorReference(data, "PELICULA") || clean(data.productora);
    if (author) parts.push(escapeHtml(author));
    addYearAfterAuthor(parts, author, data);
    if (title(data, "PELICULA")) parts.push(italic(title(data, "PELICULA")));
    addYearAfterTitle(parts, author, data);
    if (clean(data.medio)) parts.push(escapeHtml(`[${clean(data.medio)}]`));
    if (clean(data.productora)) parts.push(escapeHtml(data.productora));
    return finish(parts, data);
  }

  function buildPodcast(data) {
    const parts = [];
    const author = authorReference(data, "PODCAST");
    if (author) parts.push(escapeHtml(author));
    addYearAfterAuthor(parts, author, data);
    if (title(data, "PODCAST")) parts.push(quoted(title(data, "PODCAST")));
    addYearAfterTitle(parts, author, data);
    if (clean(data.titulo_album)) parts.push(italic(data.titulo_album));
    if (clean(data.productora)) parts.push(escapeHtml(data.productora));
    if (dateText(data)) parts.push(escapeHtml(dateText(data)));
    return finish(parts, data);
  }

  function buildSocial(data) {
    const parts = [];
    const author = authorReference(data, "RED_SOCIAL");
    if (author) parts.push(escapeHtml(author));
    addYearAfterAuthor(parts, author, data);
    if (title(data, "RED_SOCIAL")) parts.push(quoted(title(data, "RED_SOCIAL")));
    addYearAfterTitle(parts, author, data);
    if (clean(data.nombre_sitio)) parts.push(escapeHtml(data.nombre_sitio));
    if (dateText(data)) parts.push(escapeHtml(dateText(data)));
    return finish(parts, data);
  }

  function buildDataset(data) {
    const parts = [];
    const author = authorReference(data, "BASE_DATOS");
    if (author) parts.push(escapeHtml(author));
    addYearAfterAuthor(parts, author, data);
    if (title(data, "BASE_DATOS")) parts.push(italic(title(data, "BASE_DATOS")));
    addYearAfterTitle(parts, author, data);
    if (clean(data.edicion)) parts.push(escapeHtml(`Version ${clean(data.edicion)}`));
    if (clean(data.editorial)) parts.push(escapeHtml(data.editorial));
    return finish(parts, data);
  }

  function buildMisc(data) {
    const parts = [];
    const author = authorReference(data, "VARIOS");
    if (author) parts.push(escapeHtml(author));
    addYearAfterAuthor(parts, author, data);
    if (title(data, "VARIOS")) parts.push(quoted(title(data, "VARIOS")));
    addYearAfterTitle(parts, author, data);
    if (clean(data.titulo_pub)) parts.push(italic(data.titulo_pub));
    if (clean(data.editorial)) parts.push(escapeHtml(data.editorial));
    return finish(parts, data);
  }

  function buildReference(data, docType, rule) {
    switch (docType) {
      case "LIBRO": return buildBook(data, docType);
      case "CAPITULO": return buildChapter(data);
      case "ARTICULO_REVISTA": return buildJournal(data);
      case "ARTICULO_PERIODICO": return buildNewspaper(data);
      case "TESIS": return buildThesis(data);
      case "INFORME": return buildReport(data);
      case "SITIO_WEB": return buildWebsite(data);
      case "CONFERENCIA": return buildConference(data);
      case "ENTREVISTA": return buildInterview(data);
      case "ARCHIVO": return buildArchive(data);
      case "PELICULA": return buildFilm(data);
      case "PODCAST": return buildPodcast(data);
      case "RED_SOCIAL": return buildSocial(data);
      case "BASE_DATOS": return buildDataset(data);
      default: return buildMisc(data);
    }
  }

  C.Normas.AAA = { buildCitations, buildReference, parseLegacyAuthor };
})(window);
