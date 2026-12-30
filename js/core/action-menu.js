// Rows for the app's action menus (`.action-menu` in css/style.css): one line icon and a label.
// The reader's Story actions menu is static markup in index.html and uses the same icons.
const ICONS = {
  select: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM8 12.3l2.8 2.8 5.2-5.6',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
  share: 'M12 15V3m-4 4 4-4 4 4M5 12v7a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-7',
  delete: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5'
};

// `label` is interface text from the catalogues, never story or learner text.
export function actionMenuButton(icon, label, className) {
  const button = document.createElement('button'); button.type = 'button'; button.className = className;
  button.innerHTML = `<svg class="menu-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[icon]}"/></svg><span>${label}</span>`;
  return button;
}
