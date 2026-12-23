import { getPublicContent, isSupabaseConfigured } from "./site-api.js";

function safeText(value, fallback = "") {
  return typeof value === "string" ? value : fallback;
}

function safeMediaUrl(value) {
  if (typeof value !== "string" || !value.trim()) return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
  } catch {
    return "";
  }
}

function renderTableRows(target, rows, columns) {
  if (!target || !Array.isArray(rows)) return;
  const tableRows = rows.map((row) => {
    const tr = document.createElement("tr");
    for (const column of columns) {
      const cell = document.createElement("td");
      cell.textContent = safeText(row?.[column], "");
      tr.append(cell);
    }
    return tr;
  });
  target.replaceChildren(...tableRows);
}

export function renderSiteContent(content) {
  const about = document.querySelector("#about-copy");
  if (about) about.textContent = safeText(content.about, about.textContent);

  renderTableRows(document.querySelector("#friend-rows"), content.friends, ["number", "name", "result"]);
  renderTableRows(document.querySelector("#workshop-rows"), content.workshops, ["skill", "days"]);

  const photoUrl = safeMediaUrl(content.media?.photoUrl);
  const photo = document.querySelector("#site-photo");
  const photoLink = document.querySelector("#site-photo-link");
  if (photo && photoLink && content.media?.photoUrl !== undefined) {
    photoLink.hidden = !photoUrl;
    if (photoUrl) {
      photo.src = photoUrl;
      photoLink.href = photoUrl;
    }
  }

  const audioUrl = safeMediaUrl(content.media?.audioUrl);
  const audioSource = document.querySelector("#site-audio-source");
  const audio = document.querySelector("#site-audio");
  if (audioSource && audio && content.media?.audioUrl !== undefined) {
    audio.hidden = !audioUrl;
    if (audioUrl) {
      audioSource.src = audioUrl;
      audio.load();
    }
  }

  const status = document.querySelector("#site-data-status");
  if (status) {
    status.hidden = true;
    status.textContent = "";
  }

  const fruits = Array.isArray(content.lists?.fruits) ? content.lists.fruits : null;
  for (const list of [
    document.querySelector("#fruit-list"),
    document.querySelector("#fruit-order-list"),
  ]) {
    if (!list || !fruits) continue;
    list.replaceChildren(...fruits.map((fruit) => {
      const item = document.createElement("li");
      item.textContent = safeText(fruit);
      return item;
    }));
  }

  const terms = content.lists?.terms;
  const definitionList = document.querySelector("#term-list");
  if (definitionList && Array.isArray(terms)) {
    const children = [];
    for (const term of terms) {
      const name = document.createElement("dt");
      name.textContent = safeText(term?.term);
      const definition = document.createElement("dd");
      definition.textContent = safeText(term?.definition);
      children.push(name, definition);
    }
    definitionList.replaceChildren(...children);
  }
}

async function loadSiteContent() {
  const status = document.querySelector("#site-data-status");
  if (!isSupabaseConfigured()) {
    if (status) {
      status.hidden = false;
      status.textContent = "Live updates are not connected yet. Showing the published sample content.";
    }
    return;
  }

  try {
    renderSiteContent(await getPublicContent());
  } catch (error) {
    if (status) {
      status.hidden = false;
      status.textContent = `Live content could not be loaded: ${error.message}`;
    }
  }
}

loadSiteContent();
