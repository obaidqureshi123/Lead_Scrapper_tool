/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#F8FAF7",
        surface: "#FFFFFF",
        subtle: "#F0FDF4",
        borderSubtle: "#E2ECE2",
        primary: {
          DEFAULT: "#16A34A",
          hover: "#65A30D",
          soft: "#ECFDF3",
          text: "#166534",
        },
        warmYellow: {
          DEFAULT: "#F59E0B",
          soft: "#FFFBEB",
          text: "#D97706",
        },
        ink: {
          primary: "#0F172A",
          secondary: "#475569",
          onLime: "#0F172A",
        },
      },
      boxShadow: {
        card: "0 2px 10px rgba(22, 42, 18, 0.04)",
      },
      fontFamily: {
        sans: [
          '"Plus Jakarta Sans"',
          "Inter",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "sans-serif",
        ],
        mono: ['"JetBrains Mono"', "ui-monospace", "SFMono-Regular", "monospace"],
      },
    },
  },
  plugins: [],
};
