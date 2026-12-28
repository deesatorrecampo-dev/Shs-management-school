import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// After a new deployment, an open tab may ask for files that no longer exist: reload once
window.addEventListener('vite:preloadError', (event) => {
  try {
    if (Date.now() - Number(sessionStorage.getItem('gp_reloaded') ?? 0) < 60_000) return;
    sessionStorage.setItem('gp_reloaded', String(Date.now()));
  } catch {
    return;
  }
  event.preventDefault();
  window.location.reload();
});

createRoot(document.getElementById('root')!).render(<App />);
