/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./options.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#142238",
        muted: "#68758a",
        canvas: "#f5f7fb",
        accent: "#5578e8",
        mint: "#dff3ec",
      },
      boxShadow: {
        soft: "0 16px 40px rgba(20, 34, 56, 0.08)",
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
