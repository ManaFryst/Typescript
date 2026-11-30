// Apply the stored theme before first paint. This file is external because the CSP blocks inline scripts.
(() => {
  let saved = null;
  try { saved = localStorage.getItem("typeset:theme"); } catch { /* Follow the system. */ }
  if (saved === "light" || saved === "dark") document.documentElement.dataset.theme = saved;
  else saved = null;
  const dark = saved ? saved === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  document.querySelector('meta[name="theme-color"]').content = dark ? "#121212" : "#fafafa";
})();
