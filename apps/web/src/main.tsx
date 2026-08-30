import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { StatusPage } from './health/StatusPage';
import './index.css';

const container = document.getElementById('root');
if (!container) throw new Error('#root não encontrado no index.html');

createRoot(container).render(
  <StrictMode>
    <StatusPage />
  </StrictMode>,
);
