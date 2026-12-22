(function (global) {
  const C = global.Citador = global.Citador || {};

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value == null ? null : value));
  }

  function clean(value) {
    return String(value == null ? "" : value).trim();
  }

  function showToast(message) {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("visible");
    clearTimeout(C.State.toastTimer);
    C.State.toastTimer = setTimeout(() => toast.classList.remove("visible"), 2800);
  }

  function showStatus(message) {
    const status = document.getElementById("app-status");
    if (status) status.textContent = message || "";
  }

  function authorDisplay(author) {
    return [author.fn, author.mn, author.ln1, author.ln2].map(clean).filter(Boolean).join(" ");
  }

  function authorStorage(author) {
    const surname = [author.ln1, author.ln2].map(clean).filter(Boolean).join(" ");
    const given = [author.fn, author.mn].map(clean).filter(Boolean).join(" ");
    return surname ? (given ? `${surname}, ${given}` : surname) : given;
  }

  function parsePersonText(raw) {
    const value = clean(raw);
    if (!value) return null;

    const comma = value.indexOf(",");
    if (comma >= 0) {
      const surname = clean(value.slice(0, comma));
      const given = clean(value.slice(comma + 1));
      const surnameParts = surname.split(/\s+/).filter(Boolean);
      const givenParts = given.split(/\s+/).filter(Boolean);

      return {
        fn: givenParts[0] || "",
        mn: givenParts[1] || "",
        ln1: surnameParts[0] || "",
        ln2: surnameParts.slice(1).join(" ")
      };
    }

    const parts = value.split(/\s+/).filter(Boolean);
    if (!parts.length) return null;
    if (parts.length === 1) return { fn: parts[0], mn: "", ln1: "", ln2: "" };
    if (parts.length === 2) return { fn: parts[0], mn: "", ln1: parts[1], ln2: "" };
    if (parts.length === 3) return { fn: parts[0], mn: "", ln1: parts[1], ln2: parts[2] };
    if (parts.length === 4) return { fn: parts[0], mn: parts[1], ln1: parts[2], ln2: parts[3] };

    const nameCount = 2;
    return {
      fn: parts[0],
      mn: parts[1],
      ln1: parts.slice(nameCount, -1).join(" "),
      ln2: parts[parts.length - 1]
    };
  }

  function makeId() {
    if (global.crypto && typeof global.crypto.randomUUID === "function") {
      return global.crypto.randomUUID();
    }
    return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function dataToSearchText(data) {
    if (!data || typeof data !== "object") return "";
    const values = [];
    Object.keys(data).forEach(key => {
      if (key === "_authors") {
        const groups = data[key] || {};
        Object.values(groups).forEach(list => {
          if (Array.isArray(list)) list.forEach(author => values.push(authorDisplay(author)));
        });
      } else if (typeof data[key] === "string" || typeof data[key] === "number") {
        values.push(String(data[key]));
      }
    });
    return values.join(" ").toLocaleLowerCase("es");
  }

  C.Utils = {
    escapeHtml, clone, clean, showToast, showStatus,
    authorDisplay, authorStorage, parsePersonText, makeId, dataToSearchText
  };
})(window);
