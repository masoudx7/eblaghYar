import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {Capacitor} from '@capacitor/core';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import { initBilling } from './services/billing' // 👈 خط جدید ۱: ایمپورت کردن
import { checkAndTriggerDueReminders } from './utils/pwaNotifications';

initBilling()

if (!Capacitor.isNativePlatform() && typeof window !== 'undefined') {
  registerSW({ immediate: true });
  setTimeout(() => {
    void checkAndTriggerDueReminders();
  }, 2000);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
