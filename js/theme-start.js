// Runs in <head>, before the first paint: sets the saved theme so the page never shows the other theme's colours.
// A classic script, because modules run only after the page is parsed and may already be painted. js/main.js then
// applies the theme again through js/core/theme.js; tests/theme.mjs keeps the two in agreement.
(() => {
  let theme;
  try {
    const file = window.AndroidStorage ? window.AndroidStorage.readFile('data/settings.json') : localStorage.getItem('file:data/settings.json');
    theme = JSON.parse(file).theme;
  } catch { /* No readable settings: the default, dark. */ }
  const light = theme === 'light' || theme === 'system' && window.matchMedia('(prefers-color-scheme: light)').matches;
  const mode = light ? 'light' : 'dark';
  document.documentElement.dataset.theme = mode;
  document.documentElement.style.colorScheme = mode;
  document.querySelector('meta[name="theme-color"]').setAttribute('content', light ? '#f4f7fb' : '#090d16');
})();
