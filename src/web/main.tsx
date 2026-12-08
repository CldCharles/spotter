import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import { AuthProvider } from './auth/AuthContext';
import { restoreDemo } from './demo/demoMode';
import { applyLanguage, loadLanguage } from './i18n/i18n';
import { LanguageProvider } from './i18n/LanguageContext';
import './styles.css';

// Offline cache of the app. When a new version is deployed, it is installed in the background
// and the page reloads by itself: no need to reload twice to see it.
registerSW({ immediate: true });

// The language chosen in Mon compte, else the phone's: set before anything is drawn or demo
// data is written in it.
applyLanguage(loadLanguage());

// A guest who reloads during the demo stays in the demo.
restoreDemo();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LanguageProvider>
      <AuthProvider>
        <App />
      </AuthProvider>
    </LanguageProvider>
  </StrictMode>,
);
