/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        serif: ['"Cormorant Garamond"', "Georgia", "serif"],
        sans: ['"Plus Jakarta Sans"', "Inter", "system-ui", "-apple-system", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "SFMono-Regular", "monospace"],
      },
      keyframes: {
        auroraDriftA: {
          "0%": { transform: "translate3d(0px, 0px, 0) scale(1)" },
          "100%": { transform: "translate3d(40px, 28px, 0) scale(1.08)" },
        },
        auroraDriftB: {
          "0%": { transform: "translate3d(0px, 0px, 0) scale(1)" },
          "100%": { transform: "translate3d(-36px, 32px, 0) scale(1.06)" },
        },
        auroraDriftC: {
          "0%": { transform: "translate3d(0px, 0px, 0) scale(1)" },
          "100%": { transform: "translate3d(24px, -28px, 0) scale(1.09)" },
        },
      },
      animation: {
        "aurora-a": "auroraDriftA 22s ease-in-out infinite alternate",
        "aurora-b": "auroraDriftB 24s ease-in-out infinite alternate",
        "aurora-c": "auroraDriftC 26s ease-in-out infinite alternate",
      },
    },
  },
  plugins: [],
};
