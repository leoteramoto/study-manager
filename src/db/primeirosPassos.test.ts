import { afterEach, beforeEach, expect, it } from 'vitest'
import { db } from './banco'
import { criarObjetivoComMaterias } from './primeirosPassos'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

afterEach(() => {
  db.close()
})

it('cria o objetivo e as matérias já no mês, sem linhas vazias nem repetidas (RN106)', async () => {
  await criarObjetivoComMaterias(
    { nome: 'Polícia Federal', sigla: 'pf' },
    ' Direito  Penal \n\ndireito penal\nRedes',
  )
  const materias = await db.materias.toCollection().sortBy('ordem')
  expect(materias.map((m) => m.nome)).toEqual(['Direito Penal', 'Redes'])
  expect(new Set(materias.map((m) => m.cor)).size).toBe(2)
  expect((await db.planejamento.toArray()).map((i) => i.materiaId).sort()).toEqual(
    materias.map((m) => m.id).sort(),
  )
})

it('nada é gravado quando falta matéria ou uma delas é inválida', async () => {
  await expect(criarObjetivoComMaterias({ nome: 'PF', sigla: 'PF' }, ' \n')).rejects.toThrow(
    'pelo menos uma matéria',
  )
  await expect(
    criarObjetivoComMaterias({ nome: 'PF', sigla: 'PF' }, `Redes\n${'x'.repeat(500)}`),
  ).rejects.toThrow()
  expect(await db.objetivos.count()).toBe(0)
  expect(await db.materias.count()).toBe(0)
})
