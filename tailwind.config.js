/** An eased black fade from 80% opacity to clear, as a "scrim gradient": position and share of the start alpha. */
const SCRIM_EASE = [[0, 1], [19, 0.738], [34, 0.541], [47, 0.382], [56.5, 0.278], [65, 0.194], [73, 0.126],
  [80.2, 0.075], [86.1, 0.042], [91, 0.021], [95.2, 0.008], [98.2, 0.002], [100, 0]];
const titleScrim = (direction) =>
  `linear-gradient(${direction}, ${SCRIM_EASE.map(([at, share]) => `rgb(0 0 0 / ${(0.8 * share).toFixed(4)}) ${at}%`).join(', ')})`;

/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ["class"],
  content: [
    './pages/**/*.{js,jsx,ts,tsx}',
    './components/**/*.{js,jsx,ts,tsx}',
    './app/**/*.{js,jsx,ts,tsx}',
    './src/**/*.{js,jsx,ts,tsx}',
    // Streamdown styles its markdown output with Tailwind classes that live only in its own bundle. Without
    // this, any utility we don't also use in src/ is never generated and the class is inert — which silently
    // flattened `#`/`###` headings to body size and left blockquotes with no indent or quote bar.
    // Prescribed by Streamdown's README (shown there in Tailwind v4 `@source` form; this is the v3 equivalent).
    './node_modules/streamdown/dist/*.js',
  ],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      // One device pixel, whatever the display is scaled to — `h-hairline` / `w-hairline` for a rule that
      // must not come out a half-shade thicker in one place than another. `--dpr` is published by
      // `lib/devicePixelGrid`; the fallback keeps the line a whole pixel before it lands.
      spacing: {
        hairline: 'calc(1px / var(--dpr, 1))',
      },
      // The shade behind a name laid over art, darkest at the name. Eased rather than linear: a straight
      // ramp ends in a visible line where it meets the art, and steps into bands over dark art.
      backgroundImage: {
        'title-scrim': titleScrim('to top'),
        'title-scrim-top': titleScrim('to bottom'),
      },
      // The whole app follows the Font setting via --app-font (defined in index.css :root, overridden
      // inline by the setting). Preflight applies fontFamily.sans to <html>, so this themes everything.
      fontFamily: {
        sans: ['var(--app-font)', 'sans-serif'],
      },
      // Role-named type scale. A class says what the text *is*, not how big it is, so a size can be
      // retuned in one place and helper text is distinguishable from a deliberately compact control
      // (density lives on the control's `size` variant instead — see button/input). Values match the
      // stock Tailwind sizes already in use, so naming a role never moves a pixel.
      // tailwind-merge must be taught these keys too, or it files them under text-color (see lib/utils).
      // Each role's line height rides --fm-line-height (the Customize dialog's per-font line-height
      // slider, 1 = the stock value), so tuning a font's rhythm reaches every role at once.
      fontSize: {
        hero: ["clamp(2.25rem, 5.9vw, 3.75rem)", { lineHeight: "calc(1.25em * var(--fm-line-height, 1))" }],    // a world's name over its full-screen image
        banner: ["clamp(1.875rem, 4.7vw, 3rem)", { lineHeight: "calc(1.25em * var(--fm-line-height, 1))" }],    // any other title over a full-screen image
        display: ["1.5rem", { lineHeight: "calc(2rem * var(--fm-line-height, 1))" }],      // card titles, page headers
        heading: ["1.25rem", { lineHeight: "calc(1.75rem * var(--fm-line-height, 1))" }],  // section headers
        title: ["1.125rem", { lineHeight: "calc(1.75rem * var(--fm-line-height, 1))" }],   // dialog/modal titles
        body: ["1rem", { lineHeight: "calc(1.5rem * var(--fm-line-height, 1))" }],         // reading copy
        label: ["0.875rem", { lineHeight: "calc(1.25rem * var(--fm-line-height, 1))" }],   // form controls and their labels
        helper: ["0.875rem", { lineHeight: "calc(1.25rem * var(--fm-line-height, 1))" }],  // descriptions, hints, inline errors
        meta: ["0.75rem", { lineHeight: "calc(1rem * var(--fm-line-height, 1))" }],        // counts, timestamps, badges
      },
      // Semibold and bold follow the Customize dialog's bold-weight slider (a font whose 600 reads
      // quiet can be raised); bold stays a step above semibold, capped by the font's axis.
      fontWeight: {
        semibold: "var(--fm-weight-semibold, 600)",
        bold: "var(--fm-weight-bold, 700)",
      },
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        // Deep red for solid destructive chips (button/badge fills) where white text sits on top; the
        // bright --destructive is tuned for ink (text/icons/bars) instead. See index.css.
        "destructive-fill": "hsl(var(--destructive-fill))",
        success: {
          DEFAULT: "hsl(var(--success))",
          foreground: "hsl(var(--success-foreground))",
        },
        warning: {
          DEFAULT: "hsl(var(--warning))",
          foreground: "hsl(var(--warning-foreground))",
        },
        info: {
          DEFAULT: "hsl(var(--info))",
          foreground: "hsl(var(--info-foreground))",
        },
        // The theme's dialogue hue, without the player's Quote Color override. See index.css.
        dialogue: "hsl(var(--dialogue))",
        // The contest podium's three metals. One set across every theme — see index.css.
        gold: "hsl(var(--gold))",
        silver: "hsl(var(--silver))",
        bronze: "hsl(var(--bronze))",
        // Supporter Flair tiers: badge tint, name color, and Profile Image ring. One set across every theme.
        supporter: {
          DEFAULT: "hsl(var(--supporter))",
          plus: "hsl(var(--supporter-plus))",
          top: "hsl(var(--supporter-top))",
        },
        // The filled heart on a liked listing. Deliberately one pink across every theme — see index.css.
        like: "hsl(var(--like))",
        // Routine actions: Stay, Wander, Patrol bands and swatches.
        routine: {
          stay: "hsl(var(--routine-stay))",
          wander: "hsl(var(--routine-wander))",
          patrol: "hsl(var(--routine-patrol))",
        },
        overlay: "hsl(var(--overlay))",
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
      },
    },
  },
  plugins: [
    require("tailwindcss-animate"),
    // `popup-open`: a trigger whose menu or popover is open. `pressed`: held down, or popup-open.
    require("tailwindcss/plugin")(({ addVariant }) => {
      addVariant("popup-open", "&[aria-haspopup][data-state=open]");
      addVariant("pressed", ["&:active", "&[aria-haspopup][data-state=open]"]);
    }),
  ],
}