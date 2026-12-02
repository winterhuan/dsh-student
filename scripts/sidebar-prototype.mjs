/** Run the throwaway sidebar in a real DSH profile with a prepared OpenMAIC component menu. */
import { execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { isIP } from 'node:net'
import { cp, mkdir, readFile, writeFile, realpath, symlink, rm, readdir } from 'node:fs/promises'
import { tsImport } from 'tsx/esm/api'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const repo = resolve(import.meta.dirname, '..')
const scratch = join(repo, '.artifacts/sidebar-prototype')
const project = join(scratch, '学习工作台演示')
const home = join(scratch, 'home')
const profileRoot = join(home, 'profiles/preview')
const env = { ...process.env, DSH_HOME: home, DSH_AGENTS_HOME: join(scratch, 'agents'), DSH_TELEMETRY_DISABLED: '1' }
execFileSync('pnpm', ['run', 'build:host'], { cwd: repo, stdio: 'inherit' })
execFileSync('pnpm', ['run', 'build:client'], { cwd: repo, env: { ...env, NODE_ENV: 'development', DSH_CLIENT_SIDEBAR_PROTOTYPE: 'true' }, stdio: 'inherit' })
// The synthetic records and their validation backups must belong to the same demo run.
await mkdir(join(project, '.study'), { recursive: true })
for (const name of await readdir(join(project, '.study'))) {
  if (name !== 'textbooks') await rm(join(project, '.study', name), { recursive: true, force: true })
}
await mkdir(join(project, '.study/components'), { recursive: true })
// Optional local copies keep textbook browsing available without touching the learner's workspace.
if (existsSync(join(scratch, 'textbooks'))) await cp(join(scratch, 'textbooks'), join(project, '.study/textbooks'), { recursive: true, force: false })
await mkdir(join(profileRoot, 'node_modules/@winterhuan'), { recursive: true })
const plugin = join(repo, 'packages/winterhuan/student')
const linked = join(profileRoot, 'node_modules/@winterhuan/dsh-student')
if (!existsSync(linked)) await symlink(plugin, linked, 'dir')
await writeFile(join(profileRoot, 'package.json'), JSON.stringify({ name: 'dsh-sidebar-prototype', private: true, dependencies: { '@winterhuan/dsh-student': `link:${plugin}` }, dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', '@winterhuan/dsh-student'] } } }, null, 2))

const { termSettingsSchema } = await import(pathToFileURL(join(plugin, 'lib/types/files/schema.js')).href)
const { lessonFileSchema } = await tsImport(join(plugin, 'src/openmaic.ts'), import.meta.url)
const now = Date.now()
const owner = { learnerId: 'prototype', termId: 'prototype-term' }
const learner = { nickname: '学习菜单演示', schoolAlias: '演示学校', region: '上海市', grade: 2, term: 'first', schoolYear: '2026–2027', schoolSystem: 'five-four', parentConfirmation: '原型合成资料' }
const edition = '沪教版（五四制）', unit = '表内乘法', title = '乘法的意义'
const locator = '.study/components/math-grade2-first.json'
await cp(join(plugin, 'knowledge/curriculum/math-grade2-first.json'), join(project, locator))
const { region, grade, term, schoolYear, schoolSystem } = learner
const material = { id: 'math-book', title: '数学二年级上册', subject: 'math', publisher: '上海教育出版社', edition, scope: { region, grade, term, schoolYear, schoolSystem }, editionStatus: 'identified', kind: 'official-textbook', locator, evidence: '演示使用与沪教版对齐的二年级上册知识地图' }
const settings = termSettingsSchema.parse({ format: 2, kind: 'term-settings', ...owner, revision: 1, updatedAt: now, profile: learner, materials: [material], courses: [{ subject: 'math', materialId: material.id, unit, parentConfirmation: '演示用书及单元' }] })
await writeFile(join(project, '.study/settings.json'), JSON.stringify(settings))
const scope = { id: 'm2a-mulmeaning', description: title, modality: 'performed' }
const goalIds = ['m.mul-meaning']
const course = { id: 'multiplication', ...owner, subject: 'math', unit, revision: 1, currentMaterialRevision: 'v1',
  materials: [{ revision: 'v1', edition, sourcePath: locator, sourceRevision: '1', directory: [title], position: 'studying', currentSectionId: 'arrays', confirmation: { quote: '演示进度为表内乘法单元的乘法意义', at: now } }],
  sections: [{ id: 'arrays', title, goalIds, scope, kind: 'lesson', materialRevision: 'v1', prerequisiteIds: [] }] }
const widgetActions = await readFile(join(repo, 'scripts/sidebar-prototype/widget-actions.js'), 'utf8')
const miniLessons = []
for (const [id, title] of [['array', '摆一摆点阵'], ['groups', '换个方向数一数']]) {
  const contentPath = `.study/components/${id}.html`
  const template = await readFile(join(repo, 'scripts/sidebar-prototype', id + '.html'), 'utf8')
  const bytes = Buffer.from(template.replace('<!-- widget-actions -->', () => '<script>' + widgetActions + '</script>'))
  await writeFile(join(project, contentPath), bytes)
  miniLessons.push({ id, ...owner, subject: 'math', revision: 'v1', goalIds, scope: { ...scope, description: title }, purpose: 'explanation', contentPath, contentHash: createHash('sha256').update(bytes).digest('hex'), createdAt: now })
}
await writeFile(join(project, '.study/openmaic-lessons.json'), JSON.stringify(lessonFileSchema.parse({ format: 2, lessons: [], courses: [course], miniLessons })))

const bin = await realpath(execFileSync('which', ['dsh'], { encoding: 'utf8' }).trim())
const runtime = createRequire(bin)
const fixture = join(scratch, 'fixture.mjs')
await writeFile(fixture, `import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs';
import { readFile, writeFile, appendFile } from 'node:fs/promises';
import { LlmAdapter } from ${JSON.stringify(pathToFileURL(runtime.resolve('@deepseek-ai/dsh-llm')).href)};
export const inject = ['llm', 'sessionController', 'workspaceRegistry'];
export function apply(ctx) {
  class Demo extends LlmAdapter {
    async listModels(provider) { return [{ provider, id: 'demo', name: 'Sidebar demo', contextWindow: 100000, maxTokens: 1000 }] }
    async *stream() { await appendFile(${JSON.stringify(join(scratch, 'unexpected-model-calls.jsonl'))}, JSON.stringify({ at: Date.now() }) + '\\n'); yield { type: 'finish', reason: { kind: 'stop' } } }
  }
  ctx.effect(() => ctx.llm.registerAdapter(['sidebar-demo'], new Demo()));
  ctx.effect(async () => {
    if (existsSync(${JSON.stringify(join(scratch, 'session.json'))})) {
      const session = JSON.parse(await readFile(${JSON.stringify(join(scratch, 'session.json'))}, 'utf8'));
      const result = await ctx.sessionController.resolveAgent(session.sessionId);
      if ('error' in result) throw new Error(result.error.message);
      await ctx.sessionController.rename({ sessionId: session.sessionId, title: '我的学习 · 原型' });
      return;
    }
    const workspace = await ctx.workspaceRegistry.create(${JSON.stringify(project)});
    const session = await ctx.sessionController.create({ workspaceId: workspace.id, agentPreset: 'student' });
    await ctx.sessionController.rename({ sessionId: session.sessionId, title: '我的学习 · 原型' });
    await writeFile(${JSON.stringify(join(scratch, 'session.json'))}, JSON.stringify(session));
  });
}
`)
// A separate TLS endpoint lets the existing Phone client use the isolated preview workspace.
const phoneHost = process.env.STUDENT_PREVIEW_PHONE_HOST ?? '127.0.0.1'
if (!isIP(phoneHost)) throw new Error('STUDENT_PREVIEW_PHONE_HOST must be a local IP address')
const cert = join(scratch, 'phone-' + phoneHost + '-cert.pem'), key = join(scratch, 'phone-' + phoneHost + '-key.pem')
if (!existsSync(cert) || !existsSync(key)) execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert, '-days', '365', '-subj', '/CN=Student preview', '-addext', 'subjectAltName=IP:' + phoneHost], { stdio: 'ignore' })
const patch = join(scratch, 'patch.json')
await writeFile(patch, JSON.stringify([
  // Keep this preview generation when production checks rebuild the same package.
  { id: 'hmr', disabled: true }, { id: 'client-hmr', disabled: true },
  { id: 'student', config: { textbooks: { host: phoneHost, port: 3095, certFile: cert, keyFile: key } } },
  { id: 'workspace-controller', config: { documentsDirectory: project } },
  { id: 'agent-preset-registry', config: { default: 'student' } },
  { id: 'agent-default-model', config: { provider: 'sidebar-demo', model: 'demo' } },
  { id: 'session-title-llm', disabled: true }, { id: 'session-telemetry-otel', disabled: true },
  { insert: [{ id: 'sidebar-fixture', name: fixture }] },
]))
const server = spawn(process.execPath, [bin, '--profile', 'preview', '--patch', patch, '--host', '127.0.0.1', '--port', '3094', '--no-open'], { cwd: project, env, stdio: 'inherit' })
process.on('SIGINT', () => server.kill('SIGINT'))
process.on('SIGTERM', () => server.kill('SIGTERM'))
console.log('Sidebar prototype: http://127.0.0.1:3094/')
await new Promise(resolve => server.once('exit', code => { process.exitCode = code ?? 1; resolve() }))
