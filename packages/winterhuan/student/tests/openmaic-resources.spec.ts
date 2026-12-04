import { readdir } from 'node:fs/promises'
import { expect, it } from 'vitest'
import { createStudySkillProvider } from '../src/skill-provider.ts'

it('provides study with official teaching skills and no website skill copies', async () => {
  const provider = createStudySkillProvider()
  const candidates = await provider.list()
  expect(candidates.map(item => item.name)).toEqual(['study'])
  const study = await provider.get(candidates[0]!)
  for (const name of ['openmaic-teach', 'openmaic-slide', 'openmaic-widget', 'openmaic-render']) {
    expect(study?.content).toContain(name)
  }
  expect(study?.content).not.toMatch(/references\/|textbooks\//u)
  expect(await readdir(new URL('../knowledge/skills/study/', import.meta.url))).toEqual(['SKILL.md'])
})
