/** Authenticated CLI transport to the same session-authorized Host operations as the Client. */
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import type { CourseCommand } from './courses.ts'

/** Call the configured Host using an operator-provided session cookie; never open SQLite directly. */
export async function callCourseHost(url: string, sessionId: string, cookie: string, command: CourseCommand, signal: AbortSignal, request: typeof fetch = fetch) {
  const base = new URL(url)
  if (base.username || base.password || base.search || base.hash || base.pathname !== '/' || base.protocol !== 'https:' && !(base.protocol === 'http:' && ['127.0.0.1', '[::1]', 'localhost'].includes(base.hostname))) throw new Error('Use an HTTPS Host origin, or HTTP on loopback.')
  if (!sessionId || !cookie || /[\r\n]/u.test(cookie)) throw new Error('Set --session (or DSH_SESSION_ID) and STUDENT_HOST_COOKIE for the authorized Host.')
  const method = 'student/course'
  const response = await request(new URL(`/api/${method}`, base), { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify({ type: 'client-request', rpcId: randomUUID(), method, payload: { args: { sessionId, command } } }), redirect: 'error', signal })
  if (!response.ok) throw new Error(`Student Host returned HTTP ${response.status}.`)
  const result = z.object({ result: z.discriminatedUnion('ok', [z.object({ ok: z.literal(true), value: z.json() }), z.object({ ok: z.literal(false), error: z.object({ message: z.string() }) })]) }).parse(await response.json()).result
  if (!result.ok) throw new Error(result.error.message)
  return result.value
}
