import { createHash } from 'node:crypto'
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, onTestFinished, vi } from 'vitest'
import { LocalContentReviewer, localReviewInput } from '../src/content-review.ts'
import { authoringExample } from '../src/files/resources.ts'
import { worksheetSchema } from '../src/files/schema.ts'
import { nodeStudyFiles } from '../src/files/node.ts'

const signal = () => new AbortController().signal
async function fixture() {
  const cwd = await mkdtemp(join(tmpdir(), 'student-content-review-'))
  onTestFinished(() => rm(cwd, { recursive: true, force: true }))
  await mkdir(join(cwd, '.study/worksheets'), { recursive: true })
  const sheet = worksheetSchema.parse(authoringExample('worksheet'))
  Object.assign(sheet.items[0]!, { prompt: '8 减 3 等于多少？', choices: ['5', '6'], answer: '5', explanation: '8 去掉 3 剩下 5。', answerEvidence: '5 + 3 = 8。' })
  const source = '减法求去掉一部分后剩下多少。用加法验算：5 + 3 = 8，所以 8 - 3 = 5。'
  const request = { path: '.study/worksheets/example.json', sourcePath: 'source.md', sourceSha256: createHash('sha256').update(source).digest('hex') }
  await writeFile(join(cwd, '.study/settings.json'), JSON.stringify(authoringExample('term-settings')))
  await writeFile(join(cwd, request.sourcePath), source)
  const save = () => writeFile(join(cwd, request.path), JSON.stringify(sheet))
  await save()
  const records = new Map<string, unknown>()
  const reviewer = new LocalContentReviewer({ async load(id) { return records.get(id) }, async save(id, value) { records.set(id, structuredClone(value)) } })
  const files = nodeStudyFiles(cwd)
  return { cwd, sheet, save, request, reviewer, records, files, input: () => localReviewInput(files, request, signal()) }
}
function verdict() {
  return { questions: [{ id: 'example', solvedAnswer: 'A', answerCorrect: true as boolean | null, explanationCorrect: true as boolean | null, sourceSupported: true, languageClear: true, scopeCorrect: true, reason: '已重新验算。' }], assessments: [] as { responseId: string; correct: boolean; reason: string }[] }
}

it('reviews exact saved content without writing learner records, caches it and invalidates changed keys, sources and routes', async () => {
  const f = await fixture(), input = await f.input()
  const before = await readFile(join(f.cwd, f.request.path), 'utf8')
  const generate = vi.fn(async () => JSON.stringify(verdict()))
  expect((await f.reviewer.review(input, 'route', generate, signal())).status).toBe('passed')
  await f.reviewer.review(input, 'route', generate, signal())
  expect(generate).toHaveBeenCalledTimes(1)
  await f.reviewer.review(input, 'other-route', generate, signal())
  const changed = structuredClone(input)
  changed.questions[0]!.answer = '6'
  expect((await f.reviewer.review(changed, 'route', generate, signal())).status).toBe('rejected')
  await f.reviewer.review({ ...input, source: { ...input.source, text: 'changed' } }, 'route', generate, signal())
  expect(generate).toHaveBeenCalledTimes(4)
  expect(await readFile(join(f.cwd, f.request.path), 'utf8')).toBe(before)
})

it('rejects false, unknown, omitted and duplicate checks, even when the model otherwise claims success', async () => {
  const f = await fixture(), input = await f.input()
  for (const value of [false, null]) {
    const result = verdict(); result.questions[0]!.explanationCorrect = value
    expect((await f.reviewer.review(input, String(value), async () => JSON.stringify(result), signal())).status).toBe('rejected')
  }
  for (const questions of [[], [verdict().questions[0]!, verdict().questions[0]!], [{ ...verdict().questions[0]!, id: 'other' }]]) {
    await expect(f.reviewer.review(input, 'incomplete', async () => JSON.stringify({ ...verdict(), questions }), signal())).rejects.toThrow()
  }
  await expect(f.reviewer.review(input, 'truncated', async () => '{', signal())).rejects.toThrow()
  const controller = new AbortController(); controller.abort()
  const generate = vi.fn()
  await expect(f.reviewer.review(input, 'cancelled', generate, controller.signal)).rejects.toThrow()
  expect(generate).not.toHaveBeenCalled()
})

it('matches frozen option values and accepts multi-select answers in any order', async () => {
  const f = await fixture(), input = await f.input()
  input.questions[0]!.openmaic = { bindingId: 'binding', sceneId: 'scene', questionId: 'example', snapshotHash: 'a'.repeat(64), revision: { kind: 'manifest', stageRev: 1, sceneRev: 1 }, snapshot: { id: 'example', type: 'multiple', question: 'Select the two correct choices', options: [{ value: 'red', label: 'First' }, { value: 'blue', label: 'Second' }], answer: ['red', 'blue'], analysis: 'Both choices are correct.' } }
  const generate = (answer: string | string[]) => async () => JSON.stringify({ ...verdict(), questions: [{ ...verdict().questions[0], solvedAnswer: answer }] })
  expect((await f.reviewer.review(input, 'reversed', generate(['blue', 'red']), signal())).status).toBe('passed')
  expect((await f.reviewer.review(input, 'missing', generate('red'), signal())).status).toBe('rejected')
  expect((await f.reviewer.review(input, 'labels', generate(['A', 'B']), signal())).status).toBe('rejected')
})

it('reviews a draft against the saved original response before any effective assessment is published', async () => {
  const f = await fixture()
  f.sheet.responses.push({ id: 'response' as never, questionId: 'example', rawResponse: '选 B', assistance: 'hint', source: { kind: 'unknown' } })
  await f.save()
  const assessment = { id: 'assessment', responseId: 'response', result: 'correct', assistance: 'independent', feedback: '已掌握', answerEvidence: '答案是 5', assessedAt: 1, criteria: ['basic', 'method'] }
  await writeFile(join(f.cwd, 'assessment-draft.json'), JSON.stringify(assessment))
  const request = { ...f.request, responseId: 'response', assessmentPath: 'assessment-draft.json' }
  const input = await localReviewInput(f.files, request, signal())
  expect(input.responses[0]).toMatchObject({ rawResponse: '选 B', assistance: 'hint' })
  const result = verdict(); result.assessments = [{ responseId: 'response', correct: false, reason: '答错且用了提示，不能判独立掌握。' }]
  expect((await f.reviewer.review(input, 'route', async () => JSON.stringify(result), signal())).status).toBe('rejected')
  expect(JSON.parse(await readFile(join(f.cwd, f.request.path), 'utf8')).assessments).toEqual([])
  await writeFile(join(f.cwd, 'assessment-draft.json'), JSON.stringify({ ...assessment, responseId: 'other' }))
  await expect(localReviewInput(f.files, request, signal())).rejects.toThrow('selected original response')
})

it('refuses stale sources, missing questions, oversized batches and foreign learner records', async () => {
  const f = await fixture()
  await expect(localReviewInput(f.files, { ...f.request, sourceSha256: 'f'.repeat(64) }, signal())).rejects.toThrow('material changed')
  await expect(localReviewInput(f.files, { ...f.request, questionId: 'missing' }, signal())).rejects.toThrow('Select one')
  await expect(localReviewInput(f.files, { ...f.request, path: '../outside.json' }, signal())).rejects.toThrow('Select one saved')
  f.sheet.items = Array.from({ length: 9 }, (_, i) => ({ ...f.sheet.items[0]!, id: `q${i}` }))
  await f.save()
  await expect(f.input()).rejects.toThrow('<=8 items')
  f.sheet.items = f.sheet.items.slice(0, 1)
  f.sheet.learnerId = 'other' as never
  await f.save()
  await expect(f.input()).rejects.toThrow('current term')
})
