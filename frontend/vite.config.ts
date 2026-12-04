import { defineConfig } from "vite";
import type { Plugin } from "vite";
import vue from "@vitejs/plugin-vue";
import { VitePWA } from "vite-plugin-pwa";
import { resolve, join } from "path";
import { readdirSync, readFileSync, statSync, writeFileSync } from "fs";
import { gzipSync, constants as zlibConstants } from "zlib";

/**
 * 构建结束后为文本类产物预生成 .gz，配合 nginx `gzip_static on` 直接发送，省去实时压缩。
 * 放在 closeBundle 的 post 阶段，确保 vite-plugin-pwa 生成的 sw.js 也被覆盖。
 */
function precompress(): Plugin {
  let outDir = "dist";
  const pattern = /\.(js|css|html|svg|json|webmanifest)$/;

  function walk(dir: string, files: string[] = []) {
    for (const name of readdirSync(dir)) {
      const fullPath = join(dir, name);
      if (statSync(fullPath).isDirectory()) {
        walk(fullPath, files);
      } else if (pattern.test(name)) {
        files.push(fullPath);
      }
    }
    return files;
  }

  return {
    name: "uika-precompress",
    apply: "build",
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle: {
      order: "post",
      sequential: true,
      handler() {
        for (const file of walk(outDir)) {
          const source = readFileSync(file);
          if (source.length < 1024) {
            continue;
          }
          writeFileSync(`${file}.gz`, gzipSync(source, { level: zlibConstants.Z_BEST_COMPRESSION }));
        }
      },
    },
  };
}

export default defineConfig({
  plugins: [
    vue(),
    precompress(),
    VitePWA({
      registerType: "autoUpdate",
      // 只预缓存小图标；manifest 里的 192/512 大图标仅在安装 PWA 时由浏览器直接拉取，无需随 SW 预缓存。
      includeAssets: ["favicon.png", "apple-touch-icon.png"],
      includeManifestIcons: false,
      manifest: {
        id: "/",
        name: "初华的书",
        short_name: "初华的书",
        description: "个人 TXT 在线阅读器",
        // theme_color 影响 Chrome 安卓 PWA 的系统 UI 颜色。
        // 与浅色主题星光薰衣草白一致；暗色主题下由 stores/app-theme.ts 运行时切换。
        theme_color: "#F8F6FF",
        background_color: "#0D0B14",
        display: "standalone",
        orientation: "portrait",
        scope: "/",
        start_url: "/",
        icons: [
          {
            src: "/icon-192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/icon-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any",
          },
        ],
      },
      workbox: {
        // 不全量预缓存 png（避免大图随 SW 安装下载）与 woff2（霹鹜文楷按 unicode-range 切分为数百个分片，
        // 全量预缓存会有约 10MB），它们改走下方的运行时缓存按需落地。
        globPatterns: ["**/*.{js,css,html,ico,svg}"],
        navigateFallbackDenylist: [/^\/api/, /^\/media\/covers/, /^\/health/],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        runtimeCaching: [
          {
            // 带 hash 的字体分片内容不变，命中即用。
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/assets\/.+\.woff2$/.test(url.pathname),
            handler: "CacheFirst",
            options: {
              cacheName: "reader-fonts",
              expiration: { maxEntries: 400, maxAgeSeconds: 365 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // 封面 URL 不带版本号，更换封面后需要能刷新，用 SWR。
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith("/media/covers/"),
            handler: "StaleWhileRevalidate",
            options: {
              cacheName: "book-covers",
              expiration: { maxEntries: 300, maxAgeSeconds: 30 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      "@": resolve(__dirname, "src"),
    },
  },
  server: {
    host: "0.0.0.0",
    port: 24412,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
      },
      "/media/covers": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
      },
      "/health": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
      },
    },
  },
});
