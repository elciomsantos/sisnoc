import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Severidades P1-P4 (SPEC-02/03) — uso consistente em badges/cards.
        severity: {
          p1: "#dc2626",
          p2: "#ea580c",
          p3: "#ca8a04",
          p4: "#2563eb",
        },
      },
    },
  },
  plugins: [],
};

export default config;
