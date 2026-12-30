import {Component, type ReactNode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {ResetPasswordPrompt} from './components/ForgotPassword';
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

// Show the error and a reload button instead of a blank white page.
class Guard extends Component<{children: ReactNode}, {error: string}> {
  state = {error: ''};
  static getDerivedStateFromError(error: unknown) {
    return {error: String(error)};
  }
  render() {
    if (!this.state.error) return (this as unknown as {props: {children: ReactNode}}).props.children;
    return (
      <div style={{padding: 24, fontFamily: 'sans-serif'}}>
        <p><b>The page did not load.</b> Screenshot this and send it to the admin.</p>
        <p style={{fontSize: 12}}>{this.state.error}</p>
        <button onClick={() => window.location.reload()}>Reload</button>
      </div>
    );
  }
}

createRoot(document.getElementById('root')!).render(<Guard><App /><ResetPasswordPrompt /></Guard>);
