import React from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/elite.css';
import PosApp from './PosApp';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <PosApp />
  </React.StrictMode>
);
