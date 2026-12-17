import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

// The navigator's width, set before the first paint so the start screen's panel matches it.
try {
  const w = Number(JSON.parse(localStorage.getItem('ldgraph.nav') || '{}').width);
  if (w) document.documentElement.style.setProperty('--nav-w', `${Math.max(200, Math.min(480, Math.round(w)))}px`);
} catch {
  /* no stored width */
}
import { fontFaceCss } from './graph/fonts';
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
import './mobile.css';
import { applyTheme, initialTheme } from './theme';
import { startApp } from './pwa';
import { loadLibrary, openShareFromAddress } from './io/library';
import { LinkAskDialog } from './components/LinkAskDialog';
import { DigitizeHost } from './digitize/Host';
import { useUI } from './model/ui';
import { installContextMenus } from './menu/menu';
import { installZoom } from './ui/zoom';
import { installViewportHeight } from './ui/formFactor';

import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HelpPanel } from './help/HelpPanel';
import { Tour } from './components/Tour';
import { LearnPanel } from './learn/LearnPanel';

// Free twins of the graph fonts (see graph/fonts.ts), fetched only when a graph uses one.
{
  const st = document.createElement('style');
  st.dataset.graphFonts = '';
  st.textContent = fontFaceCss(import.meta.env.BASE_URL);
  document.head.appendChild(st);
}

applyTheme(initialTheme());
installContextMenus();
installZoom();
installViewportHeight();
// The project library loads from IndexedDB before the first render.
// A share link carries a project after the '#': show it, view only.
const openShared = async () => {
  const problem = await openShareFromAddress();
  if (problem) useUI.getState().toast(problem);
  else if (location.hash) useUI.getState().setHome(false);
};
window.addEventListener('hashchange', () => void openShared());
void loadLibrary().then(async () => {
  await openShared();
  await startApp();
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
        <HelpPanel />
        <Tour />
        <LearnPanel />
        <LinkAskDialog />
        <DigitizeHost />
      </ErrorBoundary>
    </StrictMode>,
  );
});
