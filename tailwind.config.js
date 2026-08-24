/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{html,js,tsx,ts,jsx}"],
  // Class-based rather than media-based, so the Appearance setting can override
  // the OS preference instead of only following it.
  darkMode: 'class',
  theme: {
    extend: {},
  },
  plugins: [],
};