import { getPublicContent, isSupabaseConfigured } from "./site-api.js";
import { renderSiteContent } from "./site-pages.js";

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
