(function (global) {
  const C = global.Citador = global.Citador || {};
  const S = C.State;
  const U = C.Utils;
  const $ = id => document.getElementById(id);

  function draftKey(normId, docType) {
    return `${normId}::${docType}`;
  }

  function currentTypeConfig() {
    if (!S.currentRule) return null;
    return S.currentRule.documentTypes.find(type => type.id === S.currentDocType) || null;
  }

  function collectData() {
    const draft = S.currentDraft || { fields: {}, authors: {} };
    return { ...draft.fields, _authors: U.clone(draft.authors || {}) };
  }

  function transferDraftToCurrentNorm(previousDraft) {
    const type = currentTypeConfig();
    if (!type || !previousDraft) return;
    const key = draftKey(S.currentNormId, type.id);
    if (!S.drafts[key]) S.drafts[key] = { fields: {}, authors: {} };
    const target = S.drafts[key];
    target.fields = target.fields || {};
    target.authors = target.authors || {};

    type.fields.forEach(field => {
      const sourceValue = U.clean(previousDraft.fields && previousDraft.fields[field.id]);
      if (sourceValue && !U.clean(target.fields[field.id])) {
        target.fields[field.id] = sourceValue;
      }
    });

    type.fields.filter(field => field.isAuthor).forEach(field => {
      const sourceList = previousDraft.authors && previousDraft.authors[field.id];
      if (Array.isArray(sourceList) && sourceList.length
        && (!Array.isArray(target.authors[field.id]) || !target.authors[field.id].length)) {
        target.authors[field.id] = U.clone(sourceList);
      }
    });

    if (!target.corporateAuthor && previousDraft.corporateAuthor) {
      target.corporateAuthor = true;
    }
    if (!target.personalAuthorData && previousDraft.personalAuthorData) {
      target.personalAuthorData = U.clone(previousDraft.personalAuthorData);
    }
  }

  function parseAuthorText(value) {
    return U.clean(value).split(/\s*;\s*/).filter(Boolean).map(entry => {
      return U.parsePersonText(entry);
    }).filter(Boolean);
  }

  function updateFieldHelp(field) {
    const help = $("help-text-box");
    if (!help || S.authorEditor) return;
    if (field.isAuthor) {
      help.textContent = `${field.label.replace(/^\*\s*/, "")}: escribe Nombre Apellido (2 palabras) o Nombre Segundo nombre Apellido paterno Apellido materno. También puedes usar «Apellido, Nombre». Separa varias personas con punto y coma. Pulsa «Editar» para revisar y ordenar.`;
    } else {
      help.textContent = `${field.label.replace(/^\*\s*/, "")}: escribe el dato aquí; la cita y la referencia se actualizan automáticamente en la vista previa.`;
    }
  }

  function hasMeaningfulData(data) {
    return Object.keys(data).some(key => {
      if (key === "_authors") {
        return Object.values(data._authors || {}).some(list => Array.isArray(list) && list.length > 0);
      }
      return U.clean(data[key]) !== "";
    });
  }

  function getBuild(data, docType, normId) {
    const rule = S.ruleCache[normId] || (S.currentRule && S.currentRule.id === normId ? S.currentRule : null);
    if (!rule) return null;
    try {
      const options = {
        ...S.citationOptions,
        system: normId === "CSE" ? S.cseSystem : S.turabianSystem
      };
      if (normId === "CSE" && options.system !== "name-year") {
        const cseSources = S.sources.filter(source => source.normId === "CSE");
        const editedSource = cseSources.find(source => source.id === S.editingSourceId);
        if (options.system === "citation-sequence") {
          options.citationNumber = editedSource
            ? cseSources.findIndex(source => source.id === editedSource.id) + 1
            : cseSources.length + 1;
        } else {
          const formatter = C.Normas && C.Normas.CSE;
          const references = cseSources.map(source => ({
            source,
            text: formatter.buildReference(source.data, source.docType, rule, options).text
          })).sort((a, b) => a.text.localeCompare(b.text, "es"));
          const candidate = formatter.buildReference(data, docType, rule, options).text;
          const position = editedSource
            ? references.findIndex(item => item.source.id === editedSource.id)
            : references.filter(item => item.text.localeCompare(candidate, "es") <= 0).length;
          options.citationNumber = (position < 0 ? references.length : position) + 1;
        }
      }
      return C.Engine.build(data, docType, rule, options);
    } catch (error) {
      return null;
    }
  }

  function loadFormatter(rule) {
    if (C.Normas && C.Normas[rule.id]) return Promise.resolve();
    const scriptPath = `js/normas/${rule.formatter || rule.id.toLowerCase()}.js?v=21`;
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = scriptPath;
      script.onload = () => {
        if (C.Normas && C.Normas[rule.id]) resolve();
        else reject(new Error(`El archivo ${scriptPath} no registró un generador para ${rule.id}.`));
      };
      script.onerror = () => reject(new Error(`No se pudo cargar ${scriptPath}.`));
      document.head.appendChild(script);
    });
  }

  function updateCitationSystemControls() {
    const isTurabian = S.currentNormId === "TURABIAN";
    const isCse = S.currentNormId === "CSE";
    const selector = $("turabian-system-select");
    $("turabian-system-group").hidden = !isTurabian;
    $("cse-system-group").hidden = !isCse;
    if (isTurabian) {
      selector.value = S.turabianSystem;
      $("preview-cita-inicio-label").textContent = S.turabianSystem === "notes-bibliography" ? "Nota completa" : "Cita narrativa";
      $("preview-cita-final-label").textContent = S.turabianSystem === "notes-bibliography" ? "Nota abreviada" : "Cita parentética";
      $("preview-referencia-label").textContent = S.turabianSystem === "notes-bibliography" ? "Entrada bibliográfica" : "Referencia";
    } else if (isCse) {
      $("cse-system-select").value = S.cseSystem;
      const isNameYear = S.cseSystem === "name-year";
      $("preview-cita-inicio-label").textContent = isNameYear ? "Cita narrativa" : "Cita en el texto";
      $("preview-cita-final-label").textContent = isNameYear ? "Cita parentética" : "Cita en el texto";
      $("preview-referencia-label").textContent = "Referencia CSE";
    } else if (S.currentNormId === "AAA") {
      $("preview-cita-inicio-label").textContent = "Cita narrativa";
      $("preview-cita-final-label").textContent = "Cita parentética";
      $("preview-referencia-label").textContent = "Referencia AAA";
    } else if (S.currentNormId === "MLA") {
      $("preview-cita-inicio-label").textContent = "Cita narrativa";
      $("preview-cita-final-label").textContent = "Cita parentética";
      $("preview-referencia-label").textContent = "Obras citadas";
    } else {
      $("preview-cita-inicio-label").textContent = "Cita narrativa";
      $("preview-cita-final-label").textContent = "Cita parentética";
      $("preview-referencia-label").textContent = "Referencia";
    }
    updateCitationPresentation();
  }

  function updateCitationPresentation() {
    const isNumericCse = S.currentNormId === "CSE" && S.cseSystem !== "name-year";
    const supportedOptions = isNumericCse
      ? new Set()
      : S.currentNormId === "MLA"
        ? new Set(["author", "title"])
        : new Set(["author", "year", "title"]);
    const endCard = document.querySelector('[data-citation-preview="final"]');
    endCard.hidden = isNumericCse;
    document.querySelector(".preview-grid").classList.toggle("single-citation", isNumericCse);

    document.querySelectorAll("[data-citation-option]").forEach(input => {
      input.closest("label").hidden = !supportedOptions.has(input.dataset.suppress);
    });
    document.querySelectorAll("[data-edit-citation]").forEach(button => {
      const type = button.dataset.editCitation;
      const panel = document.querySelector(`[data-citation-options="${type}"]`);
      button.hidden = isNumericCse;
      button.textContent = "Editar";
      button.setAttribute("aria-expanded", "false");
      if (panel) panel.hidden = true;
    });
    ["inicio", "final"].forEach(type => {
      const card = document.querySelector(`[data-citation-preview="${type}"]`);
      const label = card.querySelector(".preview-label").textContent.toLocaleLowerCase("es");
      card.querySelector(`[data-copy="preview-cita-${type}"]`)
        .setAttribute("aria-label", `Copiar ${label}`);
    });
  }

  async function loadNormRule(normId) {
    const upperId = String(normId).toUpperCase();
    const configFile = ["AAA", "MLA"].includes(upperId) ? `${upperId}.json` : `${String(normId).toLowerCase()}.json`;
    const response = await fetch(`normas/${configFile}`, { cache: "no-store" });
    if (!response.ok) throw new Error(`No se pudo leer normas/${configFile}.`);
    const rule = await response.json();
    if (!rule || !rule.id || !Array.isArray(rule.documentTypes)) throw new Error("El archivo de norma tiene una estructura incompleta.");
    await loadFormatter(rule);
    return rule;
  }

  async function ensureNormLoaded(normId) {
    if (S.ruleCache[normId]) return;
    const rule = await loadNormRule(normId);
    S.ruleCache[rule.id] = rule;
  }

  async function loadNorm(normId) {
    U.showStatus("");
    try {
      const previousDraft = S.currentDraft
        ? U.clone(S.currentDraft)
        : { fields: {}, authors: {} };
      const rule = await loadNormRule(normId);
      if (S.authorEditor) C.AuthorEditor.cancel();
      S.currentRule = rule;
      S.currentNormId = rule.id;
      S.ruleCache[rule.id] = rule;
      populateDocTypes();
      transferDraftToCurrentNorm(previousDraft);
      updateCitationSystemControls();
      renderForm();
      renderAdminList();
      return true;
    } catch (error) {
      $("norma-select").value = S.currentNormId || "APA7";
      U.showStatus(`${error.message} Abre el proyecto mediante iniciar_windows.bat o iniciar_linux_mac.sh. No necesitas conexión a Internet.`);
      U.showToast("No se pudo cargar la norma.");
      return false;
    }

  }

  function populateDocTypes() {
    const select = $("doc-type-select");
    const previous = S.currentDocType;
    select.replaceChildren();
    S.currentRule.documentTypes.forEach(type => {
      const option = document.createElement("option");
      option.value = type.id;
      option.textContent = type.label || type.id;
      select.appendChild(option);
    });
    const hasPrevious = S.currentRule.documentTypes.some(type => type.id === previous);
    S.currentDocType = hasPrevious ? previous : (S.currentRule.documentTypes[0] && S.currentRule.documentTypes[0].id);
    if (S.currentDocType) select.value = S.currentDocType;
  }

  function renderForm() {
    const type = currentTypeConfig();
    const container = $("dynamic-form-container");
    container.replaceChildren();
    if (!type) {
      container.innerHTML = '<p class="empty-state">No hay campos configurados para este tipo.</p>';
      return;
    }
    const key = draftKey(S.currentNormId, type.id);
    if (!S.drafts[key]) S.drafts[key] = { fields: {}, authors: {} };
    S.currentDraft = S.drafts[key];

    function primaryPersonAuthorField(typeConfig) {
      return typeConfig.fields.find(field => field.isAuthor && field.id !== "editor"
        && field.id !== "traductor" && field.id !== "director")
        || typeConfig.fields.find(field => field.isAuthor)
        || null;
    }

    function applyCorporateAuthorMode(typeConfig, checked) {
      const primary = primaryPersonAuthorField(typeConfig);
      S.currentDraft.corporateAuthor = Boolean(checked);

      if (checked && primary) {
        if (!S.currentDraft.personalAuthorData) {
          S.currentDraft.personalAuthorData = {
            fields: U.clone(S.currentDraft.fields[primary.id] || ""),
            authors: U.clone(S.currentDraft.authors[primary.id] || [])
          };
        }
        S.currentDraft.fields[primary.id] = "";
        S.currentDraft.authors[primary.id] = [];
      } else if (!checked && primary && S.currentDraft.personalAuthorData) {
        S.currentDraft.fields[primary.id] = S.currentDraft.personalAuthorData.fields;
        S.currentDraft.authors[primary.id] = U.clone(S.currentDraft.personalAuthorData.authors);
      }

      if (primary) {
        const personInput = $(`field-${primary.id}`);
        if (personInput) {
          personInput.disabled = Boolean(checked);
          personInput.value = checked
            ? ""
            : (S.currentDraft.fields[primary.id] || "");
        }
        const personRow = personInput && personInput.closest(".field-row");
        if (personRow) {
          personRow.classList.toggle("field-disabled", Boolean(checked));
          personRow.querySelectorAll("button").forEach(button => {
            button.disabled = Boolean(checked);
          });
        }
      }

      const corporateInput = $("field-autor_corp");
      if (corporateInput) corporateInput.disabled = !checked;
      updatePreviews();
    }

    type.fields.forEach(field => {
      const row = document.createElement("div");
      row.className = "field-row";

      const label = document.createElement("label");
      label.className = "field-label";
      label.htmlFor = `field-${field.id}`;
      label.textContent = field.label;

      const control = document.createElement("div");
      control.className = "field-control";

      const input = document.createElement("input");
      input.type = field.type === "url" ? "url" : "text";
      input.id = `field-${field.id}`;
      input.name = field.id;
      input.autocomplete = "off";
      input.value = S.currentDraft.fields[field.id] || "";
      input.addEventListener("focus", () => updateFieldHelp(field));
      if (field.isAuthor) {
        input.placeholder = "Ej. Juan Pérez; separa varias personas con punto y coma";
        input.addEventListener("input", () => {
          S.currentDraft.fields[field.id] = input.value;
          const people = parseAuthorText(input.value);
          S.currentDraft.authors[field.id] = people;
          if (S.authorEditor && S.authorEditor.fieldId === field.id) {
            C.AuthorEditor.syncDirectInput(people);
          }
          updatePreviews();
        });
      } else {
        input.placeholder = field.recommended ? "Dato recomendado; puedes dejarlo vacío" : "";
        input.addEventListener("input", () => {
          S.currentDraft.fields[field.id] = input.value;
          if (field.id === "autor_corp" && U.clean(input.value)) {
            const corporateToggle = $("corporate-author-toggle");
            if (corporateToggle && !corporateToggle.checked) {
              corporateToggle.checked = true;
              applyCorporateAuthorMode(type, true);
            }
          }
          updatePreviews();
        });
      }

      if (field.id === "autor_corp") {
        const corporateToggle = document.createElement("label");
        corporateToggle.className = "corporate-author-toggle";
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.id = "corporate-author-toggle";
        checkbox.checked = Boolean(S.currentDraft.corporateAuthor)
          || Boolean(U.clean(S.currentDraft.fields.autor_corp));
        const toggleText = document.createElement("span");
        toggleText.textContent = "Usar como autor";
        corporateToggle.append(checkbox, toggleText);
        checkbox.addEventListener("change", () => applyCorporateAuthorMode(type, checkbox.checked));
        control.append(corporateToggle, input);
      } else {
        control.appendChild(input);
      }

      if (field.isAuthor) {
        const edit = document.createElement("button");
        edit.type = "button";
        edit.className = "field-edit-button";
        edit.textContent = "Editar";
        edit.addEventListener("click", () => C.AuthorEditor.open(field.id, field.label));
        control.appendChild(edit);
        if (!Array.isArray(S.currentDraft.authors[field.id])) S.currentDraft.authors[field.id] = [];
        if (!S.currentDraft.authors[field.id].length && S.currentDraft.fields[field.id]) {
          S.currentDraft.authors[field.id] = parseAuthorText(S.currentDraft.fields[field.id]);
        }
        if (!S.currentDraft.fields[field.id] && S.currentDraft.authors[field.id].length) {
          S.currentDraft.fields[field.id] = S.currentDraft.authors[field.id].map(U.authorStorage).filter(Boolean).join("; ");
          input.value = S.currentDraft.fields[field.id];
        }
      }

      row.addEventListener("click", () => updateFieldHelp(field));
      row.append(label, control);
      container.appendChild(row);
    });
    if (type.fields.some(field => field.id === "autor_corp")) {
      const corporateToggle = $("corporate-author-toggle");
      if (corporateToggle) applyCorporateAuthorMode(type, corporateToggle.checked);
    }
    updatePreviews();
  }

  function updatePreviews() {
    const data = collectData();
    if (!hasMeaningfulData(data)) {
      $("preview-cita-inicio").textContent = "—";
      $("preview-cita-final").textContent = "—";
      $("preview-referencia").textContent = "—";
      return;
    }
    const result = getBuild(data, S.currentDocType, S.currentNormId);
    if (!result) {
      $("preview-cita-inicio").textContent = "—";
      $("preview-cita-final").textContent = "—";
      $("preview-referencia").textContent = "—";
      U.showStatus("No se pudo generar la vista previa con los datos actuales.");
      return;
    }
    U.showStatus("");
    $("preview-cita-inicio").textContent = result.citations.inicio;
    $("preview-cita-final").textContent = result.citations.final;
    $("preview-referencia").innerHTML = result.reference.html || "—";
  }

  function saveCurrentSource() {
    const data = collectData();
    if (!hasMeaningfulData(data)) {
      U.showToast("Introduce al menos un dato de la fuente. Los campos con * no son obligatorios.");
      return;
    }
    const result = getBuild(data, S.currentDocType, S.currentNormId);
    if (!result) {
      U.showToast("No se pudo generar la referencia para esta norma.");
      return;
    }
    const existingIndex = S.editingSourceId
      ? S.sources.findIndex(source => source.id === S.editingSourceId)
      : -1;
    const source = {
      id: existingIndex >= 0 ? S.sources[existingIndex].id : U.makeId(),
      normId: S.currentNormId,
      docType: S.currentDocType,
      data,
      selected: existingIndex >= 0 ? S.sources[existingIndex].selected : true,
      createdAt: existingIndex >= 0 ? S.sources[existingIndex].createdAt : new Date().toISOString()
    };
    if (existingIndex >= 0) S.sources[existingIndex] = source;
    else S.sources.push(source);
    C.Sessions.saveLocal(S.sources);
    updateSessionCounter();
    renderAdminList();
    const key = draftKey(S.currentNormId, S.currentDocType);
    delete S.drafts[key];
    S.currentDraft = { fields: {}, authors: {} };
    S.editingSourceId = null;
    $("save-source").textContent = "＋ Agregar fuente";
    $("cancel-edit-source").hidden = true;
    renderForm();
    U.showToast(existingIndex >= 0
      ? "Fuente actualizada correctamente."
      : "Fuente agregada. El formulario se limpió.");
  }

  function referenceForSource(source) {
    const result = getBuild(source.data, source.docType, source.normId);
    return result ? result.reference : { html: U.escapeHtml(source.data.titulo || "Referencia no disponible"), text: source.data.titulo || "" };
  }

  function sourceTypeLabel(source) {
    const rule = S.ruleCache[source.normId];
    const type = rule && rule.documentTypes.find(item => item.id === source.docType);
    return type ? type.label : source.docType;
  }

  async function editSource(sourceId) {
    const source = S.sources.find(item => item.id === sourceId);
    if (!source) {
      U.showToast("La fuente ya no existe.");
      return;
    }
    if (S.authorEditor) C.AuthorEditor.cancel();
    const loaded = await loadNorm(source.normId);
    if (!loaded) return;
    $("norma-select").value = S.currentNormId;
    S.editingSourceId = source.id;
    S.currentDocType = source.docType;
    $("doc-type-select").value = source.docType;
    renderForm();

    const key = draftKey(source.normId, source.docType);
    const fields = {};
    const authors = U.clone(source.data._authors || {});
    Object.keys(source.data).forEach(fieldId => {
      if (fieldId !== "_authors") fields[fieldId] = source.data[fieldId];
    });
    S.drafts[key] = { fields, authors, corporateAuthor: Boolean(U.clean(source.data.autor_corp)) };
    S.currentDraft = S.drafts[key];
    renderForm();
    $("save-source").textContent = "Guardar cambios";
    $("cancel-edit-source").hidden = false;
    switchTab("citador");
    U.showToast("Fuente cargada para edición.");
  }

  function cancelEditSource() {
    S.editingSourceId = null;
    const key = draftKey(S.currentNormId, S.currentDocType);
    delete S.drafts[key];
    S.currentDraft = { fields: {}, authors: {} };
    $("save-source").textContent = "＋ Agregar fuente";
    $("cancel-edit-source").hidden = true;
    renderForm();
    U.showToast("Edición cancelada.");
  }

  function normLabel(normId) {
    const option = Array.from($("norma-select").options).find(item => item.value === normId);
    return option ? option.textContent : (S.ruleCache[normId] && S.ruleCache[normId].name) || normId;
  }

  function adminNormId() {
    return $("admin-norm-select").value || S.currentNormId;
  }

  function updateAdminNormOptions() {
    const select = $("admin-norm-select");
    const previous = select.value;
    const normIds = [...new Set([S.currentNormId, ...S.sources.map(source => source.normId)])].filter(Boolean);
    select.replaceChildren();
    normIds.forEach(normId => {
      const option = document.createElement("option");
      option.value = normId;
      option.textContent = normLabel(normId);
      select.appendChild(option);
    });
    select.value = normIds.includes(previous) ? previous : S.currentNormId;
  }

  function updateSelectionSummary() {
    const normId = adminNormId();
    const normSources = S.sources.filter(source => source.normId === normId);
    const selected = normSources.filter(source => source.selected).length;
    $("selected-count").textContent = `${selected} seleccionadas en esta norma`;
    const master = $("select-all-checkbox");
    master.checked = normSources.length > 0 && selected === normSources.length;
    master.indeterminate = selected > 0 && selected < normSources.length;
  }

  function outputModeForNorm(normId) {
    const referenceListTitle = S.ruleCache[normId] && S.ruleCache[normId].referenceListTitle;
    if (normId === "MLA") return { type: "citados", label: referenceListTitle || "Obras citadas" };
    if (normId === "AAA") return { type: "referencias", label: referenceListTitle || "Referencias citadas" };
    if (normId === "TURABIAN" && S.turabianSystem === "notes-bibliography") {
      return { type: "bibliografia", label: "Bibliografía" };
    }
    return { type: "referencias", label: "Referencias" };
  }

  function updateOutputActions() {
    const mode = outputModeForNorm(adminNormId());
    document.querySelectorAll("[data-generate]").forEach(button => {
      const visible = button.dataset.generate === mode.type;
      button.hidden = !visible;
      if (visible) button.textContent = mode.label;
    });
  }

  function renderAdminList() {
    const container = $("sources-list-container");
    if (!container) return;
    updateAdminNormOptions();
    updateOutputActions();
    container.replaceChildren();
    const normId = adminNormId();
    const query = U.clean($("search-input").value).toLocaleLowerCase("es");
    const normSources = S.sources.filter(source => source.normId === normId);
    const filtered = normSources.filter(source => {
      const text = `${sourceTypeLabel(source)} ${U.dataToSearchText(source.data)} ${referenceForSource(source).text}`.toLocaleLowerCase("es");
      return text.includes(query);
    });

    if (!filtered.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = !normSources.length
        ? `Todavía no hay fuentes guardadas con la norma ${normLabel(normId)}.`
        : "No hay fuentes que coincidan con la búsqueda.";
      container.appendChild(empty);
    } else {
      filtered.forEach(source => {
        const item = document.createElement("div");
        item.className = "source-item";

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.checked = source.selected;
        checkbox.setAttribute("aria-label", `Incluir ${sourceTypeLabel(source)} en el listado`);
        checkbox.addEventListener("change", () => {
          source.selected = checkbox.checked;
          C.Sessions.saveLocal(S.sources);
          updateSelectionSummary();
        });

        const content = document.createElement("div");
        content.className = "source-content";
        const type = document.createElement("span");
        type.className = "source-type";
        type.textContent = `[${sourceTypeLabel(source)}]`;
        const reference = document.createElement("span");
        reference.innerHTML = referenceForSource(source).html;
        content.append(type, reference);

        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "delete-source";
        remove.textContent = "Borrar";
        remove.setAttribute("aria-label", "Borrar fuente");
        remove.addEventListener("click", () => deleteSource(source.id));
        const actions = document.createElement("div");
        actions.className = "source-actions";
        const edit = document.createElement("button");
        edit.type = "button";
        edit.className = "edit-source";
        edit.textContent = "Editar";
        edit.setAttribute("aria-label", "Editar fuente");
        edit.addEventListener("click", () => editSource(source.id));
        actions.append(edit, remove);

        item.append(checkbox, content, actions);
        container.appendChild(item);
      });
    }
    updateSelectionSummary();
  }

  function updateSessionCounter() {
    $("session-count").textContent = String(S.sources.length);
  }

  function toggleSelectAll() {
    const checked = $("select-all-checkbox").checked;
    const normId = adminNormId();
    S.sources.forEach(source => {
      if (source.normId === normId) source.selected = checked;
    });
    C.Sessions.saveLocal(S.sources);
    renderAdminList();
  }

  function deleteSource(id) {
    S.sources = S.sources.filter(source => source.id !== id);
    C.Sessions.saveLocal(S.sources);
    updateSessionCounter();
    renderAdminList();
    U.showToast("Fuente eliminada.");
  }

  function clearGeneratedOutput() {
    $("output-title").textContent = "Listado generado";
    const output = $("bibliography-output");
    output.replaceChildren();
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = `Genera ${outputModeForNorm(adminNormId()).label} con las fuentes seleccionadas de ${normLabel(adminNormId())}.`;
    output.appendChild(empty);
  }

  function generateFinalOutput(type) {
    const normId = adminNormId();
    const normSources = S.sources.filter(source => source.normId === normId);
    const mode = outputModeForNorm(normId);
    if (type !== mode.type) {
      U.showToast(`Esta norma utiliza la lista «${mode.label}».`);
      return;
    }
    const title = mode.label;
    const selected = normSources.filter(source => source.selected);
    if (selected.some(source => source.normId !== normId)) {
      U.showToast("El listado solo puede incluir fuentes de una misma norma.");
      return;
    }
    $("output-title").textContent = title;
    const output = $("bibliography-output");
    output.replaceChildren();
    if (!selected.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "No hay fuentes disponibles para generar este listado.";
      output.appendChild(empty);
      return;
    }
    const cseNumericList = S.cseSystem !== "name-year" && normId === "CSE";
    const cseRanks = new Map();
    if (cseNumericList) {
      const orderedSources = normSources;
      if (S.cseSystem === "citation-name") {
        orderedSources.sort((a, b) => referenceForSource(a).text.localeCompare(referenceForSource(b).text, "es"));
      }
      orderedSources.forEach((source, index) => cseRanks.set(source.id, index + 1));
    }
    if (cseNumericList && S.cseSystem === "citation-sequence") {
      selected.sort((a, b) => S.sources.indexOf(a) - S.sources.indexOf(b));
    } else {
      selected.sort((a, b) => referenceForSource(a).text.localeCompare(referenceForSource(b).text, "es"));
    }
    selected.forEach((source, index) => {
      const entry = document.createElement("div");
      entry.className = "hanging-indent";
      const rank = cseNumericList ? cseRanks.get(source.id) || index + 1 : null;
      entry.innerHTML = `${rank ? `${rank}. ` : ""}${referenceForSource(source).html}`;
      output.appendChild(entry);
    });
    U.showToast(`${title} generada.`);
  }

  function switchTab(tab) {
    const isCitador = tab === "citador";
    $("view-citador").classList.toggle("hidden", !isCitador);
    $("view-admin").classList.toggle("hidden", isCitador);
    $("tab-citador").classList.toggle("active", isCitador);
    $("tab-admin").classList.toggle("active", !isCitador);
    if (isCitador) {
      $("tab-citador").setAttribute("aria-selected", "true");
      $("tab-admin").setAttribute("aria-selected", "false");
    } else {
      $("tab-citador").setAttribute("aria-selected", "false");
      $("tab-admin").setAttribute("aria-selected", "true");
    }
    if (!isCitador) {
      const previousNormId = adminNormId();
      updateAdminNormOptions();
      if (Array.from($("admin-norm-select").options).some(option => option.value === S.currentNormId)) {
        $("admin-norm-select").value = S.currentNormId;
      }
      if (previousNormId !== adminNormId()) clearGeneratedOutput();
      renderAdminList();
    }
  }

  async function copyElement(id) {
    const element = $(id);
    if (id === "bibliography-output" && !element.querySelector(".hanging-indent")) {
      U.showToast("No hay un listado generado para copiar.");
      return;
    }
    const text = (element.innerText || element.textContent || "").trim();
    if (!text || text === "—") {
      U.showToast("No hay contenido para copiar.");
      return;
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const helper = document.createElement("textarea");
        helper.value = text;
        helper.style.position = "fixed";
        helper.style.opacity = "0";
        document.body.appendChild(helper);
        helper.select();
        document.execCommand("copy");
        helper.remove();
      }
      U.showToast("Copiado al portapapeles.");
    } catch (error) {
      U.showToast("No se pudo copiar automáticamente.");
    }
  }

  function bindEvents() {
    $("tab-citador").addEventListener("click", () => switchTab("citador"));
    $("tab-admin").addEventListener("click", () => switchTab("admin"));
    $("doc-type-select").addEventListener("change", () => {
      if (S.authorEditor) C.AuthorEditor.cancel();
      S.currentDocType = $("doc-type-select").value;
      renderForm();
    });
    $("norma-select").addEventListener("change", () => loadNorm($("norma-select").value));
    $("turabian-system-select").addEventListener("change", () => {
      S.turabianSystem = $("turabian-system-select").value;
      updateCitationSystemControls();
      updatePreviews();
      renderAdminList();
      if (adminNormId() === "TURABIAN") clearGeneratedOutput();
    });
    $("cse-system-select").addEventListener("change", () => {
      S.cseSystem = $("cse-system-select").value;
      updateCitationSystemControls();
      updatePreviews();
      renderAdminList();
      if (adminNormId() === "CSE") clearGeneratedOutput();
    });
    $("save-source").addEventListener("click", saveCurrentSource);
    $("cancel-edit-source").addEventListener("click", cancelEditSource);
    $("search-input").addEventListener("input", renderAdminList);
    $("select-all-checkbox").addEventListener("change", toggleSelectAll);
    $("admin-norm-select").addEventListener("change", async () => {
      clearGeneratedOutput();
      updateSelectionSummary();
      U.showStatus("");
      try {
        await ensureNormLoaded(adminNormId());
      } catch (error) {
        U.showStatus(`${error.message} No se pudo cargar la norma para mostrar sus fuentes.`);
        U.showToast("No se pudo cargar la norma.");
      }
      renderAdminList();
    });
    document.querySelectorAll("[data-copy]").forEach(button => {
      button.addEventListener("click", () => copyElement(button.dataset.copy));
    });
    document.querySelectorAll("[data-edit-citation]").forEach(button => {
      button.addEventListener("click", () => {
        const type = button.dataset.editCitation;
        const panel = document.querySelector(`[data-citation-options="${type}"]`);
        if (!panel) return;
        panel.hidden = !panel.hidden;
        button.setAttribute("aria-expanded", String(!panel.hidden));
        button.textContent = panel.hidden ? "Editar" : "Cerrar";
      });
    });
    document.querySelectorAll("[data-citation-option]").forEach(checkbox => {
      const type = checkbox.dataset.citationOption;
      const field = checkbox.dataset.suppress;
      checkbox.checked = Boolean(S.citationOptions[type] && S.citationOptions[type][field]);
      checkbox.addEventListener("change", () => {
        S.citationOptions[type][field] = checkbox.checked;
        updatePreviews();
      });
    });
    document.querySelectorAll("[data-generate]").forEach(button => {
      button.addEventListener("click", () => generateFinalOutput(button.dataset.generate));
    });
    $("copy-output").addEventListener("click", () => copyElement("bibliography-output"));
    $("export-session").addEventListener("click", () => C.Sessions.exportSession(S.sources));
    $("import-file").addEventListener("change", async event => {
      const file = event.target.files && event.target.files[0];
      if (!file) return;
      try {
        const imported = await C.Sessions.importSession(file);
        if (!global.confirm(`Se combinarán ${imported.length} fuentes con la sesión actual. Los registros existentes con el mismo identificador se actualizarán. ¿Continuar?`)) return;
        const byId = new Map(S.sources.map(source => [source.id, source]));
        imported.forEach(source => byId.set(source.id, source));
        S.sources = [...byId.values()];
        C.Sessions.saveLocal(S.sources);
        updateSessionCounter();
        renderAdminList();
        U.showToast("Sesión cargada correctamente.");
      } catch (error) {
        U.showToast(error.message || "No se pudo cargar el archivo.");
      } finally {
        event.target.value = "";
      }
    });
  }

  async function init() {
    bindEvents();
    C.AuthorEditor.bind();
    S.sources = C.Sessions.loadLocal();
    updateSessionCounter();
    await loadNorm($("norma-select").value || "APA7");
    renderAdminList();
  }

  C.App = { init, updatePreviews, renderAdminList, loadNorm, switchTab };
  document.addEventListener("DOMContentLoaded", init);
})(window);
