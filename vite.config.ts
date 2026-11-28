import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// 注意：输出目录刻意不用 dist/build/out（这些目录名会被盒子清理）
// SINGLE=1 时产出单文件 html，输出到 release/
export default defineConfig(() => {
  const single = process.env.SINGLE === '1';
  return {
    base: './',
    plugins: single ? [viteSingleFile()] : [],
    build: {
      outDir: single ? 'web-build-single' : 'web-build',
      emptyOutDir: true,
    },
    test: { include: ['tests/**/*.test.ts'] },
  };
});
