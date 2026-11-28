import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import { AuthProvider } from './auth/AuthContext';
import { restoreDemo } from './demo/demoMode';
import './styles.css';

// Offline cache of the app. When a new version is deployed, it is installed in the background
// and the page reloads by itself: no need to reload twice to see it.
registerSW({ immediate: true });

// A guest who reloads during the demo stays in the demo.
restoreDemo();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </StrictMode>,
);
