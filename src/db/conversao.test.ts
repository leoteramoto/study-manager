import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { criarBanco, db } from './banco'
import { lerDadosAtuais, validarBackup } from './backupRepositorio'
import { lerCopiaFormatoAntigo } from './conversao'
import { popularDadosDeTeste } from './seedDesenvolvimento'
import { garantirConfiguracoesPadrao } from './configuracoesRepositorio'

const NOME = 'conversao-teste'
const AGORA = new Date('2026-11-22T15:00:00.000Z')

/** Linhas como a versão 1 do app as gravava. */
async function linhasV1() {
  await db.open()
  await garantirConfiguracoesPadrao()
  await db.configuracoes.update('app', { fusoHorario: 'America/Sao_Paulo' })
  await popularDadosDeTeste(AGORA)
  const { objetivos, materias, planejamento, registros, configuracoes } = await lerDadosAtuais()
  const sem = (linha: object, campos: string[]) =>
    Object.fromEntries(Object.entries(linha).filter(([campo]) => !campos.includes(campo)))
  return {
    objetivos: objetivos.map((o) =>
      sem(o, ['dataProva', 'descontoPorErro', 'semanasRetaFinal', 'idsEquivalentes']),
    ),
    materias: materias.map((m) =>
      sem(m, ['bloco', 'questoesEdital', 'pesoEdital', 'idsEquivalentes']),
    ),
    planejamento,
    registros,
    configuracoes: [
      {
        ...sem(configuracoes, [
          'ritmoEstudo',
          'intervalosRevisaoDias',
          'metaDoMes',
          'minutosPorDia',
          'ajustesDia',
          'blocoMinimoMin',
        ]),
        schemaVersion: 1,
      },
    ],
    sessaoAtiva: [{ id: 'atual', materiaId: materias[0]?.id, estado: 'pausado' }],
  }
}

type LinhasV1 = Awaited<ReturnType<typeof linhasV1>>

async function criarBancoV1(linhas?: LinhasV1) {
  const antigo = new Dexie(NOME)
  antigo.version(1).stores({
    objetivos: 'id, &sigla, ordem',
    materias: 'id, &codigo, objetivoId, [objetivoId+ordem]',
    planejamento: 'materiaId',
    registros: 'id, data, materiaId, [materiaId+data]',
    sessaoAtiva: 'id',
    configuracoes: 'id',
  })
  await antigo.open()
  for (const [tabela, conteudo] of Object.entries(linhas ?? {})) {
    await antigo.table(tabela).bulkAdd(conteudo)
  }
  return antigo
}

beforeEach(async () => {
  await db.delete()
  await Dexie.delete(NOME)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  db.close()
})

describe('cópia antes da conversão (RN97)', () => {
  it('sem banco, com banco vazio ou já convertido: nada a copiar', async () => {
    expect(await lerCopiaFormatoAntigo(NOME)).toBeNull()
    expect(await Dexie.exists(NOME)).toBe(false)
    const vazio = await criarBancoV1()
    vazio.close()
    expect(await lerCopiaFormatoAntigo(NOME)).toBeNull()
    const novo = criarBanco(NOME)
    await novo.open()
    novo.close()
    expect(await lerCopiaFormatoAntigo(NOME)).toBeNull()
  })

  it('gera um arquivo no formato 1, restaurável, sem converter o banco', async () => {
    const linhas = await linhasV1()
    const antigo = await criarBancoV1(linhas)
    antigo.close()
    const copia = await lerCopiaFormatoAntigo(NOME, AGORA)
    expect(copia?.arquivo?.nome).toBe('study-manager-antes-da-atualizacao-2026-11-22-1200.json')
    const envelope = JSON.parse(copia?.arquivo?.conteudo ?? '') as {
      schemaVersion: number
      dados: object
    }
    expect(envelope.schemaVersion).toBe(1)
    expect(Object.keys(envelope.dados).sort()).toEqual([
      'configuracoes',
      'materias',
      'objetivos',
      'planejamento',
      'registros',
    ])
    const lido = await validarBackup(copia?.arquivo?.conteudo ?? '')
    expect(lido.schemaVersionOriginal).toBe(1)
    expect(lido.dados.registros).toHaveLength(linhas.registros.length)

    const depois = new Dexie(NOME)
    await depois.open()
    expect(depois.verno).toBe(1)
    depois.close()
  })

  it('avisa quando a cópia não pode ser montada', async () => {
    const antigo = await criarBancoV1(await linhasV1())
    antigo.close()
    vi.stubGlobal('crypto', {})
    expect(await lerCopiaFormatoAntigo(NOME)).toEqual({ arquivo: null })
  })
})

describe('conversão do banco para o formato atual', () => {
  it('mantém todas as linhas e a sessão, e preenche só os campos novos', async () => {
    const linhas = await linhasV1()
    const esperado = await lerDadosAtuais()
    // Uma aba antiga aberta não impede a conversão.
    const abaAntiga = await criarBancoV1(linhas)
    const novo = criarBanco(NOME)
    await novo.open()
    expect(await lerDadosAtuais(novo)).toEqual(esperado)
    expect(await novo.sessaoAtiva.toArray()).toEqual(linhas.sessaoAtiva)
    abaAntiga.close()
    novo.close()
  })

  it('falha no meio não converte nada', async () => {
    const linhas = await linhasV1()
    const antigo = await criarBancoV1(linhas)
    antigo.close()
    const novo = criarBanco(NOME)
    // Linha que não pode ser alterada: a conversão das matérias falha.
    novo.materias.hook('updating', () => {
      throw new Error('disco cheio')
    })
    await expect(novo.open()).rejects.toThrow()
    novo.close()
    const depois = new Dexie(NOME)
    await depois.open()
    expect(depois.verno).toBe(1)
    expect(await depois.table('objetivos').toArray()).toEqual(
      expect.arrayContaining(linhas.objetivos),
    )
    expect(await depois.table('materias').count()).toBe(linhas.materias.length)
    depois.close()
  })
})

describe('banco nos formatos 2 e 3 (RN57, RN97, RN113)', () => {
  const sem = (linhas: readonly object[], campos: readonly string[]) =>
    linhas.map((linha) =>
      Object.fromEntries(Object.entries(linha).filter(([campo]) => !campos.includes(campo))),
    )

  /** Banco como as versões anteriores o deixavam: o índice é o mesmo nos dois formatos. */
  async function criarBancoAntigo(formato: 2 | 3) {
    const { objetivos, materias, configuracoes, ...linhas } = await lerComoAtual()
    const antigo = new Dexie(NOME)
    antigo.version(formato).stores({
      objetivos: 'id, &sigla, ordem',
      materias: 'id, &codigo, objetivoId, [objetivoId+ordem]',
      planejamento: 'materiaId',
      registros: 'id, data, materiaId, [materiaId+data]',
      sessaoAtiva: 'id',
      configuracoes: 'id',
      topicos: 'id, materiaId',
      marcacoes: 'id, topicoId',
      questoes: 'id, materiaId, topicoId, data',
    })
    await antigo.open()
    for (const [tabela, conteudo] of Object.entries(linhas)) {
      await antigo.table(tabela).bulkAdd(conteudo)
    }
    const campos = ['idsEquivalentes', ...(formato === 2 ? ['questoesEdital', 'pesoEdital'] : [])]
    await antigo.table('objetivos').bulkAdd(sem(objetivos, ['idsEquivalentes']))
    await antigo.table('materias').bulkAdd(sem(materias, campos))
    await antigo.table('configuracoes').add({ ...configuracoes, schemaVersion: formato })
    antigo.close()
  }

  async function lerComoAtual() {
    await db.open()
    await garantirConfiguracoesPadrao()
    await popularDadosDeTeste(AGORA)
    const [materia] = await db.materias.toArray()
    const datas = { criadoEm: AGORA.toISOString(), atualizadoEm: AGORA.toISOString() }
    const topicoId = crypto.randomUUID()
    await db.topicos.add({
      id: topicoId,
      materiaId: materia?.id ?? '',
      titulo: 'Crase',
      codigo: null,
      prioridade: null,
      ordem: 1,
      ativo: true,
      idsEquivalentes: [],
      ...datas,
    })
    await db.marcacoes.add({
      id: crypto.randomUUID(),
      topicoId,
      tipo: 'teoria',
      data: '2026-11-20',
      excluidoEm: null,
      ...datas,
    })
    return lerDadosAtuais()
  }

  it.each([2, 3] as const)(
    'a cópia sai no formato %i, com tópicos e marcações, e a conversão não muda mais nada',
    async (formato) => {
      await criarBancoAntigo(formato)
      const esperado = await lerDadosAtuais()
      const copia = await lerCopiaFormatoAntigo(NOME, AGORA)
      const lido = await validarBackup(copia?.arquivo?.conteudo ?? '')
      expect(lido.schemaVersionOriginal).toBe(formato)
      expect(lido.dados.marcacoes).toEqual(esperado.marcacoes)
      const novo = criarBanco(NOME)
      await novo.open()
      expect(await lerDadosAtuais(novo)).toEqual(esperado)
      novo.close()
    },
  )
})
