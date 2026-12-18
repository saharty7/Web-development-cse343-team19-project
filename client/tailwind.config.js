const color = (name) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        cream: color("cream"),
        sand: color("sand"),
        ink: color("ink"),
        muted: color("muted"),
        brand: { DEFAULT: color("brand"), dark: color("brand-hover") },
      },
      backgroundColor: { white: color("surface") },
      textColor: { brand: { DEFAULT: color("accent"), dark: color("accent-hover") } },
    },
  },
  plugins: [],
};
