/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#04060c",
        navy: "#08101f",
        panel: "#0b1630",
        raised: "#112046",
        line: "#1b2b4d",
        muted: "#8a9bbd",
        brand: { DEFAULT: "#3b82f6", soft: "#7db3fb" },
        real: "#34d399",
        fake: "#f87171",
        warn: "#fbbf24",
      },
      fontFamily: {
        sans: ['"IBM Plex Sans"', "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
        mono: ['"IBM Plex Mono"', "ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
    },
  },
  plugins: [],
};
