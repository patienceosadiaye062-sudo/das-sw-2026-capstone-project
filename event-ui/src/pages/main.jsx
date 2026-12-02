import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { theme } from './theme.js';
import '../theme.css';

for (const [name, value] of Object.entries(theme)) {
  document.documentElement.style.setProperty(name, value);
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
