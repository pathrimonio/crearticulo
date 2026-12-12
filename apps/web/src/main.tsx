import './almacenSeguro.ts';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import './index.css';

// Safari en el iPhone solo muestra el estado "tocado" (:active) de los botones si la página escucha los toques.
document.addEventListener('touchstart', () => undefined, { passive: true });

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
