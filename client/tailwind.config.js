/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        school: {
          50: '#effaf3', 100: '#d9f3e2', 200: '#b7e7c8', 300: '#86d4a4',
          400: '#4fba7b', 500: '#27985a', 600: '#197a45', 700: '#17613a',
          800: '#164d31', 900: '#133f29'
        }
      }
    }
  },
  plugins: []
};
