// Local default. For a hosted deployment, set this to the public HTTPS URL
// of the Node server (or leave it blank when the app is served by that server).
window.ANNI_SIGNALING_URL = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  ? 'http://localhost:8787'
  : window.location.origin;
