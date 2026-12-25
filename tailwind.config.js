// Marble greys and Narmada teal replace Tailwind's gray and blue, so existing utilities pick them up.
export default {
    content: ['./index.html', './enhancements.js'],
    darkMode: 'class',
    theme: {
        // Desktop uses the phone layout: with no breakpoints, sm:, md: and lg: classes produce no CSS.
        // Delete this line to bring the wide layout back.
        screens: {},
        extend: {
            fontFamily: { sans: ['"Anek Latin"', 'system-ui', 'sans-serif'] },
            colors: {
                gray: { 50: '#f6f8f8', 100: '#ebf0f0', 200: '#d9e1e1', 300: '#bcc9ca', 400: '#93a5a7', 500: '#5b6e71', 600: '#465a5d', 700: '#2c464c', 800: '#143038', 900: '#0b2229', 950: '#07181d' },
                blue: { 50: '#e9f4f3', 100: '#d0e8e5', 200: '#a5d2ce', 300: '#7fc0bb', 400: '#439594', 500: '#25797b', 600: '#166267', 700: '#114e54', 800: '#0f3f45', 900: '#0c3339', 950: '#082227' },
            },
        },
    },
};
