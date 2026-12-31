import { copyFileSync, existsSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

function demoStaticHostingPlugin(outDir) {
  return {
    name: 'hotel-karim-demo-static-hosting',
    closeBundle() {
      const targetDir = resolve(process.cwd(), outDir);
      const indexFile = join(targetDir, 'index.html');
      if (!existsSync(indexFile)) return;
      writeFileSync(join(targetDir, '_redirects'), '/* /index.html 200\n', 'utf8');
      copyFileSync(indexFile, join(targetDir, '404.html'));
    },
  };
}

export default defineConfig(({ mode }) => {
  const isDemo = mode === 'demo' || process.env.VITE_DEMO_MODE === 'true';
  const outDir = isDemo ? 'dist-demo' : 'dist';
  const base = process.env.VITE_BASE_PATH || '/';

  return {
    base,
    plugins: [
      react(),
      ...(isDemo ? [demoStaticHostingPlugin(outDir)] : []),
    ],
    build: {
      outDir,
    },
    server: {
      host: '127.0.0.1',
      strictPort: true,
      proxy: isDemo ? undefined : {
        '/api': `http://127.0.0.1:${process.env.HOTEL_PORT || process.env.FLASK_PORT || '5000'}`,
      },
    },
    preview: {
      host: '127.0.0.1',
    },
  };
});
