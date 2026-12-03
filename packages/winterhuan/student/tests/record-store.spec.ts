import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, onTestFinished } from 'vitest'
import { StudentRecordStore } from '../src/records/store.ts'
import { nodeStudyFiles } from '../src/files/node.ts'

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'student-record-store-'))
  const stores: StudentRecordStore[] = []
  const open = (name = 'records.sqlite') => { const store = new StudentRecordStore(join(root, name)); stores.push(store); return store }
  onTestFinished(async () => { for (const store of stores) store.close(); await rm(root, { recursive: true, force: true }) })
  return { root, open }
}

it('rolls back a conflicting multi-record operation and observes another connection after restart', async () => {
  const f = await fixture(), store = f.open()
  store.initialize([{ path: '.study/settings.json', body: 'original' }])
  expect(() => store.commit([{ path: '.study/blocks/a.json', body: 'answer', expected: null }, { path: '.study/settings.json', body: 'wrong', expected: '2' }])).toThrow('changed')
  expect(store.read('.study/blocks/a.json')).toBeUndefined()
  store.commit([{ path: '.study/blocks/a.json', body: 'answer', expected: null }, { path: '.study/settings.json', body: 'updated', expected: '1' }])
  const reopened = f.open()
  expect(reopened.initialized).toBe(true)
  expect(reopened.read('.study/blocks/a.json')?.body).toBe('answer')
  expect(reopened.read('.study/settings.json')?.revision).toBe(2)
  expect(() => reopened.commit([{ path: '.study/settings.json', body: 'stale', expected: '1' }])).toThrow('changed')
})

it('makes initialization atomic and does not overwrite a completed import', async () => {
  const f = await fixture(), store = f.open()
  expect(() => store.initialize([{ path: '.study/settings.json', body: 'one' }, { path: '.study/settings.json', body: 'duplicate' }])).toThrow()
  expect(store.initialized).toBe(false)
  expect(store.rows()).toEqual([])
  store.initialize([{ path: '.study/settings.json', body: 'first' }])
  store.initialize([{ path: '.study/settings.json', body: 'replacement' }])
  expect(store.read('.study/settings.json')?.body).toBe('first')
})

it('backs up committed WAL records without losing later writes', async () => {
  const f = await fixture(), store = f.open()
  store.initialize([])
  store.commit([{ path: '.study/blocks/first.json', body: 'first answer', expected: null }])
  await store.backup(join(f.root, 'backup.sqlite'))
  store.commit([{ path: '.study/blocks/second.json', body: 'second answer', expected: null }])
  const backup = f.open('backup.sqlite')
  expect(backup.rows().map(row => row.body)).toEqual(['first answer'])
  expect(store.rows().map(row => row.body)).toEqual(['first answer', 'second answer'])
})

it('isolates formal records from workspace writes and rejects a stale validation snapshot', async () => {
  const f = await fixture(), store = f.open()
  store.initialize([{ path: '.study/settings.json', body: 'host data' }])
  const files = store.files(nodeStudyFiles(f.root)), signal = new AbortController().signal
  expect(Buffer.from(await files.read('.study/settings.json', signal, 100)).toString()).toBe('host data')
  expect(files.remove).toBeUndefined()
  const snapshot = store.rows().map(({ path, revision }) => ({ path, revision }))
  store.commit([{ path: '.study/blocks/concurrent.json', body: 'new', expected: null }])
  expect(() => store.commit([{ path: '.study/settings.json', body: 'stale', expected: '1' }], snapshot)).toThrow('validation')
  expect(() => store.commit([{ path: '.study/blocks/../settings.json', body: 'bad', expected: null }])).toThrow('path')
})
