import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { applyConfig } from '@/lib/app-config';
import './index.css';

applyConfig();

window.addEventListener('vite:preloadError', () => {
  window.location.reload();
});

createRoot(document.getElementById('root')!).render(<App />);
