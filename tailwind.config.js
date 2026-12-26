/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Noto Sans Thai"', '"Sarabun"', 'system-ui', 'sans-serif'],
        display: ['"Kanit"', '"Noto Sans Thai"', 'system-ui', 'sans-serif'],
      },
      colors: {
        problem: {
          DEFAULT: '#E11D48',
          light: '#FFF1F2',
          border: '#FDA4AF',
        },
        solved: {
          DEFAULT: '#059669',
          light: '#ECFDF5',
          border: '#6EE7B7',
        },
        mascot: {
          DEFAULT: '#38BDF8',
          deep: '#0284C7',
        },
      },
      boxShadow: {
        card: '0 8px 24px -6px rgba(15, 23, 42, 0.18), 0 2px 6px -1px rgba(15, 23, 42, 0.1)',
        'card-hover': '0 18px 34px -8px rgba(15, 23, 42, 0.25), 0 6px 12px -2px rgba(15, 23, 42, 0.12)',
      },
    },
  },
  plugins: [],
};
