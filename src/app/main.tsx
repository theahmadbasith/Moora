import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { applyConfig } from '@/lib/app-config';
import { startWebApp } from '@/lib/install';
import './index.css';

applyConfig();
startWebApp();

window.addEventListener('vite:preloadError', () => {
  window.location.reload();
});

createRoot(document.getElementById('root')!).render(<App />);
