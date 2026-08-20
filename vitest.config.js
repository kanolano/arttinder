import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // jsdom for the modules that touch document, Blob and window.location.
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.js'],
    restoreMocks: true,
  },
})
