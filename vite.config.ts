import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig, loadEnv } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  const isProduction = mode === 'production';

  return {
    plugins: [react(), tailwindcss()],
    build: {
      outDir: 'dist',
      emptyOutDir: true,
      chunkSizeWarningLimit: 1000,
      rollupOptions: {
        external: ['canvg', 'dompurify'],
        output: {
          manualChunks(id) {
            // Firebase
            if (id.includes('node_modules/firebase')) return 'firebase';
            if (id.includes('node_modules/firebase-admin')) return 'firebase-admin';

            // React core
            if (id.includes('node_modules/react-router')) return 'react-router';
            if (id.includes('node_modules/react-dom')) return 'react-dom';
            if (id.includes('node_modules/react')) return 'react';

            // PDF tools
            if (id.includes('node_modules/jspdf') ||
                id.includes('node_modules/jspdf-autotable') ||
                id.includes('node_modules/html2canvas')) return 'pdf';

            // Charts
            if (id.includes('node_modules/recharts')) return 'recharts';

            // UI / icons
            if (id.includes('node_modules/lucide-react')) return 'lucide';
            if (id.includes('node_modules/motion')) return 'motion';

            // QR
            if (id.includes('node_modules/html5-qrcode') ||
                id.includes('node_modules/qrcode.react')) return 'qr';

            // Google AI
            if (id.includes('node_modules/@google/genai')) return 'genai';

            // Stripe
            if (id.includes('node_modules/stripe')) return 'stripe';

            // Date utils
            if (id.includes('node_modules/date-fns')) return 'date-fns';

            // Misc utils (no circular risk)
            if (id.includes('node_modules/clsx') ||
                id.includes('node_modules/tailwind-merge')) return 'utils';

            // Server-only (express, nodemailer, resend, tsx)
            // These shouldn't be in the browser bundle at all
            if (id.includes('node_modules/express') ||
                id.includes('node_modules/nodemailer') ||
                id.includes('node_modules/resend') ||
                id.includes('node_modules/dotenv')) return 'server-libs';
          },
        },
      },
    },

    server: {
      port: 3000,
      host: '0.0.0.0',
      hmr: isProduction ? {
        protocol: 'wss',
        host: process.env.APP_URL ? new URL(process.env.APP_URL).hostname : undefined,
        port: 443
      } : {
        protocol: 'ws',
        host: 'localhost',
        port: 24679
      },
    },
    define: {
      'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
  };
});