/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["DM Sans", "sans-serif"],
        display: ["Manrope", "sans-serif"]
      },
      colors: {
        brand: {
          50: "#eff6ff", 100: "#dbeafe", 300: "#93c5fd",
          400: "#60a5fa", 500: "#3b82f6", 600: "#2563eb",
          700: "#1d4ed8", 950: "#080d18"
        }
      },
      boxShadow: {
        glow: "0 0 80px rgba(59,130,246,.22)"
      }
    }
  },
  plugins: []
};
