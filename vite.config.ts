import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  server: { host: '127.0.0.1' },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three-core', test: /three[\\/]build[\\/]three\.core\.js$/, priority: 2 },
            { name: 'three-webgl', test: /node_modules[\\/]three[\\/]/, priority: 1 },
          ],
        },
      },
    },
  },
})
