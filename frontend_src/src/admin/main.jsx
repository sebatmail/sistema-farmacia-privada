import React from 'react';
import { createRoot } from 'react-dom/client';
import { ChakraProvider } from '@chakra-ui/react';
import '../styles/elite.css';
import farmaChakraTheme from '../shared/chakraTheme';
import AdminApp from './AdminApp';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ChakraProvider theme={farmaChakraTheme} resetCSS={false}>
      <AdminApp />
    </ChakraProvider>
  </React.StrictMode>
);
