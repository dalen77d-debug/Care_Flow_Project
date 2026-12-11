/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: 'rgb(var(--color-heading-rgb) / <alpha-value>)',
        brand: { DEFAULT: 'rgb(var(--color-primary-rgb) / <alpha-value>)', dark: 'rgb(var(--color-primary-hover-rgb) / <alpha-value>)', light: 'rgb(var(--color-primary-light-rgb) / <alpha-value>)', mid: 'rgb(var(--color-primary-border-rgb) / <alpha-value>)' },
        seafoam: { DEFAULT: 'rgb(var(--color-secondary-rgb) / <alpha-value>)', light: 'rgb(var(--color-secondary-light-rgb) / <alpha-value>)', dark: 'rgb(var(--color-secondary-dark-rgb) / <alpha-value>)' },
        accent: 'rgb(var(--color-accent-rgb) / <alpha-value>)',
        surface: 'rgb(var(--color-background-rgb) / <alpha-value>)',
        sidebar: 'rgb(var(--color-sidebar-rgb) / <alpha-value>)',
        line: 'var(--color-border)',
        table: 'var(--color-table-header)',
        ok: { DEFAULT: 'var(--color-status-ok)', light: '#EFF4E5' },
        warn: { DEFAULT: 'var(--color-status-warn)', light: '#FFF0E8' },
        bad: { DEFAULT: 'var(--color-status-bad)', light: '#F6E8E4' },
        info: { DEFAULT: 'var(--color-status-info)', light: '#FFFAE1' },
        card: 'var(--color-card)',
        'sidebar-highlight': 'var(--color-sidebar-highlight)',
      },
      fontFamily: {
        display: ['Poppins', 'system-ui', 'sans-serif'],
        sans: ['Poppins', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 2px 8px rgba(80,5,0,.04), 0 12px 32px rgba(80,5,0,.06)',
        lift: '0 18px 48px rgba(80,5,0,.14)',
      },
    },
  },
  plugins: [],
};
