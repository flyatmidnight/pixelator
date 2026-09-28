import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        "brand-solid": "var(--color-brand-solid)",
        "brand-solid-hover": "var(--color-brand-solid-hover)",
        "text-primary-on-brand": "var(--color-text-primary-on-brand)",
        "bg-secondary": "var(--color-bg-secondary)",
        "border-primary": "var(--color-border-primary)",
      },
    },
  },
  plugins: [],
};
export default config;
