(function (global) {
  const C = global.Citador = global.Citador || {};
  C.Normas = C.Normas || {};

  const clean = value => String(value == null ? "" : value).trim();
  const escapeHtml = value => String(value == null ? "" : value)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const italic = value => clean(value) ? `<em>${escapeHtml(value)}</em>` : "";
  const quoted = value => clean(value) ? `“${escapeHtml(value)}”` : "";
  const quotedEntry = value => {
    const text = clean(value);
    if (!text) return "";
    return `“${escapeHtml(text)}${/[.!?]$/.test(text) ? "" : "."}”`;
  };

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

  function referenceNames(peopleList) {
    const names = peopleList.map((person, index) => fullName(person, index === 0));
    if (names.length > 2) return `${names[0]}, et al.`;
    return names.length === 2 ? `${names[0]}, and ${names[1]}` : (names[0] || "");
  }

  function primaryPeople(data, docType) {
    const fieldId = docType === "PELICULA" ? "director" : "autor";
    return people(data, fieldId);
  }

  function entryAuthor(data, docType) {
    const authors = primaryPeople(data, docType);
    if (authors.length) return referenceNames(authors);
    const corporate = clean(data.autor_corp);
    if (corporate) return corporate;
    const editors = people(data, "editor");
    if (editors.length) {
      return `${referenceNames(editors)}, ${editors.length === 1 ? "editor" : "editors"}`;
    }
    return "";
  }

  function citationAuthor(data, docType) {
    const authors = primaryPeople(data, docType);
    if (!authors.length) return clean(data.autor_corp);
    const names = authors.map(person => surname(person) || givenNames(person)).filter(Boolean);
    return names.length > 2 ? `${names[0]} et al.` : joinNames(names);
  }

  function titleValue(data) {
    return clean(data.titulo)
      || clean(data.titulo_libro)
      || clean(data.titulo_periodico)
      || clean(data.nombre_sitio)
      || clean(data.titulo_pub)
      || clean(data.titulo_album);
  }

  function sourceTitle(data) {
    return titleValue(data);
  }

  function isStandalone(docType) {
    return ["LIBRO", "TESIS", "INFORME", "PELICULA", "BASE_DATOS", "OBRA_ARTE"].includes(docType);
  }

  function shortTitle(data, docType) {
    const value = clean(data.titulo_breve) || sourceTitle(data, docType);
    return isStandalone(docType) ? italic(value) : quoted(value);
  }

  function citation(data, docType, options, narrative) {
    const suppress = options || {};
    const authors = primaryPeople(data, docType);
    const hasAuthor = authors.length > 0 || Boolean(clean(data.autor_corp));
    const author = suppress.author ? "" : citationAuthor(data, docType);
    const title = !suppress.title && (suppress.author || !hasAuthor) ? shortTitle(data, docType) : "";
    const subject = author && !suppress.author ? escapeHtml(author) : title;
    const locator = clean(data.localizador);
    if (narrative) {
      const page = locator ? ` (${escapeHtml(locator)})` : "";
      return subject ? `${subject}${page}` : (locator ? `(${escapeHtml(locator)})` : "—");
    }
    const inside = [subject, locator ? escapeHtml(locator) : ""].filter(Boolean).join(" ");
    return inside ? `(${inside})` : "—";
  }

  function buildCitations(data, docType, rule, citationOptions) {
    const options = citationOptions || {};
    return {
      inicio: citation(data, docType, options.inicio, true),
      final: citation(data, docType, options.final, false)
    };
  }

  function title(data) {
    return sourceTitle(data);
  }

  function contributor(data, fieldId, role) {
    const names = people(data, fieldId).map(person => fullName(person, false));
    if (!names.length) return "";
    const joined = joinNames(names);
    return `${role} ${joined}`;
  }

  function version(data) {
    return clean(data.edicion);
  }

  function publicationDate(data) {
    return [clean(data.dia), clean(data.mes), clean(data.anio)].filter(Boolean).join(" ");
  }

  function locatorText(data) {
    return clean(data.doi)
      ? `https://doi.org/${clean(data.doi).replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").replace(/^doi:\s*/i, "")}`
      : clean(data.url);
  }

  function finish(parts, data, includeLocation) {
    const output = parts.filter(Boolean).map(part => String(part).trim()).filter(Boolean);
    if (includeLocation !== false) {
      const location = locatorText(data);
      if (location && !output.some(part => part.includes(escapeHtml(location)))) output.push(escapeHtml(location));
    }
    const html = output.length ? `${output.join(". ")}.` : "";
    const text = html.replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
    return { html, text };
  }

  function containerElements(data, titleOfContainer, options) {
    const parts = [];
    const containerTitle = clean(titleOfContainer);
    if (containerTitle) parts.push(italic(containerTitle));
    const contributors = [];
    const editor = contributor(data, "editor", "edited by");
    const translator = contributor(data, "traductor", "translated by");
    const interviewer = contributor(data, "entrevistador", "interview by");
    if (editor) contributors.push(editor);
    if (translator) contributors.push(translator);
    if (interviewer) contributors.push(interviewer);
    if (contributors.length) parts.push(escapeHtml(contributors.join(", ")));
    const edition = version(data);
    if (edition) parts.push(escapeHtml(`${edition} ed.`));
    if (clean(data.volumen)) parts.push(escapeHtml(`vol. ${clean(data.volumen)}`));
    if (clean(data.numero)) parts.push(escapeHtml(`no. ${clean(data.numero)}`));
    if (clean(data.editorial)) parts.push(escapeHtml(data.editorial));
    if (publicationDate(data)) parts.push(escapeHtml(publicationDate(data)));
    if (clean(data.paginas)) parts.push(escapeHtml(`pp. ${clean(data.paginas)}`));
    if (options && options.accessDate) parts.push(escapeHtml(options.accessDate));
    return parts.filter(Boolean).join(", ");
  }

  function buildBook(data, docType) {
    const parts = [];
    const author = entryAuthor(data, docType);
    if (author) parts.push(escapeHtml(author));
    if (title(data)) parts.push(italic(title(data)));
    const elements = [];
    if (version(data)) elements.push(`${escapeHtml(version(data))} ed.`);
    if (clean(data.volumen)) elements.push(`vol. ${escapeHtml(data.volumen)}`);
    const editor = contributor(data, "editor", "edited by");
    const translator = contributor(data, "traductor", "translated by");
    if (editor) elements.push(escapeHtml(editor));
    if (translator) elements.push(escapeHtml(translator));
    if (clean(data.editorial)) elements.push(escapeHtml(data.editorial));
    if (clean(data.anio)) elements.push(escapeHtml(data.anio));
    if (clean(data.paginas)) elements.push(escapeHtml(`${clean(data.paginas)} pages`));
    if (elements.length) parts.push(elements.join(", "));
    return finish(parts, data);
  }

  function buildChapter(data) {
    const parts = [];
    const author = entryAuthor(data, "CAPITULO");
    if (author) parts.push(escapeHtml(author));
    if (title(data)) parts.push(quotedEntry(title(data)));
    const elements = containerElements(data, data.titulo_libro);
    if (elements) parts.push(elements);
    return finish(parts, data);
  }

  function buildJournal(data) {
    const parts = [];
    const author = entryAuthor(data, "ARTICULO_REVISTA");
    if (author) parts.push(escapeHtml(author));
    if (title(data)) parts.push(quotedEntry(title(data)));
    const container = [];
    if (clean(data.nombre_journal)) container.push(italic(data.nombre_journal));
    if (clean(data.volumen)) container.push(`vol. ${escapeHtml(data.volumen)}`);
    if (clean(data.numero)) container.push(`no. ${escapeHtml(data.numero)}`);
    if (publicationDate(data)) container.push(escapeHtml(publicationDate(data)));
    if (clean(data.paginas)) container.push(`pp. ${escapeHtml(data.paginas)}`);
    if (container.length) parts.push(container.join(", "));
    return finish(parts, data);
  }

  function buildNewspaper(data) {
    const parts = [];
    const author = entryAuthor(data, "ARTICULO_PERIODICO");
    if (author) parts.push(escapeHtml(author));
    if (title(data)) parts.push(quotedEntry(title(data)));
    const container = [];
    if (clean(data.titulo_periodico)) container.push(italic(data.titulo_periodico));
    if (clean(data.edicion)) container.push(escapeHtml(data.edicion));
    if (publicationDate(data)) container.push(escapeHtml(publicationDate(data)));
    if (clean(data.paginas)) container.push(escapeHtml(data.paginas));
    if (container.length) parts.push(container.join(", "));
    return finish(parts, data);
  }

  function buildWebsite(data) {
    const parts = [];
    const author = entryAuthor(data, "SITIO_WEB");
    if (author) parts.push(escapeHtml(author));
    if (title(data) && clean(title(data)) !== clean(data.nombre_sitio)) parts.push(quotedEntry(title(data)));
    const container = [];
    if (clean(data.nombre_sitio)) container.push(italic(data.nombre_sitio));
    if (clean(data.editorial) && clean(data.editorial) !== clean(data.nombre_sitio)) {
      container.push(escapeHtml(data.editorial));
    }
    if (publicationDate(data)) container.push(escapeHtml(publicationDate(data)));
    const accessed = [clean(data.dia_consulta), clean(data.mes_consulta), clean(data.anio_consulta)].filter(Boolean);
    if (accessed.length) container.push(escapeHtml(`Accessed ${accessed.join(" ")}`));
    if (container.length) parts.push(container.join(", "));
    return finish(parts, data);
  }

  function buildThesis(data) {
    const parts = [];
    const author = entryAuthor(data, "TESIS");
    if (author) parts.push(escapeHtml(author));
    if (title(data)) parts.push(italic(title(data)));
    const elements = [];
    if (clean(data.tipo_informe)) elements.push(escapeHtml(data.tipo_informe));
    if (clean(data.institucion)) elements.push(escapeHtml(data.institucion));
    if (clean(data.anio)) elements.push(escapeHtml(data.anio));
    if (clean(data.nombre_sitio)) elements.push(italic(data.nombre_sitio));
    if (elements.length) parts.push(elements.join(", "));
    return finish(parts, data);
  }

  function buildReport(data) {
    const parts = [];
    const author = entryAuthor(data, "INFORME");
    if (author) parts.push(escapeHtml(author));
    if (title(data)) parts.push(italic(title(data)));
    const elements = [data.tipo_informe, data.institucion, data.editorial, data.anio]
      .map(clean).filter(Boolean).map(escapeHtml);
    if (elements.length) parts.push(elements.join(", "));
    return finish(parts, data);
  }

  function buildConference(data) {
    const parts = [];
    const author = entryAuthor(data, "CONFERENCIA");
    if (author) parts.push(escapeHtml(author));
    if (title(data)) parts.push(quotedEntry(title(data)));
    const elements = [];
    if (clean(data.nombre_conf)) elements.push(italic(data.nombre_conf));
    if (publicationDate(data)) elements.push(escapeHtml(publicationDate(data)));
    if (clean(data.ciudad)) elements.push(escapeHtml(data.ciudad));
    if (clean(data.editorial)) elements.push(escapeHtml(data.editorial));
    if (elements.length) parts.push(elements.join(", "));
    return finish(parts, data);
  }

  function buildInterview(data) {
    const parts = [];
    const author = entryAuthor(data, "ENTREVISTA");
    if (author) parts.push(escapeHtml(author));
    if (title(data)) parts.push(quotedEntry(title(data)));
    const elements = [];
    const interviewer = contributor(data, "entrevistador", "interview by");
    if (interviewer) elements.push(escapeHtml(interviewer));
    if (clean(data.nombre_sitio)) elements.push(italic(data.nombre_sitio));
    if (publicationDate(data)) elements.push(escapeHtml(publicationDate(data)));
    if (elements.length) parts.push(elements.join(", "));
    return finish(parts, data);
  }

  function buildFilm(data) {
    const parts = [];
    const director = entryAuthor(data, "PELICULA");
    if (director) parts.push(`${escapeHtml(director)}, director`);
    if (title(data)) parts.push(italic(title(data)));
    const elements = [];
    if (clean(data.medio)) elements.push(escapeHtml(data.medio));
    if (clean(data.productora)) elements.push(escapeHtml(data.productora));
    if (clean(data.anio)) elements.push(escapeHtml(data.anio));
    if (clean(data.nombre_sitio)) elements.push(italic(data.nombre_sitio));
    if (elements.length) parts.push(elements.join(", "));
    return finish(parts, data);
  }

  function buildPodcast(data) {
    const parts = [];
    const author = entryAuthor(data, "PODCAST");
    if (author) parts.push(escapeHtml(author));
    if (title(data)) parts.push(quotedEntry(title(data)));
    const elements = [];
    if (clean(data.titulo_album)) elements.push(italic(data.titulo_album));
    if (clean(data.productora)) elements.push(escapeHtml(data.productora));
    if (clean(data.nombre_sitio)) elements.push(italic(data.nombre_sitio));
    if (publicationDate(data)) elements.push(escapeHtml(publicationDate(data)));
    if (elements.length) parts.push(elements.join(", "));
    return finish(parts, data);
  }

  function buildSocial(data) {
    const parts = [];
    const author = entryAuthor(data, "RED_SOCIAL");
    if (author) parts.push(escapeHtml(author));
    if (title(data)) parts.push(quotedEntry(title(data)));
    const elements = [];
    if (clean(data.nombre_sitio)) elements.push(italic(data.nombre_sitio));
    if (publicationDate(data)) elements.push(escapeHtml(publicationDate(data)));
    if (elements.length) parts.push(elements.join(", "));
    return finish(parts, data);
  }

  function buildArtwork(data) {
    const parts = [];
    const author = entryAuthor(data, "OBRA_ARTE");
    if (author) parts.push(escapeHtml(author));
    if (title(data)) parts.push(italic(title(data)));
    const elements = [];
    if (clean(data.anio)) elements.push(escapeHtml(data.anio));
    if (clean(data.medio)) elements.push(escapeHtml(data.medio));
    if (clean(data.institucion)) elements.push(italic(data.institucion));
    if (clean(data.ciudad)) elements.push(escapeHtml(data.ciudad));
    if (clean(data.nombre_sitio)) elements.push(italic(data.nombre_sitio));
    if (elements.length) parts.push(elements.join(", "));
    return finish(parts, data);
  }

  function buildDataset(data) {
    const parts = [];
    const author = entryAuthor(data, "BASE_DATOS");
    if (author) parts.push(escapeHtml(author));
    if (title(data)) parts.push(italic(title(data)));
    const elements = [];
    if (clean(data.nombre_sitio)) elements.push(italic(data.nombre_sitio));
    if (version(data)) elements.push(escapeHtml(`version ${version(data)}`));
    if (clean(data.editorial)) elements.push(escapeHtml(data.editorial));
    if (clean(data.anio)) elements.push(escapeHtml(data.anio));
    if (elements.length) parts.push(elements.join(", "));
    return finish(parts, data);
  }

  function buildArchive(data) {
    const parts = [];
    const author = entryAuthor(data, "ARCHIVO");
    if (author) parts.push(escapeHtml(author));
    if (title(data)) parts.push(quotedEntry(title(data)));
    const elements = [data.coleccion, data.ubicacion, data.archivo, data.ciudad]
      .map(clean).filter(Boolean).map(escapeHtml);
    if (elements.length) parts.push(elements.join(", "));
    return finish(parts, data, false);
  }

  function buildMisc(data) {
    const parts = [];
    const author = entryAuthor(data, "VARIOS");
    if (author) parts.push(escapeHtml(author));
    if (title(data)) parts.push(quotedEntry(title(data)));
    const elements = [];
    if (clean(data.titulo_pub)) elements.push(italic(data.titulo_pub));
    const others = contributor(data, "editor", "edited by");
    if (others) elements.push(escapeHtml(others));
    if (version(data)) elements.push(escapeHtml(`${version(data)} ed.`));
    if (clean(data.numero)) elements.push(escapeHtml(`no. ${clean(data.numero)}`));
    if (clean(data.editorial)) elements.push(escapeHtml(data.editorial));
    if (clean(data.anio)) elements.push(escapeHtml(data.anio));
    if (elements.length) parts.push(elements.join(", "));
    return finish(parts, data);
  }

  function buildReference(data, docType, rule) {
    switch (docType) {
      case "LIBRO": return buildBook(data, docType);
      case "CAPITULO": return buildChapter(data);
      case "ARTICULO_REVISTA": return buildJournal(data);
      case "ARTICULO_PERIODICO": return buildNewspaper(data);
      case "SITIO_WEB": return buildWebsite(data);
      case "TESIS": return buildThesis(data);
      case "INFORME": return buildReport(data);
      case "CONFERENCIA": return buildConference(data);
      case "ENTREVISTA": return buildInterview(data);
      case "PELICULA": return buildFilm(data);
      case "PODCAST": return buildPodcast(data);
      case "RED_SOCIAL": return buildSocial(data);
      case "OBRA_ARTE": return buildArtwork(data);
      case "BASE_DATOS": return buildDataset(data);
      case "ARCHIVO": return buildArchive(data);
      default: return buildMisc(data);
    }
  }

  C.Normas.MLA = { buildCitations, buildReference, parseLegacyAuthor };
})(window);
