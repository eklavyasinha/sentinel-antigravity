/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#060A12',
        midnight: '#0B111E',
        graphite: '#111927',
        slatepanel: '#162133',
        borderline: '#233248',
        intel: '#06B6D4',
        intelsoft: '#22D3EE',
        amberalert: '#F59E0B',
        crimsonalert: '#EF4444',
        emeraldok: '#10B981',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
}
