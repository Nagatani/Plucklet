import { defineConfig } from 'vite';

export default defineConfig({
  // サブパス（GitHub Pages など）に置いても動くよう相対パスで出力する
  base: './',
  build: { target: 'es2022' },
});
