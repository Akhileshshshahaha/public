import {
  getPublicContent,
  initializeAdminSession,
  isSupabaseConfigured,
  requestAdminMagicLink,
  saveSiteContent,
  signOutAdmin,
  SITE_CONFIG,
  uploadSiteMedia,
} from "./site-api.js";
import { normalizeSiteContent } from "./site-pages.js";

const loginPanel = document.querySelector("#login-panel");
const editorPanel = document.querySelector("#editor-panel");
const setupWarning = document.querySelector("#setup-warning");
const loginStatus = document.querySelector("#login-status");
const editorStatus = document.querySelector("#editor-status");
const contentForm = document.querySelector("#content-form");
const saveButton = document.querySelector("#save-content");
const pageSelect = document.querySelector("#page-select");
const pageTitle = document.querySelector("#page-title");
const pageDescription = document.querySelector("#page-description");
const blockList = document.querySelector("#block-list");

let siteContent = null;
let editingPages = null;

function showStatus(target, message) {
  target.textContent = message;
}

function createBlock(type) {
  const common = {
    id: `block-${crypto.randomUUID()}`,
    type,
    heading: "",
    kicker: "",
    navLabel: "",
    summary: "",
    animation: "fade-up",
  };
  const defaults = {
    text: { text: "" },
    table: { headers: ["Column 1", "Column 2"], rows: [["", ""]] },
    list: { items: [], ordered: false },
    definitions: { items: [] },
    image: { url: "", alt: "", caption: "" },
    video: { url: "", caption: "" },
    audio: { url: "" },
    pdf: { url: "", label: "PDF document", description: "" },
    file: { url: "", label: "Download file", description: "" },
    form: { fields: [{ label: "Name", type: "text" }, { label: "Email", type: "email" }], email: "", submitLabel: "Send message" },
    graphic: { symbol: "✳", text: "", color: "#eab308" },
  };
  return { ...common, ...defaults[type] };
}

function parseLines(value) {
  return value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

function parseDelimited(value, fieldCount, label, { allowEmpty = false } = {}) {
  return parseLines(value).map((line, index) => {
    const fields = line.split("|").map((field) => field.trim());
    if (fields.length !== fieldCount || (!allowEmpty && fields.some((field) => !field))) {
      throw new Error(`${label}, line ${index + 1}: use ${fieldCount} fields separated by |.`);
    }
    return fields;
  });
}

function serializeBlockValue(block, key) {
  if (key === "headers") return typeof block.headers === "string" ? block.headers : (block.headers || []).join(" | ");
  if (key === "rows") {
    return typeof block.rows === "string" ? block.rows : (block.rows || []).map((row) => row.join(" | ")).join("\n");
  }
  if (key === "items" && block.type === "list") {
    return typeof block.items === "string" ? block.items : (block.items || []).join("\n");
  }
  if (key === "items" && block.type === "definitions") {
    return typeof block.items === "string"
      ? block.items
      : (block.items || []).map((item) => `${item.term || ""} | ${item.definition || ""}`).join("\n");
  }
  if (key === "fields") {
    return typeof block.fields === "string"
      ? block.fields
      : (block.fields || []).map((field) => `${field.label || ""} | ${field.type || "text"}`).join("\n");
  }
  return block[key] ?? "";
}

function blockFields(block) {
  const fields = [{ key: "heading", label: "Section heading" }];
  if (block.type !== "graphic" && block.type !== "audio") {
    fields.push({ key: "kicker", label: "Small label" });
  }
  fields.push({ key: "navLabel", label: "Navigation link label (optional)" });
  fields.push({ key: "summary", label: "Supporting text (optional)" });

  if (block.type === "text") fields.push({ key: "text", label: "Text", multiline: true });
  if (block.type === "table") {
    fields.push(
      { key: "headers", label: "Column headings (separate columns with |)" },
      { key: "rows", label: "Table rows (one row per line; separate cells with |)", multiline: true },
    );
  }
  if (block.type === "list") {
    fields.push({ key: "items", label: "List items (one per line)", multiline: true });
  }
  if (block.type === "definitions") {
    fields.push({ key: "items", label: "Definitions (one per line: term | meaning)", multiline: true });
  }
  if (["image", "video", "audio", "pdf", "file"].includes(block.type)) {
    fields.push({ key: "url", label: `${block.type[0].toUpperCase()}${block.type.slice(1)} URL`, type: "url" });
    fields.push({
      key: "upload",
      label: `Or upload ${block.type}`,
      type: "file",
      accept: block.type === "pdf" ? ".pdf,application/pdf" : block.type === "file" ? ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.rar,.txt,application/*" : block.type,
    });
    if (block.type === "pdf") {
      fields.push(
        { key: "label", label: "PDF title" },
        { key: "description", label: "PDF description", multiline: true },
        { key: "hint", label: "Tip", readonly: "Uploaded PDFs are limited to 50 MB." },
      );
    }
    if (block.type === "file") {
      fields.push(
        { key: "label", label: "File title" },
        { key: "description", label: "File description", multiline: true },
        { key: "hint", label: "Tip", readonly: "Upload PDFs, documents, archives, spreadsheets, or other files up to 50 MB." },
      );
    }
    if (block.type === "image") fields.push({ key: "alt", label: "Image description" });
    if (block.type !== "audio") fields.push({ key: "caption", label: "Caption" });
    if (block.type === "video") {
      fields.push({ key: "hint", label: "Tip", readonly: "Use a public MP4 or WebM URL. Uploaded videos are limited to 50 MB." });
    }
  }
  if (block.type === "form") {
    fields.push(
      { key: "fields", label: "Form fields (one per line: label | text, email, tel, or textarea)", multiline: true },
      { key: "email", label: "Send to email", type: "email" },
      { key: "submitLabel", label: "Button text" },
      { key: "hint", label: "Tip", readonly: "On submit, the visitor's email app opens with the form details ready to send." },
    );
  }
  if (block.type === "graphic") {
    fields.push(
      { key: "symbol", label: "Graphic symbol or emoji" },
      { key: "text", label: "Graphic text", multiline: true },
      { key: "color", label: "Graphic color", type: "color" },
    );
  }
  fields.push({
    key: "animation",
    label: "Animation",
    type: "select",
    options: [["none", "None"], ["fade-up", "Fade in and rise"], ["float", "Float"], ["pulse", "Pulse"]],
  });
  return fields;
}

function makeField(block, field) {
  const label = document.createElement("label");
  label.textContent = field.label;
  if (field.readonly) {
    const hint = document.createElement("span");
    hint.className = "file-help";
    hint.textContent = field.readonly;
    return hint;
  }
  let input;
  if (field.type === "select") {
    input = document.createElement("select");
    for (const [value, name] of field.options) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = name;
      input.append(option);
    }
  } else if (field.multiline) {
    input = document.createElement("textarea");
    input.rows = field.key === "text" ? 4 : 5;
  } else {
    input = document.createElement("input");
    input.type = field.type || "text";
    if (field.accept) {
      input.accept = field.accept.includes(",") || field.accept.includes(".")
        ? field.accept
        : `${field.accept}/*`;
    }
    if (field.type === "file") input.dataset.fileType = field.accept;
  }
  input.value = field.type === "file" ? "" : serializeBlockValue(block, field.key);
  input.dataset.blockId = block.id;
  input.dataset.property = field.key;
  if (field.key === "heading") input.maxLength = 140;
  label.append(input);
  return label;
}

function renderBlocks() {
  const page = editingPages[pageSelect.value];
  blockList.replaceChildren();
  for (const [index, block] of page.blocks.entries()) {
    const card = document.createElement("article");
    card.className = "block-card";
    const header = document.createElement("div");
    header.className = "block-card-header";
    const title = document.createElement("strong");
    title.textContent = `${index + 1}. ${block.type[0].toUpperCase()}${block.type.slice(1)} section`;
    const controls = document.createElement("div");
    controls.className = "block-controls";
    for (const [action, label] of [["up", "↑"], ["down", "↓"], ["remove", "Remove"]]) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = action === "remove" ? "quiet-button remove-block" : "quiet-button";
      button.textContent = label;
      button.setAttribute("aria-label", action === "up" ? "Move section up" : action === "down" ? "Move section down" : "Remove section");
      button.dataset.action = action;
      button.dataset.blockId = block.id;
      button.disabled = (action === "up" && index === 0) || (action === "down" && index === page.blocks.length - 1);
      controls.append(button);
    }
    const typeLabel = document.createElement("label");
    typeLabel.textContent = "Section type";
    const typeSelect = document.createElement("select");
    typeSelect.dataset.action = "change-type";
    typeSelect.dataset.blockId = block.id;
    for (const type of ["text", "table", "list", "definitions", "image", "video", "audio", "pdf", "file", "form", "graphic"]) {
      const option = document.createElement("option");
      option.value = type;
      option.textContent = type[0].toUpperCase() + type.slice(1);
      option.selected = type === block.type;
      typeSelect.append(option);
    }
    typeLabel.append(typeSelect);
    controls.append(typeLabel);
    header.append(title, controls);
    card.append(header);
    const fields = document.createElement("div");
    fields.className = "builder-field-grid";
    for (const field of blockFields(block)) fields.append(makeField(block, field));
    card.append(fields);
    blockList.append(card);
  }
}

function savePageFields() {
  const page = editingPages[pageSelect.value];
  page.title = pageTitle.value.trim();
  page.description = pageDescription.value.trim();
}

function renderPageEditor() {
  const page = editingPages[pageSelect.value];
  pageTitle.value = page.title || "";
  pageDescription.value = page.description || "";
  renderBlocks();
}

function parseBlockEditor(block) {
  if (block.type === "table") {
    block.headers = parseLines(serializeBlockValue(block, "headers"))
      .flatMap((line) => line.split("|").map((item) => item.trim()).filter(Boolean));
    if (!block.headers.length) throw new Error("A table needs at least one column heading.");
    block.rows = parseLines(serializeBlockValue(block, "rows")).map((line, index) => {
      const cells = line.split("|").map((cell) => cell.trim());
      if (cells.length !== block.headers.length) {
        throw new Error(`Table row ${index + 1} needs ${block.headers.length} cells separated by |.`);
      }
      return cells;
    });
  } else if (block.type === "list") {
    block.items = parseLines(serializeBlockValue(block, "items"));
  } else if (block.type === "definitions") {
    block.items = parseDelimited(serializeBlockValue(block, "items"), 2, "Definitions")
      .map(([term, definition]) => ({ term, definition }));
  } else if (block.type === "form") {
    block.fields = parseDelimited(serializeBlockValue(block, "fields"), 2, "Form fields")
      .map(([label, type]) => ({ label, type }));
    const allowed = new Set(["text", "email", "tel", "textarea"]);
    if (block.fields.some((field) => !allowed.has(field.type))) {
      throw new Error("Form field types must be text, email, tel, or textarea.");
    }
    if (block.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(block.email)) {
      throw new Error("Enter a valid email address for the form.");
    }
  }

  if (["image", "video", "audio", "pdf", "file"].includes(block.type) && block.url) {
    block.url = validateMediaUrl(block.url, `${block.type} URL`);
  }
  return block;
}

function validateMediaUrl(value, label) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  let url;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error(`${label} must be a complete URL.`);
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error(`${label} must use http or https.`);
  }
  return url.href;
}

function collectContent() {
  savePageFields();
  const branding = {
    siteName: document.querySelector("#site-name").value.trim(),
    tagline: document.querySelector("#site-tagline").value.trim(),
    footerText: document.querySelector("#footer-text").value.trim(),
    accentColor: document.querySelector("#accent-color").value,
    backgroundColor: document.querySelector("#background-color").value,
    surfaceColor: document.querySelector("#surface-color").value,
    textColor: document.querySelector("#text-color").value,
  };
  if (!branding.siteName) throw new Error("Website name cannot be empty.");
  for (const page of Object.values(editingPages)) {
    if (!page.title?.trim()) throw new Error("Every page needs a title.");
    page.blocks = page.blocks.map(parseBlockEditor);
  }
  return { ...siteContent, branding, pages: editingPages };
}

function populateEditor(rawContent) {
  siteContent = normalizeSiteContent(rawContent);
  editingPages = JSON.parse(JSON.stringify(siteContent.pages));
  const { branding } = siteContent;
  document.querySelector("#site-name").value = branding.siteName;
  document.querySelector("#site-tagline").value = branding.tagline;
  document.querySelector("#footer-text").value = branding.footerText;
  document.querySelector("#accent-color").value = branding.accentColor;
  document.querySelector("#background-color").value = branding.backgroundColor;
  document.querySelector("#surface-color").value = branding.surfaceColor;
  document.querySelector("#text-color").value = branding.textColor;
  pageSelect.value = "home";
  renderPageEditor();
}

function showEditor(user) {
  loginPanel.hidden = true;
  editorPanel.hidden = false;
  document.querySelector("#admin-identity").textContent = user.email;
}

async function loadEditor() {
  populateEditor(await getPublicContent());
}

document.querySelector("#login-email").value = SITE_CONFIG.adminEmail;

if (!isSupabaseConfigured()) {
  setupWarning.hidden = false;
  setupWarning.textContent =
    "Admin login is not connected yet. Create a Supabase project, run supabase/schema.sql, then set the project URL and public anon key in site-config.js.";
  loginPanel.hidden = true;
} else {
  try {
    const user = await initializeAdminSession();
    if (user) {
      await loadEditor();
      showEditor(user);
      showStatus(editorStatus, "Website content loaded.");
    }
  } catch (error) {
    editorPanel.hidden = true;
    loginPanel.hidden = false;
    showStatus(loginStatus, error.message);
  }
}

pageSelect.addEventListener("change", () => {
  savePageFields();
  renderPageEditor();
});

document.querySelector("#add-block").addEventListener("click", () => {
  const page = editingPages[pageSelect.value];
  page.blocks.push(createBlock(document.querySelector("#new-block-type").value));
  renderBlocks();
  blockList.lastElementChild?.scrollIntoView({ behavior: "smooth", block: "nearest" });
});

blockList.addEventListener("input", (event) => {
  const { blockId, property } = event.target.dataset;
  if (!blockId || !property || property === "upload") return;
  const block = editingPages[pageSelect.value].blocks.find((item) => item.id === blockId);
  if (!block) return;
  block[property] = event.target.type === "checkbox" ? event.target.checked : event.target.value;
});

blockList.addEventListener("change", (event) => {
  const control = event.target;
  const blockId = control.dataset.blockId;
  if (!blockId) return;
  const page = editingPages[pageSelect.value];
  const index = page.blocks.findIndex((item) => item.id === blockId);
  if (index < 0) return;
  if (control.dataset.action === "change-type") {
    page.blocks[index] = { ...createBlock(control.value), id: blockId };
    renderBlocks();
    return;
  }
  const { property } = control.dataset;
  if (property && property !== "upload") {
    page.blocks[index][property] = control.type === "checkbox" ? control.checked : control.value;
  }
});

blockList.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const blocks = editingPages[pageSelect.value].blocks;
  const index = blocks.findIndex((block) => block.id === button.dataset.blockId);
  if (index < 0) return;
  if (button.dataset.action === "remove") blocks.splice(index, 1);
  if (button.dataset.action === "up" && index > 0) [blocks[index - 1], blocks[index]] = [blocks[index], blocks[index - 1]];
  if (button.dataset.action === "down" && index < blocks.length - 1) [blocks[index + 1], blocks[index]] = [blocks[index], blocks[index + 1]];
  renderBlocks();
});

document.querySelector("#login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = event.currentTarget.querySelector("button");
  button.disabled = true;
  showStatus(loginStatus, "Sending a sign-in link…");
  try {
    await requestAdminMagicLink(document.querySelector("#login-email").value);
    showStatus(loginStatus, "Check the admin email inbox and open the verification link on this device.");
  } catch (error) {
    showStatus(loginStatus, error.message);
  } finally {
    button.disabled = false;
  }
});

document.querySelector("#sign-out").addEventListener("click", async () => {
  try {
    await signOutAdmin();
    editorPanel.hidden = true;
    loginPanel.hidden = false;
    showStatus(loginStatus, "You have signed out.");
  } catch (error) {
    showStatus(editorStatus, `Signed out locally, but the server sign-out request failed: ${error.message}`);
    editorPanel.hidden = true;
    loginPanel.hidden = false;
  }
});

contentForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  saveButton.disabled = true;
  showStatus(editorStatus, "Publishing website changes…");
  try {
    const content = collectContent();
    for (const page of Object.values(content.pages)) {
      for (const block of page.blocks) {
        const fileInput = blockList.querySelector(`[data-block-id="${CSS.escape(block.id)}"][data-property="upload"]`);
        const file = fileInput?.files?.[0];
        if (file) {
          block.url = await uploadSiteMedia(file, block.type);
          const urlInput = fileInput.closest(".block-card")?.querySelector('[data-property="url"]');
          if (urlInput) urlInput.value = block.url;
          fileInput.value = "";
        }
      }
    }
    await saveSiteContent(content);
    siteContent = content;
    editingPages = JSON.parse(JSON.stringify(content.pages));
    showStatus(editorStatus, "Published. Your website now shows the updated pages and sections.");
  } catch (error) {
    showStatus(editorStatus, `Changes were not published: ${error.message}`);
  } finally {
    saveButton.disabled = false;
  }
});
