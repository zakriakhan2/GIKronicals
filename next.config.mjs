/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    // Lets sign-in and other form actions work when the app is opened through a temporary public tunnel.
    serverActions: { allowedOrigins: ["*.trycloudflare.com", "*.ngrok-free.app", "*.ngrok-free.dev", "*.loca.lt"] },
  },
};
export default nextConfig;
