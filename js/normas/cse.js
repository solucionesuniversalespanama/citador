(function (global) {
  const C = global.Citador = global.Citador || {};
  C.Normas = C.Normas || {};

  const clean = value => String(value == null ? "" : value).trim();
  const escapeHtml = value => String(value == null ? "" : value)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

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

  function initials(person) {
    return [person.fn, person.mn]
      .map(clean)
      .filter(Boolean)
      .map(name => name.split(/[\s-]+/).filter(Boolean).map(part => Array.from(part)[0].toUpperCase()).join(""))
      .join("");
  }

  function authors(data, fieldId) {
    const list = people(data, fieldId || "autor");
    if (list.length) return list;
    return [];
  }

  function authorData(data, docType) {
    const fieldId = docType === "FUNCIÓN" ? "escritor" : "autor";
    const list = authors(data, fieldId);
    if (list.length) return list;
    return authors(data, "autor");
  }

  function referenceAuthors(data, fieldId) {
    const list = fieldId === "editor"
      ? authors(data, fieldId)
      : authorData(data, fieldId);
    if (fieldId === "editor" && !list.length) return "";
    if (list.length) {
      const names = list.map(person => `${surname(person)} ${initials(person)}`.trim()).filter(Boolean);
      return names.length > 10 ? `${names.slice(0, 10).join(", ")}, et al.` : names.join(", ");
    }
    return clean(data.autor_corp);
  }

  function citationAuthor(data, docType) {
    const list = authorData(data, docType);
    if (!list.length) return clean(data.autor_corp) || titleValue(data);
    const names = list.map(person => surname(person) || initials(person)).filter(Boolean);
    if (names.length > 2) return `${names[0]} et al.`;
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
      || "Untitled";
  }

  function doiOrUrl(data) {
    const doi = clean(data.doi).replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").replace(/^doi:\s*/i, "");
    return doi ? `doi:${doi}` : clean(data.url);
  }

  function publication(data) {
    const city = clean(data.ciudad);
    const region = clean(data.provincia) || clean(data.pais);
    const place = city && region ? `${city} (${region})` : city || region;
    const publisher = clean(data.editorial) || clean(data.institucion) || clean(data.productora);
    if (place && publisher) return `${escapeHtml(place)}: ${escapeHtml(publisher)}`;
    return escapeHtml(place || publisher);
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

  function citedDate(data) {
    const date = [data.anio_consulta, data.mes_consulta, data.dia_consulta].map(clean).filter(Boolean);
    return date.length ? `[accessed ${date.join(" ")}]` : "";
  }

  function titlePart(data) {
    const title = titleValue(data);
    return title === "Untitled" ? "" : escapeHtml(title);
  }

  function addNameYearAfterAuthor(parts, author, system, date) {
    if (system === "name-year" && author) parts.push(escapeHtml(date));
  }

  function addNameYearAfterTitle(parts, author, system, date) {
    if (system === "name-year" && !author) parts.push(escapeHtml(date));
  }

  function bookReference(data, system) {
    const author = referenceAuthors(data, "LIBRO");
    const parts = [];
    if (author) parts.push(escapeHtml(author));
    addNameYearAfterAuthor(parts, author, system, yearValue(data));
    if (titlePart(data)) parts.push(escapeHtml(titleValue(data)));
    addNameYearAfterTitle(parts, author, system, yearValue(data));
    if (clean(data.edicion)) parts.push(escapeHtml(`${clean(data.edicion)} ed.`));
    if (clean(data.volumen)) parts.push(escapeHtml(`vol. ${clean(data.volumen)}`));
    const pub = publication(data);
    if (pub) parts.push(system === "name-year" ? pub : `${pub}; ${escapeHtml(yearValue(data))}`);
    else if (system !== "name-year") parts.push(escapeHtml(yearValue(data)));
    if (clean(data.paginas)) parts.push(escapeHtml(`${clean(data.paginas)} p.`));
    return finish(parts, data);
  }

  function chapterReference(data, system) {
    const author = referenceAuthors(data, "CAPITULO");
    const parts = [];
    if (author) parts.push(escapeHtml(author));
    addNameYearAfterAuthor(parts, author, system, yearValue(data));
    if (titlePart(data)) parts.push(escapeHtml(titleValue(data)));
    addNameYearAfterTitle(parts, author, system, yearValue(data));
    const editor = referenceAuthors(data, "editor");
    const bookTitle = clean(data.titulo_libro);
    if (bookTitle) {
      const editorText = editor ? `${escapeHtml(editor)}, editor. ` : "";
      parts.push(`In: ${editorText}${escapeHtml(bookTitle)}`);
    }
    if (clean(data.volumen)) parts.push(escapeHtml(`vol. ${clean(data.volumen)}`));
    if (clean(data.paginas)) parts.push(escapeHtml(`p. ${clean(data.paginas)}`));
    const pub = publication(data);
    if (pub) parts.push(system === "name-year" ? pub : `${pub}; ${escapeHtml(yearValue(data))}`);
    else if (system !== "name-year") parts.push(escapeHtml(yearValue(data)));
    return finish(parts, data);
  }

  function journalReference(data, system) {
    const author = referenceAuthors(data, "ARTICULO_REVISTA");
    const parts = [];
    if (author) parts.push(escapeHtml(author));
    const date = [yearValue(data), citedDate(data)].filter(Boolean).join(" ");
    addNameYearAfterAuthor(parts, author, system, date);
    if (titlePart(data)) parts.push(escapeHtml(titleValue(data)));
    addNameYearAfterTitle(parts, author, system, date);
    const journal = clean(data.nombre_journal);
    if (journal) parts.push(escapeHtml(journal));
    let volume = clean(data.volumen);
    if (clean(data.numero)) volume += `(${clean(data.numero)})`;
    const pages = clean(data.paginas);
    if (volume && pages) volume += `:${pages}`;
    else if (pages) volume = pages;
    if (system === "name-year") {
      if (volume) parts.push(escapeHtml(volume));
    } else {
      const publicationDate = [yearValue(data), citedDate(data)].filter(Boolean).join(" ");
      parts.push(escapeHtml(`${publicationDate}${volume ? `;${volume}` : ""}`));
    }
    return finish(parts, data);
  }

  function webReference(data, system) {
    const author = referenceAuthors(data, "PAGINA_WEB") || clean(data.autor_corp);
    const parts = [];
    if (author) parts.push(escapeHtml(author));
    addNameYearAfterAuthor(parts, author, system, yearValue(data));
    if (titlePart(data)) parts.push(escapeHtml(titleValue(data)));
    addNameYearAfterTitle(parts, author, system, yearValue(data));
    if (clean(data.nombre_sitio) && clean(data.nombre_sitio) !== titleValue(data)) {
      parts.push(escapeHtml(data.nombre_sitio));
    }
    const pub = publication(data);
    if (pub) parts.push(system === "name-year" ? pub : `${pub}; ${escapeHtml(yearValue(data))}`);
    else if (system !== "name-year") parts.push(escapeHtml(yearValue(data)));
    const accessed = citedDate(data);
    if (accessed) parts.push(escapeHtml(accessed));
    const link = clean(data.url) || doiOrUrl(data);
    const html = parts.filter(Boolean).join(". ").replace(/\s+/g, " ").trim();
    const result = [html, link ? escapeHtml(link) : ""].filter(Boolean).join(". ");
    const text = result.replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
    return { html: result, text };
  }

  function reportReference(data, system) {
    const author = referenceAuthors(data, "INFORME");
    const parts = [];
    if (author) parts.push(escapeHtml(author));
    addNameYearAfterAuthor(parts, author, system, yearValue(data));
    if (titlePart(data)) parts.push(escapeHtml(titleValue(data)));
    addNameYearAfterTitle(parts, author, system, yearValue(data));
    if (clean(data.tipo_informe)) parts.push(escapeHtml(data.tipo_informe));
    if (clean(data.institucion)) parts.push(escapeHtml(data.institucion));
    const pub = publication(data);
    if (pub) parts.push(system === "name-year" ? pub : `${pub}; ${escapeHtml(yearValue(data))}`);
    else if (system !== "name-year") parts.push(escapeHtml(yearValue(data)));
    if (clean(data.paginas)) parts.push(escapeHtml(`${clean(data.paginas)} p.`));
    return finish(parts, data);
  }

  function conferenceReference(data, system) {
    const author = referenceAuthors(data, "CONFERENCIA");
    const parts = [];
    if (author) parts.push(escapeHtml(author));
    addNameYearAfterAuthor(parts, author, system, yearValue(data));
    if (titlePart(data)) parts.push(escapeHtml(titleValue(data)));
    addNameYearAfterTitle(parts, author, system, yearValue(data));
    if (clean(data.nombre_conf)) parts.push(escapeHtml(data.nombre_conf));
    const pub = publication(data);
    if (pub) parts.push(system === "name-year" ? pub : `${pub}; ${escapeHtml(yearValue(data))}`);
    else if (system !== "name-year") parts.push(escapeHtml(yearValue(data)));
    if (clean(data.paginas)) parts.push(escapeHtml(`${clean(data.paginas)} p.`));
    return finish(parts, data);
  }

  function thesisReference(data, system) {
    const parts = [];
    const author = referenceAuthors(data, "TESIS");
    if (author) parts.push(escapeHtml(author));
    addNameYearAfterAuthor(parts, author, system, yearValue(data));
    if (titlePart(data)) parts.push(escapeHtml(titleValue(data)));
    addNameYearAfterTitle(parts, author, system, yearValue(data));
    if (clean(data.tipo_informe)) parts.push(escapeHtml(`[${clean(data.tipo_informe)}]`));
    const institution = [clean(data.ciudad), clean(data.institucion)].filter(Boolean).join(": ");
    if (institution) parts.push(system === "name-year" ? escapeHtml(institution) : `${escapeHtml(institution)}; ${escapeHtml(yearValue(data))}`);
    else if (system !== "name-year") parts.push(escapeHtml(yearValue(data)));
    if (clean(data.paginas)) parts.push(escapeHtml(`${clean(data.paginas)} p.`));
    return finish(parts, data);
  }

  function datasetReference(data, system) {
    const parts = [];
    const author = referenceAuthors(data, "BASE_DATOS");
    if (author) parts.push(escapeHtml(author));
    addNameYearAfterAuthor(parts, author, system, yearValue(data));
    if (titlePart(data)) parts.push(escapeHtml(titleValue(data)));
    addNameYearAfterTitle(parts, author, system, yearValue(data));
    if (clean(data.edicion)) parts.push(escapeHtml(`Version ${clean(data.edicion)}`));
    if (clean(data.nombre_sitio)) parts.push(escapeHtml(data.nombre_sitio));
    if (clean(data.editorial)) parts.push(system === "name-year" ? escapeHtml(data.editorial) : `${escapeHtml(data.editorial)}; ${escapeHtml(yearValue(data))}`);
    else if (system !== "name-year") parts.push(escapeHtml(yearValue(data)));
    return finish(parts, data);
  }

  function softwareReference(data, system) {
    const parts = [];
    const author = referenceAuthors(data, "SOFTWARE") || clean(data.autor_corp);
    if (author) parts.push(escapeHtml(author));
    addNameYearAfterAuthor(parts, author, system, yearValue(data));
    if (titlePart(data)) parts.push(escapeHtml(titleValue(data)));
    addNameYearAfterTitle(parts, author, system, yearValue(data));
    if (clean(data.edicion)) parts.push(escapeHtml(`Version ${clean(data.edicion)}`));
    if (clean(data.medio)) parts.push(escapeHtml(`[${clean(data.medio)}]`));
    if (clean(data.editorial)) parts.push(system === "name-year" ? escapeHtml(data.editorial) : `${escapeHtml(data.editorial)}; ${escapeHtml(yearValue(data))}`);
    else if (system !== "name-year") parts.push(escapeHtml(yearValue(data)));
    return finish(parts, data);
  }

  function patentReference(data, system) {
    const parts = [];
    const author = referenceAuthors(data, "PATENTE");
    if (author) parts.push(escapeHtml(author));
    addNameYearAfterAuthor(parts, author, system, yearValue(data));
    if (titlePart(data)) parts.push(escapeHtml(titleValue(data)));
    addNameYearAfterTitle(parts, author, system, yearValue(data));
    if (clean(data.pais)) parts.push(escapeHtml(data.pais));
    if (clean(data.num_patente)) parts.push(escapeHtml(`Patent ${clean(data.num_patente)}`));
    if (system !== "name-year") parts.push(escapeHtml(yearValue(data)));
    return finish(parts, data);
  }

  function audiovisualReference(data, system) {
    const parts = [];
    const author = referenceAuthors(data, "AUDIOVISUAL") || clean(data.autor_corp) || clean(data.productora);
    if (author) parts.push(escapeHtml(author));
    addNameYearAfterAuthor(parts, author, system, yearValue(data));
    if (titlePart(data)) parts.push(escapeHtml(titleValue(data)));
    addNameYearAfterTitle(parts, author, system, yearValue(data));
    if (clean(data.medio)) parts.push(escapeHtml(`[${clean(data.medio)}]`));
    if (clean(data.productora)) parts.push(escapeHtml(data.productora));
    if (system !== "name-year") parts.push(escapeHtml(yearValue(data)));
    return finish(parts, data);
  }

  function miscReference(data, system) {
    const parts = [];
    const author = referenceAuthors(data, "VARIOS") || clean(data.autor_corp);
    if (author) parts.push(escapeHtml(author));
    addNameYearAfterAuthor(parts, author, system, yearValue(data));
    if (titlePart(data)) parts.push(escapeHtml(titleValue(data)));
    addNameYearAfterTitle(parts, author, system, yearValue(data));
    if (clean(data.titulo_pub)) parts.push(escapeHtml(data.titulo_pub));
    if (clean(data.editorial)) parts.push(escapeHtml(data.editorial));
    if (system !== "name-year") parts.push(escapeHtml(yearValue(data)));
    return finish(parts, data);
  }

  function newspaperReference(data, system) {
    const parts = [];
    const author = referenceAuthors(data, "ARTICULO_PERIODICO");
    const date = [data.anio, data.mes, data.dia].map(clean).filter(Boolean).join(" ");
    if (author) parts.push(escapeHtml(author));
    addNameYearAfterAuthor(parts, author, system, date || yearValue(data));
    if (titlePart(data)) parts.push(escapeHtml(titleValue(data)));
    addNameYearAfterTitle(parts, author, system, date || yearValue(data));
    if (clean(data.titulo_periodico)) {
      const edition = clean(data.edicion);
      parts.push(`${escapeHtml(data.titulo_periodico)}${edition ? ` (${escapeHtml(edition)})` : ""}`);
    }
    if (system !== "name-year" && date) {
      const pages = clean(data.paginas);
      parts.push(`${escapeHtml(date)}${pages ? `;${escapeHtml(pages)}` : ""}`);
    } else if (system === "name-year" && clean(data.paginas)) {
      parts.push(escapeHtml(clean(data.paginas)));
    }
    return finish(parts, data);
  }

  function buildReference(data, docType, rule, citationOptions) {
    const system = citationOptions && citationOptions.system || "name-year";
    switch (docType) {
      case "LIBRO": return bookReference(data, system);
      case "CAPITULO": return chapterReference(data, system);
      case "ARTICULO_REVISTA": return journalReference(data, system);
      case "ARTICULO_PERIODICO": return newspaperReference(data, system);
      case "CONFERENCIA": return conferenceReference(data, system);
      case "TESIS": return thesisReference(data, system);
      case "INFORME": return reportReference(data, system);
      case "PAGINA_WEB": return webReference(data, system);
      case "BASE_DATOS": return datasetReference(data, system);
      case "SOFTWARE": return softwareReference(data, system);
      case "PATENTE": return patentReference(data, system);
      case "AUDIOVISUAL": return audiovisualReference(data, system);
      default: return miscReference(data, system);
    }

  }

  function superscriptNumber(number) {
    const digits = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹" };
    return String(number || 1).split("").map(digit => digits[digit] || digit).join("");
  }

  function buildCitations(data, docType, rule, citationOptions) {
    const options = citationOptions || {};
    const start = options.inicio || {};
    const end = options.final || {};
    const author = citationAuthor(data, docType);
    const title = titleValue(data);
    const year = yearValue(data);

    if (options.system === "citation-name" || options.system === "citation-sequence") {
      const number = superscriptNumber(options.citationNumber);
      return { inicio: number, final: number };
    }

    function format(suppress, narrative) {
      const label = suppress.author ? "" : author;
      const yearPart = suppress.year ? "" : year;
      const titlePart = suppress.author && !suppress.title ? title : "";
      const subject = label || (titlePart ? `"${titlePart}"` : "");
      if (narrative && subject) return yearPart ? `${subject} (${yearPart})` : subject;
      const inside = [subject, yearPart].filter(Boolean).join(" ");
      return inside ? `(${inside})` : "—";
    }

    return {
      inicio: format(start, true),
      final: format(end, false)
    };
  }

  C.Normas.CSE = { buildCitations, buildReference, parseLegacyAuthor };
})(window);
