/** @type {import('next').NextConfig} */
const nextConfig = {
    env: {
        stackbitPreview: process.env.STACKBIT_PREVIEW
    },
    trailingSlash: true,
    reactStrictMode: true,
    async rewrites() {
        // Puls-App (statische Seite in public/puls/) auch unter /puls/ erreichbar machen
        return {
            beforeFiles: [{ source: '/puls', destination: '/puls/index.html' }]
        };
    },
    swcMinify: true
};

module.exports = nextConfig;
