// stackon.ai/download only: preselect the visitor's platform in the "Show downloads for" switch.
// The switch itself is plain radio buttons filtered by download.css, so the page is complete without this file.
(() => {
  const ua = navigator.userAgent;
  const found = /Windows/.test(ua) ? ["win", "Windows"] : /Mac/.test(ua) ? ["mac", "macOS"] : /Linux/.test(ua) && !/Android/.test(ua) ? ["linux", "Linux"] : null;
  const radio = found && document.getElementById(`dl-os-${found[0]}`);
  if (!radio) return;
  radio.checked = true;
  const note = document.querySelector(".dl-detected");
  note.textContent = `Showing ${found[1]}, detected from your browser. Choose All to see every platform.`;
  note.hidden = false;
  // The note describes the automatic choice only; drop it once the visitor chooses for themselves.
  document.querySelector(".dl-os").addEventListener("change", () => (note.hidden = true), { once: true });
})();
