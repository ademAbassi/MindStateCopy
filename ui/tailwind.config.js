/** @type {import('tailwindcss').Config} */
export default {
    darkMode: "class",
    content: [
        "./index.html",
        "./src/**/*.{js,ts,jsx,tsx}",
    ],
    theme: {
        extend: {
            colors: {
                background: "#050510",      // deep neural background
                surface: "#0c0c1c",         // layer for cards
                primary: "#00f5ff",         // neural cyan
                secondary: "#8b5cf6",       // iris purple
                accent: "#ff2eea",          // magenta synapse
                text: "#e2e8f0",            // soft light text
            },
            fontFamily: {
                inter: ["Inter", "sans-serif"],
            },
            boxShadow: {
                glow: "0 0 30px rgba(0, 245, 255, 0.4)",
            },
            backgroundImage: {
                "neural-gradient":
                    "radial-gradient(circle at 30% 20%, rgba(0,245,255,0.15) 0%, transparent 40%), radial-gradient(circle at 70% 80%, rgba(255,46,234,0.15) 0%, transparent 40%), linear-gradient(135deg, #050510 0%, #0c0c1c 100%)",
            },
            animation: {
                "pulse-slow": "pulse 4s ease-in-out infinite",
            },
        },
    },
    plugins: [],
};
