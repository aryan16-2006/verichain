/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          navy: "#1F3864",
          blue: "#2E75B6",
          green: "#2E7D32",
          red: "#C62828",
          bg: "#F7F8FA",
        }
      },
      fontFamily: {
        sans: ["var(--font-inter)", "sans-serif"],
      },
      borderRadius: {
        brand: "8px",
      }
    },
  },
  plugins: [],
}
