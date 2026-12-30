import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './lib/**/*.{ts,tsx}',
  ],
  theme: {
    // square corners and flat surfaces everywhere; `full` stays for dots and pills
    borderRadius: { none: '0', sm: '0', DEFAULT: '0', md: '0', lg: '0', xl: '0', '2xl': '0', '3xl': '0', full: '9999px' },
    boxShadow: { none: 'none', sm: 'none', DEFAULT: 'none', md: 'none', lg: 'none', xl: 'none', '2xl': 'none' },
    extend: {
      colors: {
        '538-orange':  'var(--color-accent)',  // navy in light, crimson in dark
        '538-blue':    'var(--color-accent)',  // same
        '538-red':     '#B20D30',
        '538-green':   '#3A7A3A',
        '538-bg':      'var(--color-bg)',
        '538-border':  'var(--color-border)',
        '538-text':    'var(--color-text)',
        '538-muted':   'var(--color-muted)',
        '538-header':  'var(--color-hover)',
      },
      fontFamily: {
        sans:     ['var(--font-sans)'],
        mono:     ['var(--font-mono)'],
      },
      fontSize: {
        '2xs': ['0.65rem', { lineHeight: '1rem' }],
      },
    },
  },
  plugins: [],
}

export default config
