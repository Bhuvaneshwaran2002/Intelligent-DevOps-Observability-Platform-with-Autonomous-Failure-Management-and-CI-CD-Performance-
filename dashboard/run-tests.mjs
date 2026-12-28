import { transformSync } from 'esbuild'
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync, readdirSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'

const suites = {
  static: ['evaluationRender', 'logFilters', 'traceFilters', 'contracts'],
  browser: ['responsive'],
  live: ['navigation', 'review', 'ui'],
}
const [, , suite, ...args] = process.argv
if (!Object.hasOwn(suites, suite)) throw Error('Choose static, browser or live')
const outdir = mkdtempSync('.signal-tests-')
let server
try {
  const preview = suite === 'browser' || (suite === 'live' && process.env.LAB_PREVIEW)
  if (preview && !args.includes('--list')) {
    const { preview: start } = await import('vite')
    server = await start({
      configLoader: 'native',
      preview: { host: '127.0.0.1', port: 4173, strictPort: true },
    })
    if (suite === 'live') process.env.DASHBOARD_URL = 'http://127.0.0.1:4173'
  }
  // Transform in memory to avoid scanning protected Windows parent directories.
  writeFileSync(outdir + '/package.json', '{"type":"commonjs"}')
  for (const dir of ['src', 'tests']) {
    mkdirSync(outdir + '/' + dir)
    const files =
      dir === 'tests'
        ? suites[suite].map((n) => n + '.spec.ts')
        : readdirSync(dir).filter((n) => /\.tsx?$/.test(n) && n !== 'main.tsx')
    for (const file of files) {
      const path = dir + '/' + file
      const { code } = transformSync(readFileSync(path, 'utf8'), {
        loader: file.endsWith('tsx') ? 'tsx' : 'ts',
        format: 'cjs',
        jsx: 'automatic',
        sourcefile: '../../' + path,
        sourcemap: 'inline',
      })
      writeFileSync(outdir + '/' + path.replace(/\.tsx?$/, dir === 'tests' ? '.cjs' : '.js'), code)
    }
  }
  const result = spawn(
    process.execPath,
    ['node_modules/@playwright/test/cli.js', 'test', '--config=playwright.config.cjs', ...args],
    { stdio: 'inherit', env: { ...process.env, SIGNAL_TEST_DIR: outdir, SIGNAL_SUITE: suite } },
  )
  process.exitCode = await new Promise((resolve, reject) => {
    result.on('error', reject)
    result.on('exit', (code) => resolve(code ?? 1))
  })
} finally {
  await server?.close()
  rmSync(outdir, { recursive: true, force: true })
}
