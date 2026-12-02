/** The preview plans stable references to retained OpenMAIC content. */
import { defineStore } from '@deepseek-ai/dsh-client-store'
import type { InteractiveLessons } from '../openmaic.ts'
import type { StudentSessionId } from '../types.ts'
import type { Dashboard } from '../dashboard.ts'
import { sectionReadiness } from '../courses.ts'

export type WorkbenchPage = 'library' | 'plan'

export interface MenuEntry {
  key: string
  id: string
  kind: 'lesson' | 'component'
  title: string
  source: string
  suggested: boolean
  referenceOnly?: boolean
  continuing?: boolean
  sourceLessonId?: string | undefined
}
type School = Pick<NonNullable<Dashboard['study']>, 'courses' | 'materials'>

/** Match retained learning resources to the learner’s adopted book and confirmed school position. */
export function learningMenu(catalog: InteractiveLessons, school: School, learnerId: string, termId: string, page: WorkbenchPage = 'plan'): MenuEntry[] {
  if (catalog.error) return []
  const rows: MenuEntry[] = []
  const sections = (catalog.courses ?? []).filter(course => course.learnerId === learnerId && course.termId === termId).flatMap(course => {
    const adoption = school.courses.find(item => item.subject === course.subject)
    const book = school.materials.find(item => item.id === adoption?.materialId)
    return course.sections.map(section => {
      const material = course.materials.find(item => item.revision === section.materialRevision)
      const current = !!material && book?.editionStatus === 'identified' && book.edition === material.edition && adoption?.unit === course.unit
        && material.revision === course.currentMaterialRevision && sectionReadiness(course, section.id) === 'ready'
      return { course, section, current, source: [material?.edition === book?.edition ? book?.title : undefined, material?.edition, course.unit, section.title].filter(Boolean).join(' · ') }
    })
  })
  for (const lesson of catalog.lessons) {
    if (lesson.learnerId !== learnerId || lesson.termId !== termId || !lesson.learnerKey || !lesson.blockId || !lesson.feedback || !lesson.classroomId || lesson.status !== 'ready') continue
    if (lesson.quality?.status === 'rejected' || (lesson.purpose && !lesson.quality?.reviewId)) continue
    const linked = sections.find(({ course, section }) => course.id === lesson.course?.id && section.id === lesson.course.sectionId && section.lessonId === lesson.id)
    if (lesson.course && (!linked || linked.section.materialRevision !== lesson.course.materialRevision || (!linked.current && page === 'plan'))) continue
    rows.push({ key: 'lesson:' + lesson.id, id: lesson.id, kind: 'lesson', title: lesson.title, source: linked?.source ?? '',
      referenceOnly: !!linked && !linked.current, suggested: !!linked?.current && lesson.activity?.state !== 'ended', continuing: lesson.activity?.state === 'paused' || lesson.activity?.state === 'learning' })
  }
  for (const mini of catalog.miniLessons ?? []) {
    if (mini.learnerId !== learnerId || mini.termId !== termId) continue
    const parent = mini.sourceLessonId && catalog.lessons.find(lesson => lesson.id === mini.sourceLessonId)
    const playable = rows.find(row => row.kind === 'lesson' && row.id === mini.sourceLessonId)
    if (parent && !playable) continue
    // Component sources can fall outside the recent classroom page. The unit directory is independent of pagination.
    const matches = sections.filter(({ course, section }) => course.subject === mini.subject && (mini.sourceLessonId
      ? section.lessonId === mini.sourceLessonId
      : section.scope.id === mini.scope.id && mini.goalIds.every(id => section.goalIds.includes(id))))
    const linked = matches.find(item => item.current) ?? matches[0]
    const referenceOnly = !!playable?.referenceOnly || (!!linked && !linked.current)
    if (referenceOnly && page === 'plan') continue
    rows.push({ key: 'component:' + mini.id + ':' + mini.contentHash, id: mini.id, kind: 'component', title: mini.scope.description,
      source: linked?.source ?? playable?.source ?? '', referenceOnly, suggested: !!linked?.current || !!playable?.suggested, sourceLessonId: mini.sourceLessonId })
  }
  return rows
}

/** Continue an active lesson first, then offer a related component from the confirmed scope. */
export function suggestedMenu(rows: MenuEntry[]) {
  const candidates = rows.filter(item => item.suggested)
  const first = candidates.find(item => item.continuing) ?? candidates[0]
  if (!first) return []
  const companion = first.kind === 'lesson' && candidates.find(item => item.sourceLessonId === first.id)
  const next = companion || candidates.find(item => item.key !== first.key && item.source === first.source) || candidates.find(item => item.key !== first.key)
  return next ? [first.key, next.key] : [first.key]
}

/** Keep menu choices scoped to the workspace, learner, term and day in this preview. */
export function createLearningPrototypeStore() {
  return defineStore({
    init: () => ({ page: 'library' as WorkbenchPage, sessionId: undefined as StudentSessionId | undefined, plans: {} as Record<string, { order: string[]; finished: string[] }> }),
    actions: {
      navigate: (state, page: WorkbenchPage, sessionId?: StudentSessionId) => { state.page = page; if (sessionId) state.sessionId = sessionId },
      order: (state, scope: string, order: string[]) => { state.plans[scope] = { order, finished: state.plans[scope]?.finished ?? [] } },
      finish: (state, scope: string, key: string) => { const plan = state.plans[scope]; if (plan && !plan.finished.includes(key)) plan.finished.push(key) },
    },
  })
}
