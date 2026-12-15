/** @type {import('tailwindcss').Config} */
const withOpacity = (variable) => `rgb(var(${variable}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        surface: withOpacity('--ff-surface-rgb'),
        canvas: withOpacity('--ff-canvas-rgb'),
        'canvas-subtle': withOpacity('--ff-canvas-subtle-rgb'),
        ink: withOpacity('--ff-ink-rgb'),
        secondary: withOpacity('--ff-secondary-rgb'),
        'slate-surface': withOpacity('--ff-slate-surface-rgb'),
        muted: withOpacity('--ff-muted-rgb'),
        line: withOpacity('--ff-line-rgb'),
        'line-strong': withOpacity('--ff-line-strong-rgb'),
        primary: {
          DEFAULT: withOpacity('--ff-primary-rgb'),
          hover: withOpacity('--ff-primary-hover-rgb'),
          tint: withOpacity('--ff-primary-tint-rgb'),
        },
        accent: {
          DEFAULT: withOpacity('--ff-accent-rgb'),
          tint: withOpacity('--ff-accent-tint-rgb'),
        },
        success: withOpacity('--ff-success-rgb'),
        warning: withOpacity('--ff-warning-rgb'),
        danger: withOpacity('--ff-danger-rgb'),
        info: withOpacity('--ff-primary-rgb'),
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      borderRadius: {
        panel: '8px',
        control: '6px',
      },
      boxShadow: {
        subtle: '0 1px 2px rgba(17, 24, 39, 0.05)',
        card: '0 1px 3px rgba(17, 24, 39, 0.06), 0 1px 2px rgba(17, 24, 39, 0.04)',
      },
    },
  },
  plugins: [],
};
