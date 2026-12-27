import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { motionSettingCss } from './scripts/motion-setting-css.mjs'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // 허브 설정의 움직임 줄이기가 모든 게임의 CSS에 적용되게 한다.
  css: { postcss: { plugins: [motionSettingCss()] } },
})
