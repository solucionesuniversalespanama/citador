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
    return raw ? raw.split(/\s*;\s*/).map(parseLegacyAuthor).filter(Boolean) : [];
  }

  function surname(person) {
    return [person.ln1, person.ln2].map(clean).filter(Boolean).join(" ");
  }

  function givenNames(person) {
    return [person.fn, person.mn].map(clean).filter(Boolean).join(" ");
  }

  function referencePerson(person, index) {
    const last = surname(person);
    const given = givenNames(person);
    if (last && given) return index === 0 ? `${last}, ${given}` : `${given} ${last}`;
    return last || given;
  }

  function formatPeopleReference(list) {
    const names = list.map((person, index) => referencePerson(person, index)).filter(Boolean);
    if (names.length < 2) return names[0] || "";
    if (names.length === 2) return `${names[0]}, and ${names[1]}`;
    return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
  }

  function primaryPeople(data, docType) {
    const fieldId = docType === "FUNCIÓN" ? "escritor" : "autor";
    const authors = people(data, fieldId);
    return authors.length ? authors : people(data, "autor");
  }

  function shortAuthor(data, docType) {
    const list = primaryPeople(data, docType);
    if (!list.length) return clean(data.autor_corp);
    const names = list.map(person => surname(person) || givenNames(person));
    if (names.length > 3) return `${names[0]} et al.`;
    if (names.length === 3) return `${names[0]}, ${names[1]}, and ${names[2]}`;
    if (names.length === 2) return `${names[0]} and ${names[1]}`;
    return names[0];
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

  function citationValues(data, docType, options) {
    const suppress = options || {};
    const author = suppress.author ? "" : shortAuthor(data, docType);
    const title = suppress.author && !suppress.title ? `“${titleValue(data)}”` : "";
    const year = suppress.year ? "" : yearValue(data);
    return { label: author || title, year };
  }

  function buildCitations(data, docType, rule, citationOptions) {
    const narrative = citationValues(data, docType, citationOptions && citationOptions.inicio);
    const parenthetical = citationValues(data, docType, citationOptions && citationOptions.final);
    const start = narrative.label && narrative.year
      ? `${narrative.label} (${narrative.year})`
      : narrative.label || (narrative.year ? `(${narrative.year})` : "—");
    const end = parenthetical.label && parenthetical.year
      ? `(${parenthetical.label} ${parenthetical.year})`
      : parenthetical.label ? `(${parenthetical.label})`
      : parenthetical.year ? `(${parenthetical.year})` : "—";
    return { inicio: start, final: end };
  }

  function authorForReference(data, docType) {
    const list = primaryPeople(data, docType);
    return list.length ? formatPeopleReference(list) : clean(data.autor_corp);
  }

  function titleForReference(data, keys) {
    for (const key of keys || ["titulo"]) {
      if (clean(data[key])) return clean(data[key]);
    }
    return "Untitled";
  }

  function locationPublisher(data) {
    const location = clean(data.ciudad) || clean(data.pais);
    const publisher = clean(data.editorial) || clean(data.distribuidora) || clean(data.productora);
    if (location && publisher) return `${escapeHtml(location)}: ${escapeHtml(publisher)}`;
    return escapeHtml(location || publisher);
  }

  function finish(parts, data, includeLink) {
    const items = parts.filter(Boolean);
    let html = "";
    items.forEach((part, index) => {
      if (html) {
        if (/[”"]$/.test(html)) html = html.replace(/([”"])$/, ".$1");
        else if (!/[.!?]$/.test(html)) html += ".";
        html += " ";
      }
      html += part;
      if (index === items.length - 1) {
        if (/[”"]$/.test(html)) html = html.replace(/([”"])$/, ".$1");
        else if (!/[.!?]$/.test(html)) html += ".";
      }
    });
    html = html.replace(/\s+/g, " ").trim();
    if (includeLink !== false) {
      const doi = clean(data.doi);
      const url = clean(data.url);
      const link = doi
        ? `https://doi.org/${doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").replace(/^doi:\s*/i, "")}`
        : url;
      if (link) html += `${html ? " " : ""}${escapeHtml(link)}`;
    }
    const text = html.replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
    return { html, text };
  }

  function base(data, docType, options) {
    const author = authorForReference(data, docType);
    const year = yearValue(data);
    const title = titleForReference(data, options && options.titleKeys);
    const parts = [];
    const titleValue = options && options.italicTitle
      ? italic(title)
      : options && options.quoteTitle ? `“${escapeHtml(title)}”` : escapeHtml(title);
    if (author) {
      parts.push(escapeHtml(author), escapeHtml(year));
      if (title) parts.push(titleValue);
    } else {
      if (title) parts.push(titleValue);
      parts.push(escapeHtml(year));
    }
    return { parts, author, year, title };
  }

  function editorNames(data, fieldId) {
    const list = people(data, fieldId);
    return list.length ? formatPeopleReference(list) : "";
  }

  function buildBook(data, docType) {
    const entry = base(data, docType, { italicTitle: true });
    if (clean(data.edicion)) entry.parts.push(escapeHtml(`${clean(data.edicion)} ed.`));
    if (clean(data.volumen)) entry.parts.push(`Vol. ${escapeHtml(clean(data.volumen))}`);
    if (clean(data.traductor)) entry.parts.push(`Translated by ${escapeHtml(editorNames(data, "traductor") || clean(data.traductor))}`);
    const publication = locationPublisher(data);
    if (publication) entry.parts.push(publication);
    return finish(entry.parts, data);
  }

  function buildChapter(data, docType) {
    const entry = base(data, docType, { quoteTitle: true });
    const bookTitle = clean(data.titulo_libro);
    const editor = editorNames(data, "editor");
    if (bookTitle) entry.parts.push(`In ${italic(bookTitle)}${editor ? `, edited by ${escapeHtml(editor)}` : ""}`);
    if (clean(data.paginas)) entry.parts.push(`Pp. ${escapeHtml(clean(data.paginas))}`);
    const publication = locationPublisher(data);
    if (publication) entry.parts.push(publication);
    return finish(entry.parts, data);
  }

  function buildJournal(data) {
    const entry = base(data, "ARTICULO DE JOURNAL", { quoteTitle: true });
    const journal = clean(data.nombre_journal);
    if (journal) entry.parts.push(italic(journal));
    const volume = clean(data.volumen);
    const issue = clean(data.numero);
    if (volume) entry.parts.push(`${escapeHtml(volume)}${issue ? `(${escapeHtml(issue)})` : ""}`);
    if (clean(data.paginas)) entry.parts.push(escapeHtml(clean(data.paginas)));
    return finish(entry.parts, data);
  }

  function buildNewspaper(data) {
    const entry = base(data, "ARTICULO DE PERIÓDICO", { quoteTitle: true });
    if (clean(data.titulo_periodico)) entry.parts.push(italic(data.titulo_periodico));
    const date = [clean(data.mes), clean(data.dia)].filter(Boolean).join(" ");
    if (date) entry.parts.push(escapeHtml(date));
    if (clean(data.paginas)) entry.parts.push(escapeHtml(clean(data.paginas)));
    return finish(entry.parts, data);
  }

  function buildConference(data) {
    const entry = base(data, "ACTAS DE CONFERENCIA", { quoteTitle: true });
    const conference = clean(data.nombre_conf);
    if (conference) entry.parts.push(`Presented at ${escapeHtml(conference)}`);
    if (clean(data.paginas)) entry.parts.push(`Pp. ${escapeHtml(clean(data.paginas))}`);
    const publication = locationPublisher(data);
    if (publication) entry.parts.push(publication);
    return finish(entry.parts, data);
  }

  function buildReport(data, docType) {
    const entry = base(data, docType, { italicTitle: true });
    if (clean(data.tipo_informe)) entry.parts.push(escapeHtml(clean(data.tipo_informe)));
    const institution = clean(data.institucion) || clean(data.departamento);
    if (institution) entry.parts.push(escapeHtml(institution));
    const publication = locationPublisher(data);
    if (publication) entry.parts.push(publication);
    return finish(entry.parts, data);
  }

  function buildWebsite(data, docType) {
    const entry = base(data, docType, { italicTitle: true, titleKeys: ["titulo", "nombre_sitio"] });
    const site = clean(data.nombre_sitio);
    if (site && site !== entry.title) entry.parts.push(escapeHtml(site));
    const accessDate = [clean(data.dia_consulta), clean(data.mes_consulta), clean(data.anio_consulta)].filter(Boolean).join(" ");
    if (accessDate) entry.parts.push(`Accessed ${escapeHtml(accessDate)}`);
    return finish(entry.parts, data);
  }

  function buildElectronic(data, docType) {
    const entry = base(data, docType, { italicTitle: true });
    if (clean(data.titulo_pub)) entry.parts.push(italic(data.titulo_pub));
    if (clean(data.medio)) entry.parts.push(`[${escapeHtml(clean(data.medio))}]`);
    return finish(entry.parts, data);
  }

  function buildArt(data) {
    const entry = base(data, "ARTE", { italicTitle: true });
    if (clean(data.medio)) entry.parts.push(`[${escapeHtml(clean(data.medio))}]`);
    const institution = [clean(data.institucion), clean(data.ciudad)].filter(Boolean).join(", ");
    if (institution) entry.parts.push(escapeHtml(institution));
    return finish(entry.parts, data, false);
  }

  function buildSound(data) {
    const entry = base(data, "GRABACIÓN DE SONIDO", { italicTitle: true });
    if (clean(data.titulo_album)) entry.parts.push(`On ${italic(data.titulo_album)}`);
    if (clean(data.productora)) entry.parts.push(escapeHtml(clean(data.productora)));
    if (clean(data.medio)) entry.parts.push(`[${escapeHtml(clean(data.medio))}]`);
    return finish(entry.parts, data, false);
  }

  function buildPerformance(data) {
    const entry = base(data, "FUNCIÓN", { italicTitle: true });
    if (clean(data.teatro)) entry.parts.push(escapeHtml(clean(data.teatro)));
    if (clean(data.ciudad)) entry.parts.push(escapeHtml(clean(data.ciudad)));
    entry.parts.push("[Stage performance]");
    return finish(entry.parts, data, false);
  }

  function buildFilm(data) {
    const entry = base(data, "PELÍCULA", { italicTitle: true });
    if (clean(data.distribuidora)) entry.parts.push(escapeHtml(clean(data.distribuidora)));
    entry.parts.push("[Film]");
    return finish(entry.parts, data, false);
  }

  function buildInterview(data) {
    const entry = base(data, "ENTREVISTA");
    const interviewer = editorNames(data, "entrevistador");
    if (interviewer) entry.parts.push(`Interviewed by ${escapeHtml(interviewer)}`);
    if (clean(data.medio)) entry.parts.push(escapeHtml(clean(data.medio)));
    return finish(entry.parts, data, false);
  }

  function buildPatent(data) {
    const entry = base(data, "PATENTE");
    if (clean(data.num_patente)) entry.parts.push(`Patent ${escapeHtml(clean(data.num_patente))}`);
    if (clean(data.pais)) entry.parts.push(escapeHtml(clean(data.pais)));
    return finish(entry.parts, data, false);
  }

  function buildCase(data) {
    const title = titleForReference(data);
    const caseNumber = clean(data.num_caso);
    const court = clean(data.tribunal);
    const year = yearValue(data);
    const citation = `${escapeHtml(title)}${caseNumber ? `, ${escapeHtml(caseNumber)}` : ""}${court ? ` (${escapeHtml(court)} ${escapeHtml(year)})` : ` (${escapeHtml(year)})`}`;
    return finish([citation], data, false);
  }

  function buildMisc(data, docType) {
    const entry = base(data, docType, { italicTitle: true, titleKeys: ["titulo", "titulo_pub"] });
    const publication = locationPublisher(data);
    if (publication) entry.parts.push(publication);
    return finish(entry.parts, data);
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
      case "MEDIOS ELECTRÓNICOS": return buildElectronic(data, docType);
      case "ARTE": return buildArt(data);
      case "GRABACIÓN DE SONIDO": return buildSound(data);
      case "FUNCIÓN": return buildPerformance(data);
      case "PELÍCULA": return buildFilm(data);
      case "ENTREVISTA": return buildInterview(data);
      case "PATENTE": return buildPatent(data);
      case "CASO": return buildCase(data);
      default: return buildMisc(data, docType);
    }
  }

  C.Normas.ASA = { buildCitations, buildReference, parseLegacyAuthor, formatPeopleReference };
})(window);
