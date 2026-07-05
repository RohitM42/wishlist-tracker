import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: {
          950: "#0a0d12",
          900: "#0f141b",
          850: "#141b24",
          800: "#1a222e",
          700: "#243040",
          600: "#33435a",
          500: "#4d6076",
          400: "#7189a0",
          300: "#9db1c5",
          200: "#c7d4e2",
          100: "#e8eef5",
        },
        mint: {
          300: "#7ef5c3",
          400: "#4ce9a6",
          500: "#22d98b",
          600: "#14b874",
        },
        coral: {
          400: "#ff7a6e",
          500: "#f9564a",
        },
        amber2: {
          400: "#ffc35c",
        },
      },
      fontFamily: {
        display: ["var(--font-display)", "system-ui", "sans-serif"],
        body: ["var(--font-body)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      boxShadow: {
        card: "0 1px 0 0 rgba(255,255,255,0.04) inset, 0 8px 24px -12px rgba(0,0,0,0.6)",
        glow: "0 0 24px -6px rgba(34,217,139,0.35)",
      },
      keyframes: {
        rise: {
          "0%": { opacity: "0", transform: "translateY(8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        pulseDot: {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.35" },
        },
      },
      animation: {
        rise: "rise 0.35s ease-out both",
        pulseDot: "pulseDot 1.6s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
