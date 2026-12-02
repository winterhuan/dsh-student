/** Run the throwaway sidebar in a real DSH profile with synthetic learning records. */
import { execFileSync, spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { cp, mkdir, writeFile, realpath, symlink, rm } from 'node:fs/promises'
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
await rm(join(project, '.study'), { recursive: true, force: true })
await mkdir(join(project, '.study/blocks'), { recursive: true })
await mkdir(join(project, '.study/plans'), { recursive: true })
// Optional local copies keep textbook browsing available without touching the learner's workspace.
if (existsSync(join(scratch, 'textbooks'))) await cp(join(scratch, 'textbooks'), join(project, '.study/textbooks'), { recursive: true })
await mkdir(join(profileRoot, 'node_modules/@winterhuan'), { recursive: true })
const plugin = join(repo, 'packages/winterhuan/student')
const linked = join(profileRoot, 'node_modules/@winterhuan/dsh-student')
if (!existsSync(linked)) await symlink(plugin, linked, 'dir')
await writeFile(join(profileRoot, 'package.json'), JSON.stringify({ name: 'dsh-sidebar-prototype', private: true, dependencies: { '@winterhuan/dsh-student': `link:${plugin}` }, dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', '@winterhuan/dsh-student'] } } }, null, 2))

const { termSettingsSchema, blockSchema, dailyPlanSchema } = await import(pathToFileURL(join(plugin, 'lib/types/files/schema.js')).href)
const now = Date.now()
const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(now)
const learner = { nickname: '琪琪（演示）', schoolAlias: '演示学校', region: '上海市', grade: 2, term: 'first', schoolYear: '2026–2027', schoolSystem: 'five-four', parentConfirmation: '原型合成资料' }
const binding = { goalId: 'c.character', familyId: 'chinese.character', scope: { id: 'characters', description: '认读汉字与形近字辨析', modality: 'written' } }
const settings = termSettingsSchema.parse({ format: 2, kind: 'term-settings', learnerId: 'prototype', termId: 'prototype-term', revision: 1, updatedAt: now, profile: learner, materials: [], courses: [], learningScopes: [{ subject: 'chinese', goalIds: ['c.character'], scope: binding.scope, parentConfirmation: '原型合成范围' }] })
const block = blockSchema.parse({ format: 2, kind: 'block', learnerId: 'prototype', termId: 'prototype-term', id: 'characters-demo', subject: 'chinese', mode: 'foundation', startedAt: now, context: { profile: learner }, plan: { day, taskId: 'current-task' }, currentQuestionId: 'q2', questions: [
  { id: 'q1', objectiveId: 'c.character', capability: binding, source: { kind: 'authored', description: '原型演示题' }, topic: '认读汉字', prompt: '夜（ ）降临', answer: '幕', explanation: '夜幕指夜晚的景象。', answerEvidence: '词语是夜幕降临。' },
  { id: 'q2', objectiveId: 'c.character', capability: binding, source: { kind: 'authored', description: '原型演示题' }, topic: '认读汉字 · 分清形近字', prompt: '选一选：清晨，我推开窗户，看见远处的山（ ）。\n青 / 清', answer: '青', explanation: '青山的青表示颜色。', answerEvidence: '山青表示山的颜色。' },
], responses: [{ id: 'r1', questionId: 'q1', rawResponse: '幕', assistance: 'independent', answerDate: { kind: 'day', day, parentConfirmation: '原型合成日期' }, source: { kind: 'manual', entry: 'current', parentConfirmation: '原型合成作答' } }], assessments: [{ id: 'a1', responseId: 'r1', result: 'correct', assistance: 'independent', criteria: ['basic'], feedback: '选择正确', answerEvidence: '夜幕降临', assessedAt: now }], hints: [], rounds: [{ id: 'round1', kind: 'check', startedAt: now, members: [binding], enteredFamilyIds: ['chinese.character'], presentedQuestionIds: ['q1', 'q2'] }] })
const plan = dailyPlanSchema.parse({ format: 2, kind: 'daily-plan', learnerId: 'prototype', termId: 'prototype-term', id: `day-${day}`, day, timezone: 'Asia/Shanghai', revision: 1, createdAt: now, updatedAt: now, policyVersion: 1, settingsVersion: '1', subjects: ['chinese'], state: 'active', tasks: [{ id: 'current-task', subject: 'chinese', purpose: 'resume', familyIds: [], reason: 'missing-evidence', basis: [], ending: 'original-activity', state: 'active', outcomes: [], activity: { blockId: block.id, questionId: 'q2', roundId: 'round1' } }], choices: [{ id: 'start', at: now, revision: 1, action: 'start', reason: '原型演示', taskIds: ['current-task'], replacedTaskIds: [] }] })
for (const [name, value] of [['settings.json', settings], ['blocks/characters-demo.json', block], [`plans/${day}.json`, plan]]) await writeFile(join(project, '.study', name), JSON.stringify(value, null, 2))

const bin = await realpath(execFileSync('which', ['dsh'], { encoding: 'utf8' }).trim())
const runtime = createRequire(bin)
const fixture = join(scratch, 'fixture.mjs')
await writeFile(fixture, `import { existsSync } from 'node:fs';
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
const patch = join(scratch, 'patch.json')
await writeFile(patch, JSON.stringify([
  // Keep this preview generation when production checks rebuild the same package.
  { id: 'hmr', disabled: true }, { id: 'client-hmr', disabled: true },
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
