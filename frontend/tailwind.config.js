/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        cream: '#FAF6EC',
        paper: '#F4EFE4',
        cardpaper: '#FBF8F1',
        stonewarm: '#EFE9DB',
        ink: '#1C1A17',
        inksoft: '#46423A',
        inkmuted: '#6F6A5E',
        ocean: '#00254D',
        oceanmid: '#05192C',
        oceandeep: '#01070E',
        foam: '#EAF4FB',
        sentinelred: '#FA0E1C',
        sentinelreddark: '#B8000C',
        charcoal: '#141414',
      },
      fontFamily: {
        serif: ['"EB Garamond"', 'Garamond', 'Georgia', 'serif'],
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
}
