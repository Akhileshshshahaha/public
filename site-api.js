import { isSupabaseConfigured, SITE_CONFIG } from "./site-config.js";

const SESSION_KEY = "akhilesh-site-admin-session";
const CONTENT_ENDPOINT = "/rest/v1/site_content";

function requireConfig() {
  if (!isSupabaseConfigured()) {
    throw new Error("The site database is not configured yet.");
  }
}

function apiUrl(path) {
  return `${SITE_CONFIG.supabaseUrl.replace(/\/+$/, "")}${path}`;
}

async function responseData(response) {
  const text = await response.text();
  let data = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text };
    }
  }
  if (!response.ok) {
    const message = data.msg || data.message || data.error_description || data.error;
    throw new Error(message || `Request failed (${response.status}).`);
  }
  return data;
}

async function apiRequest(path, { method = "GET", body, token, headers = {} } = {}) {
  requireConfig();
  const requestHeaders = new Headers(headers);
  requestHeaders.set("apikey", SITE_CONFIG.supabaseAnonKey);
  if (token) {
    requestHeaders.set("Authorization", `Bearer ${token}`);
  } else {
    requestHeaders.set("Authorization", `Bearer ${SITE_CONFIG.supabaseAnonKey}`);
  }
  if (body && !(body instanceof File)) {
    requestHeaders.set("Content-Type", "application/json");
  }

  const response = await fetch(apiUrl(path), {
    method,
    headers: requestHeaders,
    body: body instanceof File ? body : body ? JSON.stringify(body) : undefined,
  });
  return responseData(response);
}

function readSession() {
  const rawSession = sessionStorage.getItem(SESSION_KEY);
  if (!rawSession) return null;
  try {
    return JSON.parse(rawSession);
  } catch {
    sessionStorage.removeItem(SESSION_KEY);
    return null;
  }
}

function saveSession(data) {
  const session = {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + Number(data.expires_in || 3600) * 1000,
  };
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
}

function clearSession() {
  sessionStorage.removeItem(SESSION_KEY);
}

async function refreshSession(session) {
  try {
    const data = await apiRequest("/auth/v1/token?grant_type=refresh_token", {
      method: "POST",
      body: { refresh_token: session.refreshToken },
    });
    return saveSession(data);
  } catch (error) {
    clearSession();
    const reason = error instanceof Error ? ` ${error.message}` : "";
    throw new Error(`Your sign-in expired or could not be refreshed.${reason} Request a new email link.`);
  }
}

async function validSession() {
  let session = readSession();
  if (!session) return null;
  if (session.expiresAt < Date.now() + 60_000) {
    session = await refreshSession(session);
  }
  return session;
}

async function currentUser(session) {
  return apiRequest("/auth/v1/user", { token: session.accessToken });
}

function isAdminUser(user) {
  return (
    user &&
    user.email &&
    user.email.toLowerCase() === SITE_CONFIG.adminEmail.toLowerCase() &&
    Boolean(user.email_confirmed_at || user.confirmed_at)
  );
}

export async function getPublicContent() {
  const rows = await apiRequest(`${CONTENT_ENDPOINT}?select=content&id=eq.1`);
  if (!Array.isArray(rows) || !rows[0]?.content) {
    throw new Error("No site content was found in the database.");
  }
  return rows[0].content;
}

export async function requestAdminMagicLink(email) {
  requireConfig();
  if (email.trim().toLowerCase() !== SITE_CONFIG.adminEmail.toLowerCase()) {
    throw new Error("This email address is not authorized to edit the site.");
  }
  const redirectTo = new URL("admin.html", window.location.href).toString();
  const path = `/auth/v1/otp?redirect_to=${encodeURIComponent(redirectTo)}`;
  await apiRequest(path, {
    method: "POST",
    body: { email: SITE_CONFIG.adminEmail, create_user: false },
  });
}

async function verifyTokenHash(tokenHash, type) {
  const allowedTypes = new Set(["magiclink", "email", "invite", "signup"]);
  if (!allowedTypes.has(type)) {
    throw new Error("This sign-in link type is not supported.");
  }
  return apiRequest("/auth/v1/verify", {
    method: "POST",
    body: { token_hash: tokenHash, type },
  });
}

export async function initializeAdminSession() {
  requireConfig();
  const query = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.slice(1));
  const authError = query.get("error_description") || hash.get("error_description");
  if (authError) {
    history.replaceState(null, document.title, window.location.pathname);
    throw new Error(authError);
  }

  let authData = null;
  const tokenHash = query.get("token_hash");
  if (tokenHash) {
    authData = await verifyTokenHash(tokenHash, query.get("type") || "");
  } else if (hash.has("access_token") && hash.has("refresh_token")) {
    authData = {
      access_token: hash.get("access_token"),
      refresh_token: hash.get("refresh_token"),
      expires_in: hash.get("expires_in"),
    };
  }

  if (authData?.access_token && authData?.refresh_token) {
    saveSession(authData);
    history.replaceState(null, document.title, window.location.pathname);
  }

  const session = await validSession();
  if (!session) return null;

  const user = await currentUser(session);
  if (!isAdminUser(user)) {
    clearSession();
    throw new Error("Only the verified site administrator can edit this website.");
  }
  return user;
}

export async function saveSiteContent(content) {
  const session = await validSession();
  if (!session) throw new Error("Your sign-in expired. Request a new email link.");
  const rows = await apiRequest(`${CONTENT_ENDPOINT}?id=eq.1`, {
    method: "PATCH",
    token: session.accessToken,
    headers: { Prefer: "return=representation" },
    body: { content, updated_at: new Date().toISOString() },
  });
  if (!Array.isArray(rows) || rows.length !== 1) {
    throw new Error("No content row was updated. Check the Supabase table and administrator policy.");
  }
}

export async function uploadSiteMedia(file, kind) {
  const session = await validSession();
  if (!session) throw new Error("Your sign-in expired. Request a new email link.");
  if (!(file instanceof File) || file.size === 0) {
    throw new Error("Choose a non-empty file to upload.");
  }
  const mediaTypes = {
    photo: "image/",
    image: "image/",
    video: "video/",
    audio: "audio/",
    pdf: "application/pdf",
    file: null,
  };
  const expectedType = mediaTypes[kind];
  if (expectedType === undefined) {
    throw new Error("Choose image, video, audio, PDF, or file media.");
  }
  if (file.size > 50 * 1024 * 1024) {
    throw new Error("Files must be 50 MB or smaller.");
  }
  if (kind === "pdf" && file.type !== "application/pdf") {
    throw new Error("Choose a valid PDF file.");
  }
  if (kind === "file" && file.type === "") {
    throw new Error("Choose a file with a supported MIME type.");
  }
  if (expectedType && !expectedType.startsWith("application/") && !file.type.startsWith(expectedType)) {
    throw new Error(`Choose a valid ${kind} file.`);
  }
  const extension = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
  const mediaKind = kind === "photo" ? "image" : kind;
  const objectPath = `${mediaKind}/${crypto.randomUUID()}.${extension}`;
  const encodedPath = objectPath.split("/").map(encodeURIComponent).join("/");
  await apiRequest(`/storage/v1/object/site-media/${encodedPath}`, {
    method: "POST",
    token: session.accessToken,
    headers: {
      "Content-Type": file.type,
      "x-upsert": "false",
    },
    body: file,
  });
  return `${SITE_CONFIG.supabaseUrl.replace(/\/+$/, "")}/storage/v1/object/public/site-media/${encodedPath}`;
}

export async function signOutAdmin() {
  const session = readSession();
  clearSession();
  if (!session) return;
  await apiRequest("/auth/v1/logout", {
    method: "POST",
    token: session.accessToken,
  });
}

export { isSupabaseConfigured, SITE_CONFIG };
