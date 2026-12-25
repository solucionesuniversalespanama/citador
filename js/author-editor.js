(function (global) {
  const C = global.Citador = global.Citador || {};
  const S = C.State;
  const U = C.Utils;
  const $ = id => document.getElementById(id);

  function clearInputs() {
    ["author-fn", "author-mn", "author-ln1", "author-ln2"].forEach(id => {
      const input = $(id);
      if (input) input.value = "";
    });
  }

  function readInputs() {
    return {
      fn: U.clean($("author-fn").value),
      mn: U.clean($("author-mn").value),
      ln1: U.clean($("author-ln1").value),
      ln2: U.clean($("author-ln2").value)
    };
  }

  function selectedIndex() {
    const value = $("author-list-box").value;
    return value === "" ? -1 : Number(value);
  }

  function renderList(keepIndex) {
    const box = $("author-list-box");
    box.replaceChildren();
    const editor = S.authorEditor;
    if (!editor) return;
    editor.working.forEach((author, index) => {
      const option = document.createElement("option");
      option.value = String(index);
      option.textContent = `${index + 1}. ${U.authorStorage(author) || U.authorDisplay(author) || "Nombre sin completar"}`;
      box.appendChild(option);
    });
    if (keepIndex != null && keepIndex >= 0 && keepIndex < box.options.length) {
      box.value = String(keepIndex);
    }
  }

  function open(fieldId, label) {
    const draft = S.currentDraft || { fields: {}, authors: {} };
    const people = Array.isArray(draft.authors[fieldId]) ? U.clone(draft.authors[fieldId]) : [];
    $("author-editor-controls").disabled = false;
    S.authorEditor = {
      fieldId,
      label: String(label || fieldId).replace(/^\*\s*/, ""),
      working: people,
      editingIndex: null
    };
    $("author-panel-title").textContent = `Editar ${S.authorEditor.label.toLocaleLowerCase("es")}`;
    $("author-field-description").textContent = "Agrega nombres y ordénalos como deben aparecer en la referencia.";
    $("help-text-box").textContent = `Editando: ${S.authorEditor.label}. Pulsa «Aceptar» para aplicar los cambios al formulario o «Cancelar» para descartarlos.`;
    clearInputs();
    $("author-add-update").textContent = "Agregar";
    renderList();
  }

  function restore(savedEditor) {
    const controls = $("author-editor-controls");
    const fieldInput = savedEditor && document.getElementById(`field-${savedEditor.fieldId}`);
    if (fieldInput && fieldInput.disabled) {
      closeEditor();
      return;
    }
    if (!savedEditor) {
      closeEditor();
      return;
    }
    S.authorEditor = U.clone(savedEditor);
    controls.disabled = false;
    $("author-panel-title").textContent = `Editar ${S.authorEditor.label.toLocaleLowerCase("es")}`;
    $("author-field-description").textContent = "Agrega nombres y ordénalos como deben aparecer en la referencia.";
    $("help-text-box").textContent = `Editando: ${S.authorEditor.label}. Pulsa «Aceptar» para aplicar los cambios al formulario o «Cancelar» para descartarlos.`;
    const inputs = S.authorEditor.inputs || {};
    $("author-fn").value = inputs.fn || "";
    $("author-mn").value = inputs.mn || "";
    $("author-ln1").value = inputs.ln1 || "";
    $("author-ln2").value = inputs.ln2 || "";
    $("author-add-update").textContent = S.authorEditor.editingIndex == null ? "Agregar" : "Guardar cambios";
    renderList(S.authorEditor.editingIndex);
  }

  function syncDirectInput(people) {
    const editor = S.authorEditor;
    if (!editor) return;
    editor.working = U.clone(people);
    editor.editingIndex = null;
    clearInputs();
    $("author-add-update").textContent = "Agregar";
    renderList();
  }

  function closeEditor(helpText) {
    S.authorEditor = null;
    $("author-editor-controls").disabled = true;
    clearInputs();
    renderList();
    $("author-panel-title").textContent = "Editar nombres";
    $("author-field-description").textContent = "Pulsa «Editar» en un campo de autor para activar este panel.";
    $("help-text-box").textContent = helpText
      || "Puedes escribir nombres directamente en su campo; pulsa «Editar» para organizarlos.";
    $("author-add-update").textContent = "Agregar";
  }

  function closeForField(fieldId) {
    if (S.authorEditor && S.authorEditor.fieldId === fieldId) closeEditor();
  }

  function addOrUpdate() {
    const editor = S.authorEditor;
    if (!editor) {
      U.showToast("Selecciona primero un campo de autor.");
      return;
    }
    const author = readInputs();
    if (!author.fn && !author.mn && !author.ln1 && !author.ln2) {
      U.showToast("Escribe al menos un nombre o apellido.");
      return;
    }
    if (editor.editingIndex != null) {
      editor.working[editor.editingIndex] = author;
      const index = editor.editingIndex;
      editor.editingIndex = null;
      renderList(index);
      $("author-add-update").textContent = "Agregar";
      U.showToast("Nombre actualizado en la lista.");
    } else {
      editor.working.push(author);
      renderList(editor.working.length - 1);
      U.showToast("Nombre agregado a la lista.");
    }
    clearInputs();
  }

  function loadForEdit() {
    const editor = S.authorEditor;
    const index = selectedIndex();
    if (!editor || index < 0 || !editor.working[index]) {
      U.showToast("Selecciona un nombre de la lista.");
      return;
    }
    const author = editor.working[index];
    $("author-fn").value = author.fn || "";
    $("author-mn").value = author.mn || "";
    $("author-ln1").value = author.ln1 || "";
    $("author-ln2").value = author.ln2 || "";
    editor.editingIndex = index;
    $("author-add-update").textContent = "Guardar cambios";
  }

  function move(direction) {
    const editor = S.authorEditor;
    const index = selectedIndex();
    if (!editor || index < 0) return;
    const next = direction === "up" ? index - 1 : index + 1;
    if (next < 0 || next >= editor.working.length) return;
    [editor.working[index], editor.working[next]] = [editor.working[next], editor.working[index]];
    renderList(next);
  }

  function removeSelected() {
    const editor = S.authorEditor;
    const index = selectedIndex();
    if (!editor || index < 0) {
      U.showToast("Selecciona un nombre para borrar.");
      return;
    }
    editor.working.splice(index, 1);
    editor.editingIndex = null;
    renderList(Math.min(index, editor.working.length - 1));
    clearInputs();
    $("author-add-update").textContent = "Agregar";
  }

  function accept() {
    const editor = S.authorEditor;
    if (!editor) {
      U.showToast("No hay un campo de autor en edición.");
      return;
    }
    const pending = readInputs();
    const people = U.clone(editor.working);
    if ([pending.fn, pending.mn, pending.ln1, pending.ln2].some(Boolean)) {
      if (editor.editingIndex != null && people[editor.editingIndex]) {
        people[editor.editingIndex] = pending;
      } else {
        people.push(pending);
      }
    }
    const fieldId = editor.fieldId;
    S.currentDraft.authors[fieldId] = people;
    S.currentDraft.fields[fieldId] = people.map(U.authorStorage).filter(Boolean).join("; ");
    const input = document.getElementById(`field-${fieldId}`);
    if (input) input.value = S.currentDraft.fields[fieldId];
    closeEditor();
    if (C.App) C.App.updatePreviews();
    U.showToast("Nombres aplicados al formulario.");
  }

  function cancel() {
    if (!S.authorEditor) return;
    closeEditor("Se cancelaron los cambios hechos en el panel. El texto escrito directamente en el campo se conserva.");
    U.showToast("Edición cancelada.");
  }

  function bind() {
    $("author-add-update").addEventListener("click", addOrUpdate);
    $("author-move-up").addEventListener("click", () => move("up"));
    $("author-move-down").addEventListener("click", () => move("down"));
    $("author-delete").addEventListener("click", removeSelected);
    $("author-edit").addEventListener("click", loadForEdit);
    $("author-accept").addEventListener("click", accept);
    $("author-cancel").addEventListener("click", cancel);
    $("author-list-box").addEventListener("change", () => {
      if (S.authorEditor && S.authorEditor.editingIndex != null) {
        S.authorEditor.editingIndex = null;
        $("author-add-update").textContent = "Agregar";
        clearInputs();
      }
    });
  }

  C.AuthorEditor = { open, bind, accept, cancel, restore, syncDirectInput, closeForField };
})(window);
