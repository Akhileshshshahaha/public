import {
  initializeAdminSession,
  isSupabaseConfigured,
  requestAdminMagicLink,
  saveSiteContent,
  signOutAdmin,
  SITE_CONFIG,
  uploadSiteMedia,
  getPublicContent,
} from "./site-api.js";

const loginPanel = document.querySelector("#login-panel");
const editorPanel = document.querySelector("#editor-panel");
const setupWarning = document.querySelector("#setup-warning");
const loginStatus = document.querySelector("#login-status");
const editorStatus = document.querySelector("#editor-status");
const contentForm = document.querySelector("#content-form");
const saveButton = document.querySelector("#save-content");

function showStatus(target, message) {
  target.textContent = message;
}

function parseLines(value, fieldNames, fieldLabel) {
  const lines = value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  return lines.map((line, index) => {
    const values = line.split("|").map((part) => part.trim());
    if (values.length !== fieldNames.length || values.some((part) => !part)) {
      throw new Error(`${fieldLabel}, line ${index + 1}: use ${fieldNames.length} non-empty fields separated by |.`);
    }
    return Object.fromEntries(fieldNames.map((fieldName, fieldIndex) => [fieldName, values[fieldIndex]]));
  });
}

function formatLines(items, fieldNames) {
  return (Array.isArray(items) ? items : [])
    .map((item) => fieldNames.map((fieldName) => item?.[fieldName] || "").join(" | "))
    .join("\n");
}

function populateEditor(content) {
  document.querySelector("#about").value = content.about || "";
  document.querySelector("#friends").value = formatLines(content.friends, ["number", "name", "result"]);
  document.querySelector("#workshops").value = formatLines(content.workshops, ["skill", "days"]);
  document.querySelector("#fruits").value = Array.isArray(content.lists?.fruits)
    ? content.lists.fruits.join("\n")
    : "";
  document.querySelector("#terms").value = formatLines(content.lists?.terms, ["term", "definition"]);
  document.querySelector("#photo-url").value = content.media?.photoUrl || "";
  document.querySelector("#audio-url").value = content.media?.audioUrl || "";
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

function buildContent() {
  const friends = parseLines(
    document.querySelector("#friends").value,
    ["number", "name", "result"],
    "Friends",
  );
  const friendNumbers = friends.map((friend) => friend.number);
  if (new Set(friendNumbers).size !== friendNumbers.length) {
    throw new Error("Friend numbers must be unique.");
  }

  const workshops = parseLines(
    document.querySelector("#workshops").value,
    ["skill", "days"],
    "Workshops",
  );
  const terms = parseLines(
    document.querySelector("#terms").value,
    ["term", "definition"],
    "Web terms",
  );
  const fruits = document.querySelector("#fruits").value
    .split(/\r?\n/)
    .map((fruit) => fruit.trim())
    .filter(Boolean);
  const about = document.querySelector("#about").value.trim();
  if (!about) throw new Error("About text cannot be empty.");

  return {
    about,
    friends,
    workshops,
    lists: { fruits, terms },
    media: {
      photoUrl: validateMediaUrl(document.querySelector("#photo-url").value, "Photo URL"),
      audioUrl: validateMediaUrl(document.querySelector("#audio-url").value, "Audio URL"),
    },
  };
}

function showEditor(user) {
  loginPanel.hidden = true;
  editorPanel.hidden = false;
  document.querySelector("#admin-identity").textContent = user.email;
}

async function loadEditor() {
  const content = await getPublicContent();
  populateEditor(content);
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
  showStatus(editorStatus, "Saving website changes…");
  try {
    const content = buildContent();
    const photoFile = document.querySelector("#photo-file").files[0];
    const audioFile = document.querySelector("#audio-file").files[0];
    if (photoFile) {
      content.media.photoUrl = await uploadSiteMedia(photoFile, "photo");
      document.querySelector("#photo-url").value = content.media.photoUrl;
    }
    if (audioFile) {
      content.media.audioUrl = await uploadSiteMedia(audioFile, "audio");
      document.querySelector("#audio-url").value = content.media.audioUrl;
    }
    await saveSiteContent(content);
    showStatus(editorStatus, "Changes saved. The public website now shows the updated content.");
  } catch (error) {
    showStatus(editorStatus, `Changes were not saved: ${error.message}`);
  } finally {
    saveButton.disabled = false;
  }
});
