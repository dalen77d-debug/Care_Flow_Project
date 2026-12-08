/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#24143D',
        brand: { DEFAULT: '#6D28D9', dark: '#5520A8', light: '#F2EAFE', mid: '#D9C4FA' },
        seafoam: { DEFAULT: '#98E8DE', light: '#E8FAF7', dark: '#397F78' },
        surface: '#F8F7FB',
        ok: { DEFAULT: '#178A5B', light: '#E3F5EC' },
        warn: { DEFAULT: '#C26B0A', light: '#FDF0DC' },
        bad: { DEFAULT: '#C23B3B', light: '#FBE6E6' },
      },
      fontFamily: {
        display: ['Poppins', 'system-ui', 'sans-serif'],
        sans: ['Poppins', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 2px 8px rgba(45,27,75,.04), 0 12px 32px rgba(45,27,75,.06)',
        lift: '0 18px 48px rgba(45,27,75,.14)',
      },
    },
  },
  plugins: [],
};
