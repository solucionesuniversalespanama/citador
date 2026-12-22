(function (global) {
  const C = global.Citador = global.Citador || {};
  C.Normas = C.Normas || {};

  const clean = value => String(value == null ? "" : value).trim();
  const escapeHtml = value => String(value == null ? "" : value)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const italic = value => clean(value) ? `<em>${escapeHtml(clean(value))}</em>` : "";
  const quoted = value => clean(value) ? `“${escapeHtml(clean(value))}”` : "";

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

  function given(person) {
    return [person.fn, person.mn].map(clean).filter(Boolean).join(" ");
  }

  function notePerson(person) {
    const last = surname(person);
    const first = given(person);
    return [first, last].filter(Boolean).join(" ");
  }

  function bibliographyPerson(person, index) {
    const last = surname(person);
    const first = given(person);
    if (index === 0 && last && first) return `${last}, ${first}`;
    return [first, last].filter(Boolean).join(" ");
  }

  function joinNames(names) {
    if (names.length < 2) return names[0] || "";
    if (names.length === 2) return `${names[0]} and ${names[1]}`;
    return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
  }

  function authorList(data, fieldId) {
    return people(data, fieldId || "autor");
  }

  function mainAuthors(data, docType) {
    const fieldId = docType === "FUNCIÓN" ? "escritor" : "autor";
    const names = authorList(data, fieldId);
    return names.length ? names : authorList(data, "autor");
  }

  function noteAuthor(data, docType) {
    const names = mainAuthors(data, docType);
    if (names.length) return joinNames(names.map(notePerson));
    return clean(data.autor_corp);
  }

  function bibliographyAuthor(data, docType) {
    const names = mainAuthors(data, docType);
    if (names.length) return joinNames(names.map((person, index) => bibliographyPerson(person, index)));
    return clean(data.autor_corp);
  }

  function shortAuthor(data, docType) {
    const names = mainAuthors(data, docType);
    if (!names.length) return clean(data.autor_corp);
    const firstSurname = surname(names[0]) || given(names[0]);
    return names.length > 2 ? `${firstSurname} et al.` : firstSurname;
  }

  function yearValue(data) {
    return clean(data.anio) || "n.d.";
  }

  function titleValue(data, keys) {
    for (const key of keys || ["titulo", "titulo_libro", "titulo_periodico", "nombre_sitio", "titulo_pub", "titulo_album"]) {
      if (clean(data[key])) return clean(data[key]);
    }
    return "Untitled";
  }

  function locator(data) {
    return clean(data.localizador);
  }

  function publication(data) {
    const place = clean(data.ciudad) || clean(data.pais);
    const publisher = clean(data.editorial) || clean(data.distribuidora) || clean(data.productora);
    if (place && publisher) return `${escapeHtml(place)}: ${escapeHtml(publisher)}`;
    return escapeHtml(place || publisher);
  }

  function doiOrUrl(data) {
    const doi = clean(data.doi);
    if (doi) return `https://doi.org/${doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").replace(/^doi:\s*/i, "")}`;
    return clean(data.url);
  }

  function finish(html, data, includeLink) {
    let output = String(html || "").replace(/\s+/g, " ").replace(/\s+\./g, ".").trim();
    const link = includeLink === false ? "" : doiOrUrl(data);
    if (link) output += `${output ? " " : ""}${escapeHtml(link)}`;
    if (output && !link && !/[.!?]$/.test(output)) output += ".";
    const text = output.replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
    return { html: output, text };
  }

  function citationTitle(data, docType) {
    return titleValue(data, docType === "SECCIÓN DE LIBRO"
      ? ["titulo", "titulo_libro"]
      : ["titulo", "titulo_periodico", "nombre_sitio", "titulo_pub"]);
  }

  function citationValues(data, docType, options) {
    const suppress = options || {};
    const author = suppress.author ? "" : noteAuthor(data, docType);
    const title = suppress.author && !suppress.title ? citationTitle(data, docType) : "";
    const year = suppress.year ? "" : yearValue(data);
    const where = locator(data);
    return { author: author || title, year, where, hasTitle: Boolean(title) };
  }

  function initialNote(data, docType, values) {
    const title = values.hasTitle ? quoted(values.author) : italic(citationTitle(data, docType));
    const author = values.author && !values.hasTitle ? escapeHtml(values.author) : "";
    const pub = publication(data);
    const year = values.year;
    const details = [pub, year].filter(Boolean).join(", ");
    let note = [author, title].filter(Boolean).join(", ");
    if (details) note += `${note ? " " : ""}(${details})`;
    return values.where ? `${note}, ${escapeHtml(values.where)}` : note;
  }

  function shortenedTitle(data, docType) {
    const shortTitle = clean(data.titulo_breve);
    if (shortTitle) return shortTitle;
    return citationTitle(data, docType).split(/\s+/).slice(0, 3).join(" ");
  }

  function shortenedNote(data, docType, values) {
    const author = values.hasTitle ? quoted(values.author) : escapeHtml(shortAuthor(data, docType));
    const title = values.hasTitle ? "" : italic(shortenedTitle(data, docType));
    const parts = [author, title].filter(Boolean);
    if (values.where) parts.push(escapeHtml(values.where));
    return parts.join(", ");
  }

  function authorDateCitation(data, docType, options, narrative) {
    const suppress = options || {};
    const author = suppress.author ? "" : shortAuthor(data, docType);
    const title = suppress.author && !suppress.title ? citationTitle(data, docType) : "";
    const year = suppress.year ? "" : yearValue(data);
    const where = locator(data);
    const hasTitle = Boolean(title);
    const label = hasTitle ? `“${title}”` : author;
    if (narrative) {
      if (label && year) return `${label} (${year}${where ? `, ${escapeHtml(where)}` : ""})`;
      return label || (year ? `(${year}${where ? `, ${escapeHtml(where)}` : ""})` : "—");
    }
    const inside = [label, year].filter(Boolean).join(" ");
    const suffix = where ? `, ${escapeHtml(where)}` : "";
    return inside ? `(${inside}${suffix})` : "—";
  }

  function buildCitations(data, docType, rule, citationOptions) {
    const startOptions = citationOptions && citationOptions.inicio;
    const endOptions = citationOptions && citationOptions.final;
    if (citationOptions && citationOptions.system === "author-date") {
      return {
        inicio: authorDateCitation(data, docType, startOptions, true),
        final: authorDateCitation(data, docType, endOptions, false)
      };
    }
    const start = citationValues(data, docType, startOptions);
    const end = citationValues(data, docType, endOptions);
    return {
      inicio: initialNote(data, docType, start) || "—",
      final: shortenedNote(data, docType, end) || "—"
    };
  }

  function bibliographyReference(data, docType, system) {
    const author = bibliographyAuthor(data, docType);
    const year = yearValue(data);
    const title = titleValue(data);
    const parts = [];
    if (author) parts.push(escapeHtml(author));
    if (system === "author-date" && year) parts.push(escapeHtml(year));
    if (title) parts.push(italic(title));
    if (!author && system === "author-date" && year) parts.push(escapeHtml(year));
    return { parts, author, title, year };
  }

  function buildBook(data, docType, system) {
    const entry = bibliographyReference(data, docType, system);
    if (clean(data.edicion)) entry.parts.push(escapeHtml(`${clean(data.edicion)} ed.`));
    if (clean(data.volumen)) entry.parts.push(`Vol. ${escapeHtml(clean(data.volumen))}`);
    if (clean(data.traductor)) entry.parts.push(`Translated by ${escapeHtml(noteAuthor(data, "traductor") || clean(data.traductor))}`);
    const pub = publication(data);
    if (pub) entry.parts.push(system === "author-date" ? pub : `${pub}, ${escapeHtml(yearValue(data))}`);
    else if (system === "notes-bibliography") entry.parts.push(escapeHtml(yearValue(data)));
    return finish(entry.parts.join(". "), data);
  }

  function buildChapter(data, docType, system) {
    const author = bibliographyAuthor(data, docType);
    const year = yearValue(data);
    const title = titleValue(data);
    const bookTitle = clean(data.titulo_libro);
    const editors = authorList(data, "editor").map(notePerson);
    const parts = [];
    if (author) parts.push(escapeHtml(author));
    if (system === "author-date" && year) parts.push(escapeHtml(year));
    parts.push(quoted(title));
    if (bookTitle) {
      const editorLabel = editors.length ? `, edited by ${escapeHtml(joinNames(editors))}` : "";
      parts.push(`In ${italic(bookTitle)}${editorLabel}`);
    }
    if (clean(data.paginas)) parts.push(escapeHtml(clean(data.paginas)));
    const pub = publication(data);
    if (pub) parts.push(system === "author-date" ? pub : `${pub}, ${escapeHtml(year)}`);
    else if (system === "notes-bibliography") parts.push(escapeHtml(year));
    return finish(parts.join(". "), data);
  }

  function buildJournal(data, system) {
    const entry = bibliographyReference(data, "ARTICULO DE JOURNAL", system);
    const titleIndex = entry.parts.indexOf(italic(entry.title));
    if (titleIndex >= 0) entry.parts[titleIndex] = quoted(entry.title);
    if (clean(data.nombre_journal)) entry.parts.push(italic(data.nombre_journal));
    const volume = clean(data.volumen);
    const issue = clean(data.numero);
    let issuePart = volume ? `${escapeHtml(volume)}${issue ? `, no. ${escapeHtml(issue)}` : ""}` : "";
    if (system === "notes-bibliography") {
      const date = [clean(data.mes), yearValue(data)].filter(Boolean).join(" ");
      if (date) issuePart += `${issuePart ? " " : ""}(${escapeHtml(date)})`;
      if (clean(data.paginas)) issuePart += `${issuePart ? ": " : ""}${escapeHtml(clean(data.paginas))}`;
      if (issuePart) entry.parts.push(issuePart);
    } else {
      const date = clean(data.mes);
      if (date) issuePart += `${issuePart ? " " : ""}(${escapeHtml(date)})`;
      if (clean(data.paginas)) issuePart += `${issuePart ? ", " : ""}${escapeHtml(clean(data.paginas))}`;
      if (issuePart) entry.parts.push(issuePart);
    }
    return finish(entry.parts.join(". "), data);
  }

  function buildNewspaper(data, system) {
    const entry = bibliographyReference(data, "ARTICULO DE PERIÓDICO", system);
    const titleIndex = entry.parts.indexOf(italic(entry.title));
    if (titleIndex >= 0) entry.parts[titleIndex] = quoted(entry.title);
    if (clean(data.titulo_periodico)) entry.parts.push(italic(data.titulo_periodico));
    const date = [clean(data.mes), clean(data.dia), clean(data.anio)].filter(Boolean).join(" ");
    if (date) entry.parts.push(escapeHtml(date));
    return finish(entry.parts.join(". "), data);
  }

  function buildConference(data, system) {
    const entry = bibliographyReference(data, "ACTAS DE CONFERENCIA", system);
    const titleIndex = entry.parts.indexOf(italic(entry.title));
    if (titleIndex >= 0) entry.parts[titleIndex] = quoted(entry.title);
    if (clean(data.nombre_conf)) entry.parts.push(`Presented at ${escapeHtml(clean(data.nombre_conf))}`);
    if (clean(data.paginas)) entry.parts.push(escapeHtml(clean(data.paginas)));
    const pub = publication(data);
    if (pub) entry.parts.push(system === "author-date" ? pub : `${pub}, ${escapeHtml(yearValue(data))}`);
    else if (system === "notes-bibliography") entry.parts.push(escapeHtml(yearValue(data)));
    return finish(entry.parts.join(". "), data);
  }

  function buildReport(data, docType, system) {
    const entry = bibliographyReference(data, docType, system);
    if (clean(data.tipo_informe)) entry.parts.push(escapeHtml(clean(data.tipo_informe)));
    const institution = clean(data.institucion) || clean(data.departamento);
    if (institution) entry.parts.push(escapeHtml(institution));
    const pub = publication(data);
    if (pub) entry.parts.push(system === "author-date" ? pub : `${pub}, ${escapeHtml(yearValue(data))}`);
    return finish(entry.parts.join(". "), data);
  }

  function buildWebsite(data, docType, system) {
    const entry = bibliographyReference(data, docType, system);
    const titleIndex = entry.parts.indexOf(italic(entry.title));
    if (titleIndex >= 0) entry.parts[titleIndex] = quoted(entry.title);
    if (clean(data.nombre_sitio) && clean(data.nombre_sitio) !== entry.title) entry.parts.push(escapeHtml(clean(data.nombre_sitio)));
    const access = [clean(data.mes_consulta), clean(data.dia_consulta), clean(data.anio_consulta)].filter(Boolean).join(" ");
    if (access) entry.parts.push(`Accessed ${escapeHtml(access)}`);
    if (system === "notes-bibliography") entry.parts.push(escapeHtml(yearValue(data)));
    return finish(entry.parts.join(". "), data);
  }

  function buildElectronic(data, system) {
    const entry = bibliographyReference(data, "MEDIOS ELECTRÓNICOS", system);
    if (clean(data.titulo_pub)) entry.parts.push(italic(data.titulo_pub));
    if (clean(data.medio)) entry.parts.push(`[${escapeHtml(clean(data.medio))}]`);
    if (system === "notes-bibliography") entry.parts.push(escapeHtml(yearValue(data)));
    return finish(entry.parts.join(". "), data);
  }

  function buildArtwork(data, system) {
    const entry = bibliographyReference(data, "ARTE", system);
    if (clean(data.medio)) entry.parts.push(`[${escapeHtml(clean(data.medio))}]`);
    const location = [clean(data.institucion), clean(data.ciudad)].filter(Boolean).join(", ");
    if (location) entry.parts.push(escapeHtml(location));
    if (system === "notes-bibliography") entry.parts.push(escapeHtml(yearValue(data)));
    return finish(entry.parts.join(". "), data, false);
  }

  function buildSound(data, system) {
    const entry = bibliographyReference(data, "GRABACIÓN DE SONIDO", system);
    if (clean(data.titulo_album)) entry.parts.push(`On ${italic(data.titulo_album)}`);
    if (clean(data.productora)) entry.parts.push(escapeHtml(clean(data.productora)));
    if (clean(data.medio)) entry.parts.push(`[${escapeHtml(clean(data.medio))}]`);
    if (system === "notes-bibliography") entry.parts.push(escapeHtml(yearValue(data)));
    return finish(entry.parts.join(". "), data, false);
  }

  function buildPerformance(data, system) {
    const entry = bibliographyReference(data, "FUNCIÓN", system);
    if (clean(data.teatro)) entry.parts.push(escapeHtml(clean(data.teatro)));
    if (clean(data.ciudad)) entry.parts.push(escapeHtml(clean(data.ciudad)));
    entry.parts.push("[Stage performance]");
    if (system === "notes-bibliography") entry.parts.push(escapeHtml(yearValue(data)));
    return finish(entry.parts.join(". "), data, false);
  }

  function buildFilm(data, system) {
    const entry = bibliographyReference(data, "PELÍCULA", system);
    if (clean(data.distribuidora)) entry.parts.push(escapeHtml(clean(data.distribuidora)));
    entry.parts.push("[Film]");
    if (system === "notes-bibliography") entry.parts.push(escapeHtml(yearValue(data)));
    return finish(entry.parts.join(". "), data, false);
  }

  function buildInterview(data, system) {
    const entry = bibliographyReference(data, "ENTREVISTA", system);
    const titleIndex = entry.parts.indexOf(italic(entry.title));
    if (titleIndex >= 0) entry.parts[titleIndex] = quoted(entry.title);
    const interviewer = authorList(data, "entrevistador").map(notePerson);
    if (interviewer.length) entry.parts.push(`Interview by ${escapeHtml(joinNames(interviewer))}`);
    if (clean(data.medio)) entry.parts.push(escapeHtml(clean(data.medio)));
    if (system === "notes-bibliography") entry.parts.push(escapeHtml(yearValue(data)));
    return finish(entry.parts.join(". "), data, false);
  }

  function buildPatent(data, system) {
    const entry = bibliographyReference(data, "PATENTE", system);
    if (clean(data.num_patente)) entry.parts.push(`Patent ${escapeHtml(clean(data.num_patente))}`);
    if (clean(data.pais)) entry.parts.push(escapeHtml(clean(data.pais)));
    if (system === "notes-bibliography") entry.parts.push(escapeHtml(yearValue(data)));
    return finish(entry.parts.join(". "), data, false);
  }

  function buildCase(data) {
    const title = titleValue(data);
    const number = clean(data.num_caso);
    const court = clean(data.tribunal);
    const year = yearValue(data);
    const caseText = `${escapeHtml(title)}${number ? `, ${escapeHtml(number)}` : ""}${court ? `, ${escapeHtml(court)}` : ""} (${escapeHtml(year)})`;
    return finish(caseText, data, false);
  }

  function buildMisc(data, docType, system) {
    const entry = bibliographyReference(data, docType, system);
    if (clean(data.titulo_pub)) entry.parts.push(italic(data.titulo_pub));
    const pub = publication(data);
    if (pub) entry.parts.push(pub);
    if (system === "notes-bibliography") entry.parts.push(escapeHtml(yearValue(data)));
    return finish(entry.parts.join(". "), data);
  }

  function buildReference(data, docType, rule, citationOptions) {
    const system = citationOptions && citationOptions.system || "notes-bibliography";
    switch (docType) {
      case "LIBRO": return buildBook(data, docType, system);
      case "SECCIÓN DE LIBRO": return buildChapter(data, docType, system);
      case "ARTICULO DE JOURNAL": return buildJournal(data, system);
      case "ARTICULO DE PERIÓDICO": return buildNewspaper(data, system);
      case "ACTAS DE CONFERENCIA": return buildConference(data, system);
      case "INFORME": return buildReport(data, docType, system);
      case "SITIO WEB":
      case "DOCUMENTO DE SITIO WEB": return buildWebsite(data, docType, system);
      case "MEDIOS ELECTRÓNICOS": return buildElectronic(data, system);
      case "ARTE": return buildArtwork(data, system);
      case "GRABACIÓN DE SONIDO": return buildSound(data, system);
      case "FUNCIÓN": return buildPerformance(data, system);
      case "PELÍCULA": return buildFilm(data, system);
      case "ENTREVISTA": return buildInterview(data, system);
      case "PATENTE": return buildPatent(data, system);
      case "CASO": return buildCase(data);
      default: return buildMisc(data, docType, system);
    }
  }

  C.Normas.TURABIAN = { buildCitations, buildReference, parseLegacyAuthor, formatPeopleReference: joinNames };
})(window);
