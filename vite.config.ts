import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// 注意：输出目录刻意不用 dist/build/out（这些目录名会被盒子清理）
// SINGLE=1 时产出单文件 html，输出到 release/
export default defineConfig(() => {
  const single = process.env.SINGLE === '1';
  return {
    // GitHub Pages 项目站点需要 /xiyou-ranch/；本地开发和单文件 html 仍用相对路径
    base: process.env.GITHUB_PAGES === '1' ? '/xiyou-ranch/' : './',
    plugins: single ? [viteSingleFile()] : [],
    build: {
      outDir: single ? 'web-build-single' : 'web-build',
      emptyOutDir: true,
    },
    test: { include: ['tests/**/*.test.ts'] },
  };
});
