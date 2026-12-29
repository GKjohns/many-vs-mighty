import { fileURLToPath } from 'node:url'
import { isAbsolute, resolve } from 'node:path'

// The dev server may be started from a parent folder, so never resolve from process.cwd().
const root = fileURLToPath(new URL('.', import.meta.url))
const dataDirEnv = process.env.DATA_DIR
const dataDir = dataDirEnv
  ? (isAbsolute(dataDirEnv) ? dataDirEnv : resolve(root, dataDirEnv))
  : resolve(root, 'data')

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  modules: [
    '@nuxt/eslint',
    '@nuxt/ui'
  ],

  devtools: {
    enabled: true
  },

  css: ['~/assets/css/main.css'],

  runtimeConfig: {
    dataDir
  },

  // Lets a second throwaway dev server (fixture checks) run without clobbering .nuxt
  ...(process.env.MVM_BUILD_DIR ? { buildDir: process.env.MVM_BUILD_DIR } : {}),

  ui: {
    eslint: {
      rules: {
        'no-unknown-classes': 'error',
        'no-conflicting-classes': 'error',
        'no-palette-colors': 'error'
      }
    }
  },

  compatibilityDate: '2026-06-30',

  eslint: {
    config: {
      stylistic: {
        commaDangle: 'never',
        braceStyle: '1tbs'
      }
    }
  }
})
