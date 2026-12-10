import React from 'react';
import { createRoot } from 'react-dom/client';
import { ChakraProvider } from '@chakra-ui/react';
import '../styles/elite.css';
import farmaChakraTheme from '../shared/chakraTheme';
import PosApp from './PosApp';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ChakraProvider theme={farmaChakraTheme} resetCSS={false}>
      <PosApp />
    </ChakraProvider>
  </React.StrictMode>
);
