/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // These tokens are driven by CSS variables so every page shares one
        // palette and dark mode stays perfectly consistent.
        canvas: 'rgb(var(--canvas) / <alpha-value>)',
        surface: 'rgb(var(--surface) / <alpha-value>)',
        elevated: 'rgb(var(--elevated) / <alpha-value>)',
        ink: {
          DEFAULT: 'rgb(var(--ink) / <alpha-value>)',
          soft: 'rgb(var(--ink-soft) / <alpha-value>)',
        },
        line: 'rgb(var(--line) / <alpha-value>)',
        success: 'rgb(var(--success) / <alpha-value>)',
        warning: 'rgb(var(--warning) / <alpha-value>)',
        error: 'rgb(var(--error) / <alpha-value>)',
        info: 'rgb(var(--info) / <alpha-value>)',
        // Fixed brand colours. Pine stays deep green in both themes so the
        // hero, footer and host console keep their identity.
        pine: {
          DEFAULT: '#0E1F17',
          light: '#163026',
        },
        lime: {
          DEFAULT: '#CDF564',
          soft: '#E2FBA6',
          dark: '#A8D92F',
        },
      },
      // Two families, two jobs. Manrope carries headlines (it stays readable at
      // display sizes and has a slightly geometric voice); Inter carries every
      // label, table and paragraph, where its tall x-height wins.
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['Manrope', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        // Editorial serif is reserved for the homepage hero and other display
        // moments; dashboards and forms stay on the sans stack.
        editorial: ['Playfair Display', 'Georgia', 'ui-serif', 'serif'],
      },
      // Shadow values live in index.css so light and dark can differ.
      boxShadow: {
        card: 'var(--shadow-card)',
        soft: 'var(--shadow-soft)',
        lift: 'var(--shadow-lift)',
      },
      borderRadius: {
        '4xl': '2rem',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'scale-in': {
          '0%': { opacity: '0', transform: 'scale(0.98) translateY(6px)' },
          '100%': { opacity: '1', transform: 'scale(1) translateY(0)' },
        },
      },
      animation: {
        'fade-up': 'fade-up 280ms cubic-bezier(0.2, 0, 0, 1) both',
        'fade-in': 'fade-in 220ms ease-out both',
        'scale-in': 'scale-in 220ms cubic-bezier(0.2, 0, 0, 1) both',
      },
    },
  },
  plugins: [],
};
