export const defaultPreferences = {
  'theme': 'dark',
  'font-size': 'medium',
  'accent': '#63B3ED',
  'glow': 'on',
  'fp-room': '#F2D06B',
  'fp-corridor': '#9E9E9E',
  'fp-frame': '#FFFFFF',
  'status-available': '#48BB78',
  'status-occupied': '#ED8936',
  'status-maintenance': '#3D1C1C',
};

const textPreferences = {
  theme: ['dark', 'light'],
  'font-size': ['small', 'medium', 'large'],
  glow: ['on', 'off'],
};

export function readPreferences() {
  return Object.fromEntries(Object.entries(defaultPreferences).map(([key, fallback]) => {
    const value = localStorage.getItem(`hk-${key}`);
    const valid = textPreferences[key]?.includes(value) ?? /^#[\da-f]{6}$/i.test(value);
    return [key, valid ? value : fallback];
  }));
}

export function applyPreferences(preferences) {
  const root = document.documentElement;
  root.dataset.theme = preferences.theme;
  root.dataset.fontSize = preferences['font-size'];
  root.dataset.glow = preferences.glow;
  for (const key of Object.keys(defaultPreferences)) {
    if (textPreferences[key]) continue;
    root.style.setProperty(`--${key}`, preferences[key]);
  }
}
