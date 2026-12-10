import { extendTheme } from '@chakra-ui/react';

const farmaChakraTheme = extendTheme({
  config: {
    initialColorMode: 'light',
    useSystemColorMode: false
  },
  fonts: {
    heading: `'Space Grotesk', 'Plus Jakarta Sans', system-ui, sans-serif`,
    body: `'Plus Jakarta Sans', system-ui, -apple-system, sans-serif`,
    mono: `'JetBrains Mono', ui-monospace, monospace`
  },
  colors: {
    emerald: {
      50: '#ecfdf5',
      100: '#d1fae5',
      200: '#a7f3d0',
      300: '#6ee7b7',
      400: '#34d399',
      500: '#10b981',
      600: '#059669',
      700: '#047857',
      800: '#065f46',
      900: '#064e3b'
    }
  },
  components: {
    Tooltip: {
      baseStyle: {
        borderRadius: 'lg',
        px: 3,
        py: 1.5,
        fontSize: '11px',
        fontWeight: '600',
        boxShadow: 'lg'
      }
    },
    Badge: {
      baseStyle: {
        borderRadius: 'md',
        textTransform: 'uppercase',
        letterSpacing: '0.03em'
      }
    },
    Modal: {
      baseStyle: {
        dialog: {
          borderRadius: '24px'
        }
      }
    }
  }
});

export default farmaChakraTheme;
