import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(fileURLToPath(new URL('../..', import.meta.url)))
const publishedRoots = ['public', 'dist'].map((path) => join(root, path)).filter(existsSync)
const sourceRoots = ['src', 'server', 'technical', 'tests'].map((path) => join(root, path)).filter(existsSync)
const textExtensions = new Set(['.css', '.html', '.js', '.json', '.md', '.mjs', '.svg', '.ts', '.tsx', '.txt'])
const secretPatterns = [
  /\bsk_(?:live|test)_[A-Za-z0-9]{8,}\b/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g,
]
const sentinelAllowlist = new Map([
  ['server/test/lifecycle.test.mjs', new Set(['sk_test_' + 'fixture123', 'sk_live_' + 'notallowed'])],
  ['technical/evidence.md', new Set(['sk_test_' + 'fixture123', 'sk_live_' + 'notallowed'])],
])

function filesUnder(directory) {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name)
    const stat = statSync(path)
    return stat.isDirectory() ? filesUnder(path) : [path]
  })
}

function readableFiles(roots) {
  return roots.flatMap(filesUnder).filter((path) => textExtensions.has(path.slice(path.lastIndexOf('.'))))
}

test('LOCAL-30 published output and source contain no unapproved credential patterns', () => {
  const findings = []
  for (const path of readableFiles([...publishedRoots, ...sourceRoots])) {
    const relativePath = relative(root, path)
    const content = readFileSync(path, 'utf8')
    for (const pattern of secretPatterns) {
      pattern.lastIndex = 0
      for (const match of content.matchAll(pattern)) {
        const allowed = sentinelAllowlist.get(relativePath)?.has(match[0]) ?? false
        if (!allowed) findings.push(`${relativePath}: ${pattern.source}`)
      }
    }
  }
  assert.deepEqual(findings, [], `credential-like material found: ${findings.join(', ')}`)
})

test('LOCAL-31 public/build boundaries contain no protected master, EPUB, PDF or log files', () => {
  const files = publishedRoots.flatMap(filesUnder)
  const forbidden = files.filter((path) => {
    const name = relative(root, path)
    return /(?:distribution[-_ ]?master|approved[-_ ]?master|protected[-_ ]?master|master[-_ ]?source)/i.test(name) || /\.(?:epub|pdf|log)$/i.test(path)
  }).map((path) => relative(root, path))
  assert.deepEqual(forbidden, [], `protected/master or log files found in publishable paths: ${forbidden.join(', ')}`)
})
