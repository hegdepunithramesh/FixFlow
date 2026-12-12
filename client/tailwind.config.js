/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#F7F8FA',
        surface: '#FFFFFF',
        ink: '#16181D',
        secondary: '#414756',
        muted: '#6B7280',
        line: '#E3E6EC',
        primary: {
          DEFAULT: '#2457C5',
          hover: '#1D47A0',
          tint: '#EEF3FF',
        },
        success: '#1F8A5B',
        warning: '#B4681A',
        danger: '#C0392B',
        info: '#2B6CB0',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Plus Jakarta Sans', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      borderRadius: {
        panel: '6px',
        control: '4px',
      },
      boxShadow: {
        subtle: '0 1px 2px rgba(16, 24, 40, 0.06)',
      },
    },
  },
  plugins: [],
};
