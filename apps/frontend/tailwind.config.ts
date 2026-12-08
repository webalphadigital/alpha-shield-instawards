import type { Config } from "tailwindcss";

// Theme-aware palette: every color reads a CSS variable defined per theme in globals.css.
const scale = (name: string, steps: number[]) => Object.fromEntries(steps.map((s) => [s, `rgb(var(--${name}-${s}) / <alpha-value>)`]));
const S = [100, 200, 300, 400, 500, 600];

export default {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        white: "rgb(var(--fg) / <alpha-value>)",
        slate: scale("slate", S),
        cyan: scale("accent", S),
        violet: scale("primary", S),
        emerald: scale("emerald", S),
        amber: scale("amber", S),
        orange: scale("orange", S),
        red: scale("red", S),
        surface: "rgb(var(--surface) / <alpha-value>)",
        page: "rgb(var(--bg) / <alpha-value>)",
      },
      fontFamily: { sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"] },
    },
  },
  plugins: [],
} satisfies Config;
