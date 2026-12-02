/** In-memory knowledge, plans and generated examples shared by the two prototype surfaces. */
import { defineStore } from '@deepseek-ai/dsh-client-store'
import type { CurriculumSubject } from '../curriculum.ts'
import type { Translate } from './locales.ts'

export type Method = 'lesson' | 'questions'
export type Selection = { kind: 'knowledge' | 'mother' | 'mistake'; id: string }
/** A demo edition is selected per subject; region never determines adoption. */
export interface PrototypeTextbook { id: string; subject: CurriculumSubject; title: string; publisher: string; edition: string; grade: string; volume: string }
export interface Knowledge { id: string; textbookId: string; subject: CurriculumSubject; title: string; source: string; notes: string; prompt: string; evidence: string; level: 'mastered' | 'weak' | 'new'; prerequisite?: string; reviewed: boolean }
export interface Mother { id: string; nodeId: string; title: string; prompt: string; method: string; constraints: string; criteria: string; source: string; reviewed: boolean }
export interface Mistake { id: string; motherId: string; prompt: string; answer: string; feedback: string; date: string }
export interface LearningContent { textbookId: string; textbook: string; nodeId: string; motherId?: string; title: string; subject: CurriculumSubject; prompt: string; explanation: string; source: string; reviewed: boolean }
export interface PlanTask { id: string; textbookId: string; textbook: string; selection: Selection; title: string; subject: CurriculumSubject; method: Method; planned: boolean; stage: 'ready' | 'learning' | 'paused' | 'finished' | 'skipped'; artifacts: Partial<Record<Method, string>> }
export interface Artifact extends LearningContent { id: string; method: Method; date: string; step: number; answer: string; submitted: boolean }
export interface PrototypeState {
  region: string; textbooks: PrototypeTextbook[]; activeTextbooks: Record<CurriculumSubject, string>; libraryScope: 'current' | 'all'
  knowledge: Knowledge[]; mothers: Mother[]; mistakes: Mistake[]; tasks: PlanTask[]; artifacts: Artifact[]; currentId: string
  desk: 'learn' | 'plan' | 'settings'; library: 'textbooks' | 'knowledge' | 'mother' | 'mistake' | 'artifacts'; subject: 'all' | CurriculumSubject
  selected: Selection | null; artifactId: string; preparing: Selection | null; method: Method; maintaining: boolean
}

/** Resolve a knowledge-backed learning choice without changing its source records. */
export function learningContent(state: PrototypeState, selection: Selection): LearningContent {
  const mistake = selection.kind === 'mistake' ? state.mistakes.find(item => item.id === selection.id)! : undefined
  const mother = selection.kind === 'knowledge' ? state.mothers.find(item => item.nodeId === selection.id && item.reviewed) : state.mothers.find(item => item.id === (mistake?.motherId ?? selection.id))!
  const node = state.knowledge.find(item => item.id === (mother?.nodeId ?? selection.id))!
  const book = state.textbooks.find(item => item.id === node.textbookId)!
  return { textbookId: book.id, textbook: [book.title, book.publisher, book.edition, book.grade, book.volume].join(' · '), nodeId: node.id, ...(mother ? { motherId: mother.id } : {}), title: selection.kind === 'knowledge' ? node.title : mother!.title, subject: node.subject,
    prompt: mistake?.prompt ?? mother?.prompt ?? node.prompt, explanation: mother?.method ?? node.notes,
    source: mother?.source ?? node.source, reviewed: node.reviewed && (!mother || mother.reviewed),
  }
}

/** Recommend due mistakes, weak knowledge and then unlearned knowledge from the demo evidence. */
export function recommendation(state: PrototypeState): Selection | undefined {
  const candidates: Selection[] = [
    ...state.mistakes.map(item => ({ kind: 'mistake' as const, id: item.id })),
    ...state.knowledge.filter(item => item.level === 'weak').map(item => ({ kind: 'knowledge' as const, id: item.id })),
    ...state.knowledge.filter(item => item.level === 'new').map(item => ({ kind: 'knowledge' as const, id: item.id })),
  ]
  return candidates.find(selection => {
    const content = learningContent(state, selection), node = state.knowledge.find(item => item.id === content.nodeId)!
    return (state.subject === 'all' || content.subject === state.subject) && state.activeTextbooks[content.subject] === content.textbookId && content.reviewed && (!node.prerequisite || state.knowledge.find(item => item.id === node.prerequisite)?.level === 'mastered')
      && !state.tasks.some(task => task.selection.kind === selection.kind && task.selection.id === selection.id && ['finished', 'skipped'].includes(task.stage))
  })
}

function start(state: PrototypeState, task: PlanTask, id: string, date: string) {
  const content = learningContent(state, task.selection)
  if (!task.artifacts[task.method] && !content.reviewed) return
  for (const other of state.tasks) if (other.stage === 'learning') other.stage = 'paused'
  if (!task.artifacts[task.method]) {
    state.artifacts.unshift({ ...content, id, method: task.method, date, step: 0, answer: '', submitted: false })
    task.artifacts[task.method] = id
  }
  task.stage = 'learning'; state.currentId = task.id; state.desk = 'learn'; state.preparing = null
}

/** Declare one isolated learner's synthetic data; registration shares it without persistence. */
export function createLearningPrototypeStore(t: Translate) {
  return defineStore({
    // shortcut: synthetic evidence and generated content; replace with validated resources after the design is chosen.
    init: (): PrototypeState => ({
      region: '', libraryScope: 'current',
      textbooks: (['chinese', 'math', 'english'] as const).map(subject => ({ id: subject, subject, title: t('prototypeSampleTextbook').replace('{subject}', t(subject)), publisher: t('prototypeSamplePublisher'), edition: t('prototypeSampleEdition'), grade: t('prototypeSampleGrade'), volume: t('prototypeSampleVolume') })),
      activeTextbooks: { chinese: 'chinese', math: 'math', english: 'english' },
      knowledge: [
        { id: 'math-base', textbookId: 'math', subject: 'math', title: t('prototypeTenTitle'), source: t('prototypeMathSource'), notes: t('prototypeTenNotes'), prompt: t('prototypeTenPrompt'), evidence: t('prototypeTenEvidence'), level: 'mastered', reviewed: true },
        { id: 'math', textbookId: 'math', subject: 'math', title: t('prototypeMathTopic'), source: t('prototypeMathSource'), notes: t('prototypeMathExplanation'), prompt: t('prototypeMathPrompt'), evidence: t('prototypeMathEvidence'), level: 'weak', prerequisite: 'math-base', reviewed: true },
        { id: 'chinese', textbookId: 'chinese', subject: 'chinese', title: t('prototypeChineseTopic'), source: t('prototypeChineseSource'), notes: t('prototypeChineseExplanation'), prompt: t('prototypeChinesePrompt'), evidence: t('prototypeChineseEvidence'), level: 'weak', reviewed: true },
        { id: 'english', textbookId: 'english', subject: 'english', title: t('prototypeEnglishTopic'), source: t('prototypeEnglishSource'), notes: t('prototypeEnglishExplanation'), prompt: t('prototypeEnglishPrompt'), evidence: t('prototypeEnglishEvidence'), level: 'new', reviewed: true },
      ],
      mothers: [
        { id: 'make-ten', nodeId: 'math', title: t('prototypeMathMother'), prompt: t('prototypeMathPrompt'), method: t('prototypeMathExplanation'), constraints: t('prototypeMathConstraints'), criteria: t('prototypeMathCriteria'), source: t('prototypeMathSource'), reviewed: true },
        { id: 'characters', nodeId: 'chinese', title: t('prototypeChineseMother'), prompt: t('prototypeChinesePrompt'), method: t('prototypeChineseExplanation'), constraints: t('prototypeChineseConstraints'), criteria: t('prototypeChineseCriteria'), source: t('prototypeChineseSource'), reviewed: true },
        { id: 'ten-parts', nodeId: 'math-base', title: t('prototypeTenTitle'), prompt: t('prototypeTenPrompt'), method: t('prototypeTenNotes'), constraints: t('prototypeTenConstraints'), criteria: t('prototypeTenCriteria'), source: t('prototypeMathSource'), reviewed: true },
        { id: 'fruit-names', nodeId: 'english', title: t('prototypeEnglishMother'), prompt: t('prototypeEnglishPrompt'), method: t('prototypeEnglishExplanation'), constraints: t('prototypeEnglishConstraints'), criteria: t('prototypeEnglishCriteria'), source: t('prototypeEnglishSource'), reviewed: true },
      ],
      mistakes: [{ id: 'addition-error', motherId: 'make-ten', prompt: t('prototypeMistakePrompt'), answer: '14', feedback: t('prototypeMistakeFeedback'), date: t('prototypeSampleDate') }],
      tasks: [], artifacts: [], currentId: '', desk: 'learn', library: 'textbooks', subject: 'all', selected: null, artifactId: '', preparing: null, method: 'lesson', maintaining: false,
    }),
    actions: {
      setRegion: (state, region: string) => { state.region = region },
      chooseTextbook: (state, subject: CurriculumSubject, id: string) => { state.activeTextbooks[subject] = id; state.preparing = null },
      addTextbook: (state, book: PrototypeTextbook) => { state.textbooks.push(book); state.activeTextbooks[book.subject] = book.id; state.preparing = null },
      filterTextbooks: (state, scope: PrototypeState['libraryScope']) => { state.libraryScope = scope },
      nextLearning: state => { state.currentId = ''; state.desk = 'learn'; state.subject = 'all' },
      navigate: (state, desk: PrototypeState['desk']) => { state.desk = desk; state.maintaining = false },
      maintainLibrary: state => { state.maintaining = true; state.library = 'knowledge'; state.subject = 'all'; state.selected = null; state.artifactId = '' },
      browse: (state, library: PrototypeState['library'], selected?: Selection) => { state.library = library; state.selected = selected ?? null; state.artifactId = ''; if (selected) { state.selected = selected; const content = learningContent(state, selected); state.subject = content.subject; if (content.textbookId !== state.activeTextbooks[content.subject]) state.libraryScope = 'all' } },
      filter: (state, subject: PrototypeState['subject']) => { state.subject = subject; state.selected = null; state.artifactId = '' },
      prepare: (state, selection: Selection) => { state.preparing = selection; state.subject = learningContent(state, selection).subject; state.method = selection.kind === 'knowledge' ? 'lesson' : 'questions'; state.desk = 'learn'; state.maintaining = false },
      setMethod: (state, method: Method) => { state.method = method },
      cancelPrepare: state => { state.preparing = null },
      arrange: (state, planned: boolean, begin: boolean, id: string, date: string) => {
        if (!state.preparing) return
        const content = learningContent(state, state.preparing)
        if (!content.reviewed) return
        let task = state.tasks.find(item => item.selection.kind === state.preparing!.kind && item.selection.id === state.preparing!.id && item.method === state.method && !['finished', 'skipped'].includes(item.stage))
        if (!task) { task = { id, textbookId: content.textbookId, textbook: content.textbook, selection: { ...state.preparing }, title: content.title, subject: content.subject, method: state.method, planned, stage: 'ready', artifacts: {} }; state.tasks.push(task); task = state.tasks[state.tasks.length - 1]! }
        task.planned ||= planned
        if (begin) start(state, task, `artifact-${id}`, date)
        else { state.preparing = null; state.desk = 'plan' }
      },
      startTask: (state, taskId: string, artifactId: string, date: string) => { const task = state.tasks.find(item => item.id === taskId); if (task) start(state, task, artifactId, date) },
      changeTask: (state, id: string, change: Partial<Pick<PlanTask, 'stage' | 'method' | 'planned'>>) => {
        const task = state.tasks.find(item => item.id === id)!
        if (change.method && change.method !== task.method && task.stage === 'learning') task.stage = 'paused'
        Object.assign(task, change)
      },
      moveTask: (state, id: string, direction: number) => {
        const planned = state.tasks.filter(item => item.planned), position = planned.findIndex(item => item.id === id), target = planned[position + direction]
        if (!target) return
        const from = state.tasks.findIndex(item => item.id === id), to = state.tasks.findIndex(item => item.id === target.id)
        const [task] = state.tasks.splice(from, 1); state.tasks.splice(to, 0, task!)
      },
      answer: (state, id: string, answer: string) => { const item = state.artifacts.find(item => item.id === id)!; item.answer = answer; item.submitted = false },
      submit: (state, id: string) => { const item = state.artifacts.find(item => item.id === id)!; if (item.answer.trim()) item.submitted = true },
      step: (state, id: string, step: number) => { state.artifacts.find(item => item.id === id)!.step = step },
      inspectArtifact: (state, id: string) => { state.artifactId = id; state.library = 'artifacts'; state.subject = 'all' },
      saveKnowledge: (state, id: string, notes: string, source: string) => { Object.assign(state.knowledge.find(item => item.id === id)!, { notes, source, reviewed: false }) },
      saveMother: (state, mother: Mother) => { const index = state.mothers.findIndex(item => item.id === mother.id); if (index < 0) state.mothers.push({ ...mother, reviewed: false }); else state.mothers[index] = { ...mother, reviewed: false } },
      review: (state, selection: Selection) => { if (selection.kind === 'knowledge') state.knowledge.find(item => item.id === selection.id)!.reviewed = true; if (selection.kind === 'mother') state.mothers.find(item => item.id === selection.id)!.reviewed = true },
    },
  })
}
