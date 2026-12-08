import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@sela/ui/glass.css';
import './styles/app.css';
import { App } from './App';
import { AppServicesProvider } from './providers/AppServicesContext';
import { registerServiceWorker } from './pwa/registerSw';

registerServiceWorker();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppServicesProvider>
      <App />
    </AppServicesProvider>
  </StrictMode>
);
