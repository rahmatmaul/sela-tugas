import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { NotchRoot } from './notch/NotchRoot';
import './notch/notch.css';
import { DesktopServicesProvider } from './providers/DesktopServicesContext';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DesktopServicesProvider>
      <NotchRoot />
    </DesktopServicesProvider>
  </StrictMode>
);
