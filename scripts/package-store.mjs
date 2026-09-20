import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const manifest = JSON.parse(readFileSync(join(root, 'dist/manifest.json'), 'utf8'))
if (manifest.version !== pkg.version || !/^\d+\.\d+\.\d+$/.test(pkg.version)) {
  throw new Error('패키지 버전과 빌드된 manifest 버전을 확인하세요.')
}

const output = join(root, 'releases')
mkdirSync(output, { recursive: true })
const temporary = mkdtempSync(join(output, '.package-'))
const filename = `uber-translate-${pkg.version}.zip`
try {
  const archive = join(temporary, filename)
  const result = spawnSync('zip', ['-q', '-r', archive, '.'], {
    cwd: join(root, 'dist'), stdio: 'inherit',
  })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(`zip 명령이 실패했습니다: ${result.status}`)
  const checksum = createHash('sha256').update(readFileSync(archive)).digest('hex')
  renameSync(archive, join(output, filename))
  writeFileSync(join(output, `${filename}.sha256`), `${checksum}  ${filename}\n`)
  console.log(`웹스토어 업로드 파일: releases/${filename}`)
  console.log(`SHA-256: ${checksum}`)
} finally {
  rmSync(temporary, { recursive: true, force: true })
}
