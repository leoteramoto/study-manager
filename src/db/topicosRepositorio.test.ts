import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { gerarBackupValidado } from './backupRepositorio'
import { db } from './banco'
import {
  definirIntervalos,
  definirRitmo,
  garantirConfiguracoesPadrao,
  obterConfiguracoes,
} from './configuracoesRepositorio'
import { importarEdital } from './editalRepositorio'
import { criarMateria, arquivarMateria } from './materiasRepositorio'
import { criarObjetivo, definirConcurso } from './objetivosRepositorio'
import { buscarUltimosEstudos, excluirRegistro, lancarManual } from './registrosRepositorio'
import {
  criarTopico,
  criarTopicosDaLista,
  definirTopicoAtivo,
  desfazerRevisao,
  desfazerTeoria,
  editarTopico,
  listarMarcacoes,
  listarTopicos,
  marcarRevisao,
  marcarTeoria,
  moverTopico,
} from './topicosRepositorio'
import { lerEdital } from '@/domain/edital'
import { calcularSituacao } from '@/domain/topicos'

// 22h do dia 10 em São Paulo; já é dia 11 em UTC.
const AGORA = new Date('2027-01-11T01:00:00.000Z')
let materiaId = ''

beforeEach(async () => {
  await db.delete()
  await db.open()
  await garantirConfiguracoesPadrao()
  await db.configuracoes.update('app', { fusoHorario: 'America/Sao_Paulo' })
  const objetivo = await criarObjetivo({ nome: 'ANPD', sigla: 'ANPD' })
  materiaId = (
    await criarMateria(objetivo.id, { nome: 'Português', descricao: '', cor: '#4f46e5' })
  ).id
})

afterEach(() => {
  db.close()
})

const novo = (titulo: string) => ({ titulo, codigo: '', prioridade: null })
const titulos = async () =>
  (await listarTopicos())
    .filter((t) => t.ativo)
    .sort((a, b) => a.ordem - b.ordem)
    .map((t) => t.titulo)

describe('tópicos (RN64)', () => {
  it('cria, cola uma lista sem repetir, reordena e arquiva', async () => {
    const crase = await criarTopico(materiaId, { ...novo(' Crase '), prioridade: 'alta' })
    const lista = await criarTopicosDaLista(materiaId, 'Regência\n\n  CRASE.\nVerbos\nRegencia')
    expect(lista).toMatchObject({
      novos: ['Regência', 'Verbos'],
      repetidos: ['CRASE.', 'Regencia'],
    })
    await moverTopico(crase.id, 'descer', false)
    expect(await titulos()).toEqual(['Regência', 'Crase', 'Verbos'])
    await definirTopicoAtivo(crase.id, false)
    expect(await titulos()).toEqual(['Regência', 'Verbos'])
    await expect(criarTopico(materiaId, novo('crase'))).rejects.toThrow(/"Crase" \(arquivado\)/)
    await expect(gerarBackupValidado()).resolves.toBeDefined()
  })

  it('edita sem mexer nas marcações e bloqueia título repetido', async () => {
    const a = await criarTopico(materiaId, novo('A'))
    await criarTopico(materiaId, novo('B'))
    await marcarTeoria(a.id, '2027-01-02', AGORA)
    await editarTopico(a.id, { titulo: 'a', codigo: ' 1.1 ', prioridade: 'media' })
    expect(await db.topicos.get(a.id)).toMatchObject({ titulo: 'a', codigo: '1.1' })
    await expect(editarTopico(a.id, novo('b'))).rejects.toThrow(/já tem o tópico "B"/)
    expect(await listarMarcacoes()).toHaveLength(1)
  })

  it('não cria em matéria arquivada', async () => {
    await arquivarMateria(materiaId)
    await expect(criarTopico(materiaId, novo('A'))).rejects.toThrow(/arquivada/)
    await expect(criarTopicosDaLista(materiaId, 'A')).rejects.toThrow(/arquivada/)
  })
})

describe('teoria e revisões (RN66, RN69)', () => {
  const situacao = async () => calcularSituacao(await listarMarcacoes(), [1, 7, 30])

  it('marca, corrige e desfaz, sem apagar nada do banco', async () => {
    const { id } = await criarTopico(materiaId, novo('A'))
    await expect(marcarRevisao(id, '2027-01-05', AGORA)).rejects.toThrow(/teoria antes/)
    await marcarTeoria(id, '2027-01-04', AGORA)
    await marcarTeoria(id, '2027-01-05', AGORA)
    expect(await situacao()).toMatchObject({
      teoriaEm: '2027-01-05',
      proximaRevisaoEm: '2027-01-06',
    })
    await expect(marcarRevisao(id, '2027-01-05', AGORA)).rejects.toThrow(/depois do dia/)
    await marcarRevisao(id, '2027-01-08', AGORA)
    await expect(marcarRevisao(id, '2027-01-08', AGORA)).rejects.toThrow(/já tem uma revisão/)
    expect((await situacao()).proximaRevisaoEm).toBe('2027-01-14')
    await desfazerRevisao(id, AGORA)
    expect((await situacao()).revisoes).toEqual([])
    await marcarRevisao(id, '2027-01-08', AGORA)
    await desfazerTeoria(id, AGORA)
    await desfazerRevisao(id, AGORA)
    expect((await situacao()).teoriaEm).toBeNull()
    expect(await db.marcacoes.count()).toBe(4)
    await expect(gerarBackupValidado()).resolves.toBeDefined()
  })

  it('recusa data inexistente e futura, no fuso configurado', async () => {
    const { id } = await criarTopico(materiaId, novo('A'))
    await expect(marcarTeoria(id, '2027-02-30', AGORA)).rejects.toThrow(/válida/)
    await expect(marcarTeoria(id, '2027-01-11', AGORA)).rejects.toThrow(/futura/)
    await marcarTeoria(id, '2027-01-10', AGORA)
    await expect(marcarTeoria('nada', '2027-01-10', AGORA)).rejects.toThrow(/não encontrado/)
  })
})

describe('concurso, ritmo e intervalos', () => {
  it('grava e valida', async () => {
    const [objetivo] = await db.objetivos.toArray()
    const id = objetivo?.id ?? ''
    await definirConcurso(id, { dataProva: '2027-04-18', descontoPorErro: 0.5 })
    await db.objetivos.update(id, { semanasRetaFinal: 4 })
    await definirConcurso(id, { dataProva: null, descontoPorErro: 0.5 })
    expect(await db.objetivos.get(id)).toMatchObject({ dataProva: null, semanasRetaFinal: null })
    await expect(definirConcurso(id, { dataProva: null, descontoPorErro: 2 })).rejects.toThrow()

    await definirRitmo('alternar')
    await definirIntervalos([2, 10])
    await expect(definirIntervalos([10, 2])).rejects.toThrow(/crescente/)
    expect(await obterConfiguracoes()).toMatchObject({
      ritmoEstudo: 'alternar',
      intervalosRevisaoDias: [2, 10],
    })
  })
})

describe('último estudo por matéria (RN76)', () => {
  it('usa o histórico inteiro e ignora excluídos', async () => {
    await lancarManual({ data: '2026-11-02', minutos: 30, materiaId }, AGORA)
    const novo = await lancarManual({ data: '2027-01-09', minutos: 30, materiaId }, AGORA)
    expect((await buscarUltimosEstudos([materiaId, 'x'])).get(materiaId)).toMatch(/^2027-01-09\|/)
    await excluirRegistro(novo.id)
    const ultimos = await buscarUltimosEstudos([materiaId, 'x'])
    expect(ultimos.get(materiaId)).toMatch(/^2026-11-02\|/)
    expect(ultimos.has('x')).toBe(false)
  })
})

describe('importarEdital', () => {
  const edital = (sigla: string, topicos: { id: string; titulo: string }[]) => {
    const lido = lerEdital(
      JSON.stringify({
        app: 'study-manager',
        tipo: 'edital',
        versao: 1,
        objetivo: { nome: 'ANPD', sigla, dataProva: '2027-04-18', descontoPorErro: 1 },
        materias: [{ nome: 'Português', topicos }],
      }),
    )
    if (!lido.ok) throw new Error(lido.erro)
    return lido.valor
  }
  const escolhas = { ligacoes: {}, aceitarDadosDoConcurso: true }
  const id = '5b0f7f0a-3c1d-4b8e-9a55-1f2e3d4c5b6a'

  it('grava uma vez, repete sem mudar nada e mantém o backup válido', async () => {
    const arquivo = edital('ANPD', [{ id, titulo: 'Crase' }])
    expect(await importarEdital(arquivo, escolhas)).toMatchObject({
      nadaMudou: false,
      materiasExistentes: 1,
      topicosNovos: 1,
    })
    expect(await importarEdital(arquivo, escolhas)).toMatchObject({ nadaMudou: true })
    expect(await db.topicos.count()).toBe(1)
    expect(await db.planejamento.count()).toBe(0)
    await expect(gerarBackupValidado()).resolves.toBeDefined()
  })

  it('com problema, nada é gravado', async () => {
    await criarTopico(materiaId, novo('Meu tópico'))
    const antes = await db.topicos.toArray()
    await expect(
      importarEdital(edital('ANPD', [{ id, titulo: 'Crase' }]), escolhas),
    ).rejects.toThrow(/próxima versão/)
    expect(await db.topicos.toArray()).toEqual(antes)
    expect((await db.objetivos.toArray())[0]?.dataProva).toBeNull()
  })
})
