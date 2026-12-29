export default {
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (
            id.includes('/node_modules/react/') ||
            id.includes('/node_modules/react-dom/') ||
            id.includes('/node_modules/scheduler/')
          )
            return 'react'
          if (id.includes('/node_modules/recharts/')) return 'charts'
        },
      },
    },
  },
  server: { host: '127.0.0.1', proxy: { '/ops': 'http://127.0.0.1:8081', '/users': 'http://127.0.0.1:8080' } },
}
