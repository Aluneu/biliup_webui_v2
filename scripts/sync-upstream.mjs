// ============================================================================
// 从上游 biliup 同步前端到演示站（自动处理演示站适配）
// ----------------------------------------------------------------------------
// 用法：
//   node scripts/sync-upstream.mjs <解压好的上游根目录>
// 例：
//   curl -L https://codeload.github.com/biliup/biliup/zip/refs/heads/master -o /tmp/b.zip
//   unzip /tmp/b.zip -d /tmp/up && node scripts/sync-upstream.mjs /tmp/up/biliup-master
//
// 做四件事：
//   1. 复制 app/ public/ resources/ schemas/ scripts/（跳过演示站专属文件）
//   2. 删除上游已移除的残留文件（保留 *.test.cjs / *.test.mjs）
//   3. 跑导航适配：next/link 与 useRouter → '@/app/lib/nav'
//   4. 把 package.json 的 postbuild 改回演示站版（不带 compress-spa）
// 之后请手动确认三处适配：api-streamer.ts 的 installMockFetch、layout.tsx 的
// 登录守卫与演示角标、login/page.jsx 的 markSignedIn（脚本会在缺失时打印提醒）。
// ============================================================================

import { cpSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../', import.meta.url))
const upstream = process.argv[2]
if (!upstream || !existsSync(upstream)) {
  console.error('用法: node scripts/sync-upstream.mjs <上游根目录>')
  process.exit(1)
}

/** 演示站专属：绝不被上游覆盖 */
const PROTECTED = [
  'app/lib/mock',
  'app/lib/nav.tsx',
  'app/lib/demo-auth.ts',
  'app/(app)/workbench/DemoEditor.tsx',
  'app/(app)/workbench/demo-editor.module.css',
  'app/(app)/workbench/page.tsx',
  'app/(app)/workbench/projects/page.tsx',
  'app/(app)/status/platform.module.scss',
  'app/styles/globals.css',
  'public/jassub',
  'public/demo',
]

/**
 * 构建产物（由 prepare-editor.mjs / prepare-jassub.mjs 生成）：上游仓库里没有，
 * 但演示站构建需要，**不能当残留删掉**。
 */
const BUILD_ARTIFACTS = [
  'app/lib/editor/core/timeline/builtin-modules.ts',
  'public/editor-workers/',
  'resources/editor/export-runtime.js',
  'app/ui/editor/editor.module.scss',
]
const isBuildArtifact = (rel) => BUILD_ARTIFACTS.some((p) => rel === p || rel.startsWith(p))
const isProtected = (rel) => PROTECTED.some((p) => rel === p || rel.startsWith(p + '/'))

/** 上游 v1.5.1 已删除、但演示站旧版可能还留着的目录 */
const REMOVED_BY_UPSTREAM = ['app/ui/renders']

const DIRS = ['app', 'public', 'resources', 'schemas', 'scripts']
let copied = 0
let removed = []

function walk(dir, base, out = []) {
  if (!existsSync(dir)) return out
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git', '.next', 'dist', 'out'].includes(e.name)) continue
    const p = join(dir, e.name)
    if (e.isDirectory()) walk(p, base, out)
    else out.push(relative(base, p).replace(/\\/g, '/'))
  }
  return out
}

// 1. 复制
for (const dir of DIRS) {
  const src = join(upstream, dir)
  if (!existsSync(src)) continue
  for (const rel of walk(src, upstream)) {
    if (isProtected(rel)) continue
    const dst = join(ROOT, rel)
    cpSync(join(upstream, rel), dst, { recursive: true })
    copied++
  }
}

// 2. 清理上游已删除的残留
for (const dir of ['app', 'public', 'resources', 'schemas']) {
  const upSet = new Set(walk(join(upstream, dir), upstream))
  for (const rel of walk(join(ROOT, dir), ROOT)) {
    if (isProtected(rel)) continue
    if (isBuildArtifact(rel)) continue
    if (upSet.has(rel)) continue
    if (/\.(test\.cjs|test\.mjs)$/.test(rel)) continue
    rmSync(join(ROOT, rel), { force: true })
    removed.push(rel)
  }
}
for (const dir of REMOVED_BY_UPSTREAM) {
  const abs = join(ROOT, dir)
  if (existsSync(abs) && !existsSync(join(upstream, dir))) {
    rmSync(abs, { recursive: true, force: true })
    removed.push(dir + '/ (整目录)')
  }
}

// 3. 导航适配
const navChanged = []
for (const rel of walk(join(ROOT, 'app'), ROOT)) {
  if (!/\.(ts|tsx|jsx|js)$/.test(rel)) continue
  if (rel === 'app/lib/nav.tsx') continue
  const p = join(ROOT, rel)
  let s = readFileSync(p, 'utf8')
  const before = s
  s = s.replace(/import Link from 'next\/link'/g, "import Link from '@/app/lib/nav'")
  s = s.replace(/import \{([^}]*)\} from 'next\/navigation'/g, (m, names) => {
    const list = names.split(',').map((x) => x.trim()).filter(Boolean)
    if (!list.some((n) => n.split(' as ')[0].trim() === 'useRouter')) return m
    const keep = list.filter((n) => n.split(' as ')[0].trim() !== 'useRouter')
    const out = []
    if (keep.length) out.push(`import { ${keep.join(', ')} } from 'next/navigation'`)
    out.push("import { useRouter } from '@/app/lib/nav'")
    return out.join('\n')
  })
  if (s !== before) {
    writeFileSync(p, s, 'utf8')
    navChanged.push(rel)
  }
}

// 4. postbuild 回到演示站版本
const pkgPath = join(ROOT, 'package.json')
const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
const wantedPostbuild = 'node scripts/prepare-danmaku-preview.mjs'
if (pkg.scripts?.postbuild !== wantedPostbuild) {
  console.log(`[sync] postbuild 从 "${pkg.scripts?.postbuild}" 改回 "${wantedPostbuild}"`)
  pkg.scripts.postbuild = wantedPostbuild
  writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8')
}

console.log(`[sync] 复制 ${copied} 个文件，删除 ${removed.length} 个残留，导航适配 ${navChanged.length} 个文件`)
if (removed.length) removed.slice(0, 20).forEach((r) => console.log('   - ' + r))

// 5. 自检：演示站适配是否还在
const checks = [
  ['app/lib/api-streamer.ts', 'installMockFetch', 'mock 挂载入口丢了，手动补回 import + if (MOCK_ENABLED) installMockFetch()'],
  ['app/(app)/layout.tsx', 'isSignedIn', '登录守卫丢了，手动补回 demo-auth 的 effect'],
  ['app/(app)/layout.tsx', '演示站 · Mock 数据', '演示角标丢了，手动补回'],
  ['app/(auth)/login/page.jsx', 'markSignedIn', '登录页写登录标记丢了，手动补回'],
]
let missing = 0
for (const [file, needle, hint] of checks) {
  const p = join(ROOT, file)
  if (!existsSync(p) || !readFileSync(p, 'utf8').includes(needle)) {
    console.log(`[sync] ⚠️ ${file} 缺少 "${needle}" → ${hint}`)
    missing++
  }
}
console.log(missing ? `[sync] 需手动补齐 ${missing} 处适配` : '[sync] 演示站适配自检通过')
console.log('[sync] 下一步：npm install && npm run build，再逐页点一遍（尤其新页面）')
