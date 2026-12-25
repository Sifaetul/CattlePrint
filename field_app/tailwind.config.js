/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"IBM Plex Sans"', '"Noto Sans Bengali"', 'system-ui', '-apple-system', 'sans-serif'],
        bangla: ['"Noto Sans Bengali"', '"IBM Plex Sans"', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        canvas: '#F6F7F5',
        surface: '#FFFFFF',
        surfaceMuted: '#EEF1ED',
        hairline: '#E1E6E0',
        emeraldBrand: {
          50: '#ECFDF5',
          100: '#D1FAE5',
          500: '#10B981',
          600: '#059669',
          700: '#0B6E4F',
          800: '#065F46',
          900: '#064E3B',
        },
      },
      boxShadow: {
        'card': '0 1px 3px rgba(15, 23, 42, 0.05), 0 1px 2px rgba(15, 23, 42, 0.03)',
        'elevated': '0 10px 28px -8px rgba(15, 23, 42, 0.12)',
      },
    },
  },
  plugins: [],
};
