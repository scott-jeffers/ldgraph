import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/instrument-sans/400.css';
import '@fontsource/instrument-sans/500.css';
import '@fontsource/instrument-sans/600.css';
import '@fontsource/instrument-sans/700.css';
import '@fontsource/atkinson-hyperlegible/400.css';
import '@fontsource/atkinson-hyperlegible/700.css';
import '@fontsource/figtree/400.css';
import '@fontsource/figtree/500.css';
import '@fontsource/figtree/600.css';
import '@fontsource/figtree/700.css';
import '@fontsource/public-sans/400.css';
import '@fontsource/public-sans/500.css';
import '@fontsource/public-sans/600.css';
import '@fontsource/public-sans/700.css';
import './index.css';
import './themes.css';
import { applyTheme, initialTheme } from './theme';
import { startApp } from './pwa';
import { loadSavedProject } from './model/store';
import { installContextMenus } from './menu/menu';
import { installZoom } from './ui/zoom';

import App from './App';

applyTheme(initialTheme());
installContextMenus();
installZoom();
// The kept project loads from IndexedDB before the first render, so the app opens on it.
void loadSavedProject().then(async () => {
  await startApp();
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
