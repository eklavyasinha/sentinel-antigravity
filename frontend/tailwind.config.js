/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#05080F',
        midnight: '#090F1B',
        graphite: '#0E1626',
        slatepanel: '#131D31',
        hairline: '#1D293E',
        ink: '#EAE8E3',
        inkmuted: '#94A3B8',
        intel: '#38BDF8',
        inteldeep: '#0284C7',
        amberalert: '#F59E0B',
        crimsonalert: '#EF4444',
        emeraldok: '#10B981',
      },
      fontFamily: {
        display: ['"Space Grotesk"', 'Inter', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
}
