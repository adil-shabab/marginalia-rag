/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        // Semantic tokens backed by CSS variables so dark mode is one class switch.
        paper: "rgb(var(--paper) / <alpha-value>)",
        sheet: "rgb(var(--sheet) / <alpha-value>)",
        ink: "rgb(var(--ink) / <alpha-value>)",
        slate: "rgb(var(--slate) / <alpha-value>)",
        rule: "rgb(var(--rule) / <alpha-value>)",
        cobalt: "rgb(var(--cobalt) / <alpha-value>)",
        marker: "rgb(var(--marker) / <alpha-value>)",
        danger: "rgb(var(--danger) / <alpha-value>)",
        ok: "rgb(var(--ok) / <alpha-value>)",
      },
      fontFamily: {
        display: ['"Bricolage Grotesque Variable"', "system-ui", "sans-serif"],
        sans: ['"Atkinson Hyperlegible"', "system-ui", "sans-serif"],
      },
      borderRadius: { panel: "14px", field: "8px" },
      keyframes: {
        draw: { "0%": { backgroundSize: "0% 100%" }, "100%": { backgroundSize: "100% 100%" } },
        "slide-in": { "0%": { transform: "translateX(24px)", opacity: "0" }, "100%": { transform: "none", opacity: "1" } },
        pulse2: { "0%,100%": { opacity: "1" }, "50%": { opacity: ".35" } },
      },
      animation: {
        draw: "draw 700ms cubic-bezier(.6,.1,.2,1) 150ms both",
        "slide-in": "slide-in 220ms ease-out both",
        pulse2: "pulse2 1.4s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
