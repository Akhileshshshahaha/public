const BLOCK_TYPES = new Set(["text", "table", "list", "definitions", "image", "video", "audio", "file", "pdf", "form", "graphic"]);
const ANIMATIONS = new Set(["none", "fade-up", "float", "pulse"]);
const COLOR_PATTERN = /^#[\da-f]{6}$/i;

function text(value, fallback = "") {
  return typeof value === "string" ? value : fallback;
}

function safeUrl(value) {
  if (typeof value !== "string" || !value.trim()) return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
  } catch {
    return "";
  }
}

function element(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== undefined) node.textContent = value;
  return node;
}

function createTable(block) {
  const headers = Array.isArray(block.headers) ? block.headers : [];
  const rows = Array.isArray(block.rows) ? block.rows : [];
  const wrap = element("div", "table-wrap");
  const table = document.createElement("table");
  const thead = document.createElement("thead");
  const headerRow = document.createElement("tr");
  for (const header of headers) {
    const cell = element("th", "", text(header));
    cell.scope = "col";
    headerRow.append(cell);
  }
  thead.append(headerRow);
  const tbody = document.createElement("tbody");
  for (const row of rows) {
    const tr = document.createElement("tr");
    for (let index = 0; index < headers.length; index += 1) {
      tr.append(element("td", "", text(row?.[index])));
    }
    tbody.append(tr);
  }
  table.append(thead, tbody);
  wrap.append(table);
  return wrap;
}

function createDefinitions(block) {
  const definitionList = element("dl", "term-list");
  for (const item of Array.isArray(block.items) ? block.items : []) {
    definitionList.append(
      element("dt", "", text(item?.term)),
      element("dd", "", text(item?.definition)),
    );
  }
  return definitionList;
}

function createForm(block) {
  const form = element("form", "visitor-form");
  const fields = Array.isArray(block.fields) ? block.fields : [];
  for (const field of fields) {
    const label = element("label", "", text(field?.label));
    const input = document.createElement(field?.type === "textarea" ? "textarea" : "input");
    if (input instanceof HTMLInputElement) {
      input.type = ["email", "tel"].includes(field?.type) ? field.type : "text";
    }
    input.name = text(field?.label, "Message");
    input.required = true;
    label.append(input);
    form.append(label);
  }
  const submit = element("button", "", text(block.submitLabel, "Send message"));
  submit.type = "submit";
  form.append(submit);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const recipient = text(block.email).trim();
    if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
      form.dataset.status = "This form is not connected yet.";
      return;
    }
    const body = [...new FormData(form).entries()]
      .map(([name, value]) => `${name}: ${value}`)
      .join("\n");
    const subject = encodeURIComponent(text(block.heading, "Website message"));
    window.location.href = `mailto:${encodeURIComponent(recipient)}?subject=${subject}&body=${encodeURIComponent(body)}`;
    form.dataset.status = "Your email app will open to send this message.";
  });
  return form;
}

function createMedia(block) {
  const url = safeUrl(block.url);
  if (!url) return element("p", "media-unavailable", "Add a valid http or https media URL in the admin editor.");
  if (block.type === "image") {
    const figure = document.createElement("figure");
    const image = document.createElement("img");
    image.src = url;
    image.alt = text(block.alt, text(block.heading, "Website photo"));
    image.loading = "lazy";
    figure.append(image);
    if (block.caption) figure.append(element("figcaption", "", text(block.caption)));
    return figure;
  }
  if (block.type === "video") {
    const video = document.createElement("video");
    video.controls = true;
    video.preload = "metadata";
    video.src = url;
    if (block.caption) video.setAttribute("aria-label", text(block.caption));
    return video;
  }
  if (block.type === "pdf" || block.type === "file") {
    const card = element("div", "file-download-card");
    card.append(
      element("span", "file-symbol", block.type === "pdf" ? "PDF" : "FILE"),
      element("div", "file-details"),
    );
    const details = card.querySelector(".file-details");
    details.append(
      element("strong", "", text(block.label, block.type === "pdf" ? "PDF document" : "Download file")),
      element("span", "", text(block.description, "Open or download the attached file.")),
    );
    const link = element("a", "file-download-link", "Open file");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener";
    link.download = "";
    card.append(link);
    return card;
  }
  const audio = document.createElement("audio");
  audio.controls = true;
  audio.preload = "metadata";
  audio.src = url;
  return audio;
}

function createGraphic(block) {
  const graphic = element("div", "graphic-card");
  graphic.style.setProperty("--block-accent", COLOR_PATTERN.test(block.color) ? block.color : "#eab308");
  graphic.append(
    element("span", "graphic-symbol", text(block.symbol, "✳")),
    element("p", "graphic-copy", text(block.text)),
  );
  return graphic;
}

function createBlock(block) {
  const type = BLOCK_TYPES.has(block?.type) ? block.type : "text";
  const section = element("section", `content-section page-block block-${type}`);
  section.id = text(block.id).replace(/[^a-zA-Z0-9_-]/g, "") || `block-${crypto.randomUUID()}`;
  const animation = ANIMATIONS.has(block.animation) ? block.animation : "none";
  if (animation !== "none") section.dataset.animation = animation;
  if (COLOR_PATTERN.test(block.color)) section.style.setProperty("--block-accent", block.color);

  if (block.heading) {
    const heading = element("div", "section-heading");
    const headingContent = document.createElement("div");
    if (block.kicker) headingContent.append(element("p", "section-kicker", text(block.kicker)));
    headingContent.append(element("h2", "", text(block.heading)));
    heading.append(headingContent);
    if (block.summary) heading.append(element("p", "block-description", text(block.summary)));
    section.append(heading);
  }

  if (type === "text") {
    section.append(element("p", "block-copy", text(block.text)));
  } else if (type === "table") {
    section.append(createTable(block));
  } else if (type === "list") {
    const list = document.createElement(block.ordered ? "ol" : "ul");
    for (const item of Array.isArray(block.items) ? block.items : []) {
      list.append(element("li", "", text(item)));
    }
    section.append(list);
  } else if (type === "definitions") {
    section.append(createDefinitions(block));
  } else if (["image", "video", "audio", "pdf", "file"].includes(type)) {
    section.append(createMedia(block));
  } else if (type === "form") {
    section.append(createForm(block));
  } else if (type === "graphic") {
    section.append(createGraphic(block));
  }
  return section;
}

function applyBranding(branding = {}) {
  const root = document.documentElement;
  const colors = {
    "--accent": branding.accentColor,
    "--page-background": branding.backgroundColor,
    "--surface": branding.surfaceColor,
    "--ink": branding.textColor,
  };
  for (const [property, value] of Object.entries(colors)) {
    if (COLOR_PATTERN.test(value)) root.style.setProperty(property, value);
  }
  const brand = document.querySelector(".site-header .brand");
  if (brand && branding.siteName) {
    brand.lastChild.textContent = ` ${text(branding.siteName)}`;
  }
  const footer = document.querySelector(".site-footer > span");
  if (footer && branding.footerText) footer.textContent = text(branding.footerText);
}

function renderNavigation(page, isHome) {
  const nav = document.querySelector(".site-header .site-nav");
  if (!nav) return;
  const links = [];
  if (isHome) {
    const aboutLink = element("a", "", "About");
    aboutLink.href = "#about";
    links.push(aboutLink);
  }
  for (const block of Array.isArray(page.blocks) ? page.blocks : []) {
    if (block.navLabel && block.id) {
      const link = element("a", "", text(block.navLabel));
      link.href = `#${text(block.id).replace(/[^a-zA-Z0-9_-]/g, "")}`;
      links.push(link);
    }
  }
  const pageLink = element("a", "", isHome ? "Lists" : "Home");
  pageLink.href = isHome ? "mazak2.o.html" : "index.html";
  const adminLink = element("a", "", "Admin");
  adminLink.href = "admin.html";
  nav.replaceChildren(...links, pageLink, adminLink);
}

function renderPage(target, page, content) {
  const isHome = target.dataset.sitePage === "home";
  const status = document.querySelector("#site-data-status");
  if (status) {
    status.hidden = true;
    status.textContent = "";
    target.after(status);
  }
  if (!page || typeof page !== "object") return false;

  renderNavigation(page, isHome);
  const hero = element("header", "hero");
  hero.id = "about";
  const heroContent = element("div", "hero-content");
  heroContent.append(
    element("p", "eyebrow", text(content.branding?.tagline, "A personal space · Always learning")),
    element("h1", "", text(page.title, "Akhilesh Tech Hub")),
    element("p", "hero-copy", text(page.description)),
  );
  hero.append(heroContent);

  const blocks = Array.isArray(page.blocks) ? page.blocks.map(createBlock) : [];
  target.replaceChildren(hero, ...blocks);
  if (!isHome) {
    const backLink = element("a", "back-link", "← Back to Akhilesh’s corner");
    backLink.href = "index.html";
    target.prepend(backLink);
  }
  document.title = `${text(page.title, "Akhilesh Tech Hub")} | ${text(content.branding?.siteName, "Akhilesh Tech Hub")}`;
  return true;
}

export function createPagesFromContent(content = {}) {
  const friends = Array.isArray(content.friends) ? content.friends : [];
  const workshops = Array.isArray(content.workshops) ? content.workshops : [];
  const fruits = Array.isArray(content.lists?.fruits) ? content.lists.fruits : [];
  const terms = Array.isArray(content.lists?.terms) ? content.lists.terms : [];
  const media = content.media || {};
  return {
    home: {
      title: "Mazak Zone",
      description: text(content.about, "A personal space for friends, learning, and a few favorites."),
      blocks: [
        {
          id: "friends-results", type: "table", heading: "Friends’ results", kicker: "Good company",
          navLabel: "Friends", headers: ["No.", "Name", "Result"],
          rows: friends.map((friend) => [text(friend.number), text(friend.name), text(friend.result)]),
          animation: "fade-up",
        },
        {
          id: "skill-workshops", type: "table", heading: "Skill workshops", kicker: "Keep growing",
          navLabel: "Workshops", headers: ["Skill", "Days"],
          rows: workshops.map((workshop) => [text(workshop.skill), text(workshop.days)]),
          animation: "fade-up",
        },
        {
          id: "photo-favorite", type: "image", heading: "A favorite photo", navLabel: "Favorites",
          url: text(media.photoUrl), alt: "A photo from Akhilesh’s collection", animation: "fade-up",
        },
        {
          id: "audio-favorite", type: "audio", heading: "A favorite audio", url: text(media.audioUrl),
          animation: "fade-up",
        },
      ],
    },
    lists: {
      title: "Lists & little discoveries",
      description: "A few favorites and useful web terms, kept in one place.",
      blocks: [
        { id: "favorite-fruits", type: "list", heading: "Favorite fruits", items: fruits, animation: "fade-up" },
        { id: "fruit-order", type: "list", heading: "In order", items: [...fruits], ordered: true, animation: "fade-up" },
        { id: "web-terms", type: "definitions", heading: "Web terms", items: terms, animation: "fade-up" },
      ],
    },
  };
}

export function normalizeSiteContent(content = {}) {
  const pages = content.pages && typeof content.pages === "object"
    ? content.pages
    : createPagesFromContent(content);
  return {
    ...content,
    branding: {
      siteName: "Akhilesh Tech Hub",
      tagline: "A personal space · Always learning",
      footerText: "Made with curiosity by Akhilesh.",
      accentColor: "#eab308",
      backgroundColor: "#fffbea",
      surfaceColor: "#fffef3",
      textColor: "#3d3510",
      ...content.branding,
    },
    pages,
  };
}

export function renderSiteContent(content) {
  const normalized = normalizeSiteContent(content);
  applyBranding(normalized.branding);
  const target = document.querySelector("[data-site-page]");
  if (!target) return;
  const page = normalized.pages[target.dataset.sitePage];
  if (renderPage(target, page, normalized)) return;
}

export function supportedBlockTypes() {
  return [...BLOCK_TYPES];
}

export function supportedAnimations() {
  return [...ANIMATIONS];
}
