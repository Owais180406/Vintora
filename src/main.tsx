import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Google Maps Platform demo-key quota defense (Case A)
(function installGmpQuotaDefense() {
  if (typeof window === 'undefined') return;
  const emitQuotaExceeded = () => {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  };
  (window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => {
    emitQuotaExceeded();
  };
  const originalConsoleError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    const joined = args.map((a) => (typeof a === 'string' ? a : String(a))).join(' ');
    if (
      joined.includes('OverQuotaMapError') ||
      joined.includes('QuotaExceededError') ||
      joined.includes('OVER_QUERY_LIMIT') ||
      joined.includes('RESOURCE_EXHAUSTED')
    ) {
      emitQuotaExceeded();
    }
    originalConsoleError(...args);
  };
})();

createRoot(document.getElementById('root')!).render(<App />);
