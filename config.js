// GitHub Pages only hosts the frontend, so there the page calls the Cloudflare API.
// Everywhere else the API shares this page's origin. Set window.HEALTHCRM_API_URL to override.
window.HEALTHCRM_CONFIG = {
  API_BASE_URL: window.HEALTHCRM_API_URL || (location.hostname.endsWith('.github.io') ? 'https://healthcrm-7ip.pages.dev' : '')
};
