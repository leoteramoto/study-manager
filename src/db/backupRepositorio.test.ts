import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { criarBanco, db, NOME_BANCO } from './banco'
import {
  ErroDadosMudaram,
  existeSessaoAtiva,
  gerarBackup,
  gerarCopiaBancoComFalha,
  gerarCopiaSeguranca,
  juntarBackup,
  lerDadosAtuais,
  MENSAGEM_FALHA_COPIA,
  MENSAGEM_SEM_ESPACO,
  MENSAGEM_SESSAO_ATIVA,
  MENSAGEM_TROCA_INTERROMPIDA,
  preverJuncao,
  registrarBackupFeito,
  restaurarBackup,
  restaurarEmBancoNovo,
  validarBackup,
} from './backupRepositorio'
import { garantirConfiguracoesPadrao, obterConfiguracoes } from './configuracoesRepositorio'
import { arquivarMateria, criarMateria, editarMateria } from './materiasRepositorio'
import { arquivarObjetivo, criarObjetivo } from './objetivosRepositorio'
import { popularDadosDeTeste } from './seedDesenvolvimento'
import type { SessaoAtiva } from './tipos'
import { type DadosBackup, VERSAO_SCHEMA } from '@/domain/backup'
import { MENSAGEM_SEM_CRIPTOGRAFIA } from '@/lib/criptografia'

const AGORA = new Date('2026-11-22T15:00:00.000Z')

beforeEach(async () => {
  await db.delete()
  await db.open()
  await garantirConfiguracoesPadrao()
  await db.configuracoes.update('app', { fusoHorario: 'America/Sao_Paulo' })
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  db.close()
})

/** Seed + objetivo arquivado + matéria arquivada (o seed já tem um registro excluído). */
async function cenarioCompleto() {
  await popularDadosDeTeste(AGORA)
  const concurso = await criarObjetivo({ nome: 'Tribunais', sigla: 'TRT' })
  await criarMateria(concurso.id, {
    nome: 'Processo do Trabalho',
    descricao: 'Rito',
    cor: '#9333ea',
  })
  await arquivarObjetivo(concurso.id)
  const [pf] = await db.objetivos.where('sigla').equals('PF').toArray()
  const avulsa = await criarMateria(pf?.id ?? '', {
    nome: 'Informática',
    descricao: '',
    cor: '#475569',
  })
  await arquivarMateria(avulsa.id)
}

function sessaoEmAndamento(materiaId: string): SessaoAtiva {
  const inicio = AGORA.toISOString()
  return {
    id: 'atual',
    materiaId,
    duracaoPlanejadaMin: 60,
    inicioEm: inicio,
    segmentoInicioEm: inicio,
    acumuladoSeg: 0,
    ultimoHeartbeatEm: inicio,
    estado: 'em_andamento',
    tipoEncerramento: null,
    fimEm: null,
    motivoPausaAutomatica: null,
    pausaDetectadaEm: null,
  }
}

describe('gerarBackup (RN32)', () => {
  it('dados do seed de desenvolvimento passam na validação do próprio app', async () => {
    await popularDadosDeTeste(AGORA)
    const arquivo = await gerarBackup(AGORA)
    expect(arquivo.nome).toBe('study-manager-backup-2026-11-22-1200.json')
    const backup = await validarBackup(arquivo.conteudo)
    expect(backup.dados.registros).toHaveLength(8)
  })

  it('inclui arquivados e registros excluídos, e não inclui a sessão ativa', async () => {
    await cenarioCompleto()
    await db.sessaoAtiva.put(sessaoEmAndamento((await db.materias.toArray())[0]?.id ?? ''))
    const { dados } = await validarBackup((await gerarBackup(AGORA)).conteudo)
    expect(dados.objetivos.some((o) => !o.ativo)).toBe(true)
    expect(dados.materias.filter((m) => !m.ativo)).toHaveLength(2)
    expect(dados.registros.filter((r) => r.excluidoEm !== null)).toHaveLength(1)
    expect(dados).not.toHaveProperty('sessaoAtiva')
  })

  it('não gera o arquivo quando os dados atuais seriam recusados na restauração', async () => {
    await popularDadosDeTeste(AGORA)
    const [registro] = await db.registros.filter((r) => r.origem === 'cronometro').toArray()
    if (!registro) throw new Error('sem registro')
    await db.registros.put({ ...registro, duracaoPlanejadaMin: 600 })
    await expect(gerarBackup(AGORA)).rejects.toThrow(
      'O backup não foi gerado porque os dados atuais não passaram na validação.',
    )
  })

  it('não altera ultimoBackupEm sozinho; registrarBackupFeito altera', async () => {
    const arquivo = await gerarBackup(AGORA)
    expect((await obterConfiguracoes())?.ultimoBackupEm).toBeNull()
    await registrarBackupFeito(arquivo.exportadoEm)
    expect((await obterConfiguracoes())?.ultimoBackupEm).toBe(AGORA.toISOString())
  })
})

describe('sem crypto.subtle (página fora de contexto seguro)', () => {
  it('exportar e importar mostram mensagem clara', async () => {
    const arquivo = await gerarBackup(AGORA)
    vi.stubGlobal('crypto', {})
    await expect(gerarBackup(AGORA)).rejects.toThrow(MENSAGEM_SEM_CRIPTOGRAFIA)
    await expect(validarBackup(arquivo.conteudo)).rejects.toThrow(MENSAGEM_SEM_CRIPTOGRAFIA)
  })
})

describe('restaurarBackup (RN33)', () => {
  it('ida e volta: exportar, restaurar num banco limpo e obter tabelas idênticas', async () => {
    await cenarioCompleto()
    const antes = await lerDadosAtuais()
    const arquivo = await gerarBackup(AGORA)

    await db.delete()
    await db.open()
    expect(await db.objetivos.count()).toBe(0)

    const backup = await validarBackup(arquivo.conteudo)
    await restaurarBackup(backup.dados)

    expect(await lerDadosAtuais()).toEqual({
      ...antes,
      configuracoes: { ...antes.configuracoes, ultimoBackupEm: arquivo.exportadoEm },
    })
  })

  it('substitui tudo: não sobra nada dos dados anteriores', async () => {
    const pf = await criarObjetivo({ nome: 'Polícia Federal', sigla: 'PF' })
    await criarMateria(pf.id, { nome: 'Física', descricao: '', cor: '#4f46e5' })
    const arquivo = await gerarBackup(AGORA)

    await db.objetivos.clear()
    await db.materias.clear()
    await criarObjetivo({ nome: 'Outro', sigla: 'OUT' })

    await restaurarBackup((await validarBackup(arquivo.conteudo)).dados)
    expect((await db.objetivos.toArray()).map((o) => o.sigla)).toEqual(['PF'])
    expect((await db.materias.toArray()).map((m) => m.codigo)).toEqual(['Física-PF'])
  })

  it('aborta sem mudar nada se outra aba (outra conexão) tem sessão ativa', async () => {
    await popularDadosDeTeste(AGORA)
    const backup = await validarBackup((await gerarBackup(AGORA)).conteudo)
    await criarObjetivo({ nome: 'Depois do backup', sigla: 'DEP' })
    const antes = await lerDadosAtuais()

    const outraAba = criarBanco()
    await outraAba.open()
    await outraAba.sessaoAtiva.put(sessaoEmAndamento(backup.dados.materias[0]?.id ?? ''))
    outraAba.close()

    expect(await existeSessaoAtiva()).toBe(true)
    await expect(restaurarBackup(backup.dados)).rejects.toThrow(MENSAGEM_SESSAO_ATIVA)
    expect(await lerDadosAtuais()).toEqual(antes)
  })

  it('falha no meio da gravação desfaz tudo (nada pela metade)', async () => {
    await popularDadosDeTeste(AGORA)
    const antes = await lerDadosAtuais()
    const { dados } = await validarBackup((await gerarBackup(AGORA)).conteudo)
    const [primeira] = dados.materias
    if (!primeira) throw new Error('sem matéria')
    // Burla a validação: código repetido viola o índice único &codigo no bulkAdd.
    const corrompidos = {
      ...dados,
      objetivos: [],
      materias: [...dados.materias, { ...primeira, id: crypto.randomUUID() }],
    }
    await expect(restaurarBackup(corrompidos)).rejects.toThrow()
    expect(await lerDadosAtuais()).toEqual(antes)
  })
})

describe('restaurarEmBancoNovo (RN36)', () => {
  it('apaga o banco, recria e grava o backup', async () => {
    await popularDadosDeTeste(AGORA)
    const arquivo = await gerarBackup(AGORA)
    await criarObjetivo({ nome: 'Será apagado', sigla: 'APG' })

    await restaurarEmBancoNovo((await validarBackup(arquivo.conteudo)).dados)
    expect(db.isOpen()).toBe(true)
    expect((await db.objetivos.toArray()).map((o) => o.sigla).sort()).toEqual(['CF', 'PF'])
  })
})

describe('dados que mudam depois da cópia (RN33)', () => {
  it('registro novo entre a cópia e a restauração: cancela e nada se perde', async () => {
    await popularDadosDeTeste(AGORA)
    const { dados } = await validarBackup((await gerarBackup(AGORA)).conteudo)
    const copia = await gerarCopiaSeguranca(AGORA)
    const [registro] = await db.registros.toArray()
    if (!registro) throw new Error('sem registro')
    await db.registros.add({ ...registro, id: crypto.randomUUID() })

    await expect(restaurarBackup(dados, db, copia.retrato)).rejects.toThrow(ErroDadosMudaram)
    expect(await db.registros.count()).toBe(9)

    // Com outra cópia, a restauração segue; só a data do backup não conta como mudança.
    const outra = await gerarCopiaSeguranca(AGORA)
    await registrarBackupFeito(AGORA.toISOString())
    await restaurarBackup(dados, db, outra.retrato)
    expect(await db.registros.count()).toBe(8)
  })
})

describe('troca do banco com falha (RN36)', () => {
  const TEMPORARIO = `${NOME_BANCO}-temporario`
  const semEspaco = () => {
    throw new DOMException('Disco cheio', 'QuotaExceededError')
  }

  async function preparar() {
    await popularDadosDeTeste(AGORA)
    return (await validarBackup((await gerarBackup(AGORA)).conteudo)).dados
  }

  it('sem espaço para gravar: o banco antigo continua com os 8 registros', async () => {
    const dados = await preparar()
    const gravar = vi.spyOn(IDBObjectStore.prototype, 'add').mockImplementation(semEspaco)
    await expect(restaurarEmBancoNovo(dados)).rejects.toThrow(MENSAGEM_SEM_ESPACO)
    gravar.mockRestore()
    await db.open()
    expect(await db.registros.count()).toBe(8)
  })

  it('o que foi gravado difere do backup: o banco antigo não é tocado', async () => {
    const dados = await preparar()
    const repetido = { ...dados, registros: [] }
    await restaurarBackup(dados)
    vi.spyOn(JSON, 'stringify').mockReturnValueOnce('diferente')
    await expect(restaurarEmBancoNovo(repetido)).rejects.toThrow(MENSAGEM_SEM_ESPACO)
    await db.open()
    expect(await db.registros.count()).toBe(8)
  })

  it('falha na troca pede para restaurar de novo; o temporário sempre sai', async () => {
    const dados = await preparar()
    vi.spyOn(db, 'delete').mockRejectedValueOnce(new Error('bloqueado'))
    await expect(restaurarEmBancoNovo(dados)).rejects.toThrow(MENSAGEM_TROCA_INTERROMPIDA)
    expect(await Dexie.exists(TEMPORARIO)).toBe(false)
    await restaurarEmBancoNovo(dados)
    expect(await db.registros.count()).toBe(8)
    expect(await Dexie.exists(TEMPORARIO)).toBe(false)
  })

  it('copia o banco que o app não abriu, lendo sem o esquema', async () => {
    await preparar()
    db.close()
    const copia = await gerarCopiaBancoComFalha(AGORA)
    expect(copia.nome).toMatch(/^study-manager-antes-da-restauracao-/)
    expect((await validarBackup(copia.conteudo)).dados.registros).toHaveLength(8)
    await db.delete()
    await expect(gerarCopiaBancoComFalha(AGORA)).rejects.toThrow(MENSAGEM_FALHA_COPIA)
  })
})

describe('gerarCopiaSeguranca (RN33, passo 8)', () => {
  it('copia os dados atuais com o nome próprio, mesmo os que a validação recusaria', async () => {
    await popularDadosDeTeste(AGORA)
    const [registro] = await db.registros.filter((r) => r.origem === 'cronometro').toArray()
    if (!registro) throw new Error('sem registro')
    await db.registros.put({ ...registro, duracaoPlanejadaMin: 600 })

    const copia = await gerarCopiaSeguranca(AGORA)
    expect(copia.nome).toBe('study-manager-antes-da-restauracao-2026-11-22-1200.json')
    const envelope = JSON.parse(copia.conteudo) as { app: string; dados: DadosBackup }
    expect(envelope.app).toBe('study-manager')
    expect(envelope.dados.registros).toHaveLength(8)
    expect(envelope.dados.registros.find((r) => r.id === registro.id)?.duracaoPlanejadaMin).toBe(
      600,
    )
  })

  it('a cópia de dados válidos é restaurável', async () => {
    await popularDadosDeTeste(AGORA)
    const copia = await gerarCopiaSeguranca(AGORA)
    await expect(validarBackup(copia.conteudo)).resolves.toBeDefined()
  })

  it('falha de leitura vira "Não foi possível copiar os dados atuais."', async () => {
    vi.spyOn(db.objetivos, 'toArray').mockRejectedValueOnce(new Error('disco'))
    await expect(gerarCopiaSeguranca(AGORA)).rejects.toThrow(MENSAGEM_FALHA_COPIA)
  })
})

describe('junção com outro aparelho (RN54 a RN59)', () => {
  const atual = (dados: DadosBackup) => ({ dados, schemaVersionOriginal: VERSAO_SCHEMA })

  /** Os dois partem dos mesmos dados; o outro lança um estudo e exclui outro. */
  async function prepararOutro(): Promise<DadosBackup> {
    await cenarioCompleto()
    const outro = structuredClone(await lerDadosAtuais())
    const [primeiro] = outro.registros.filter((r) => r.excluidoEm === null)
    if (!primeiro) throw new Error('seed sem registros')
    const depois = '2026-11-22T16:00:00.000Z'
    outro.registros.push({ ...primeiro, id: crypto.randomUUID() })
    Object.assign(primeiro, { excluidoEm: depois, atualizadoEm: depois })
    return outro
  }

  it('prevê sem gravar; junta sem perder nada; repetir não muda nada', async () => {
    const outro = await prepararOutro()
    const antes = await lerDadosAtuais()
    const esperado = { registrosNovos: 1, exclusoesRecebidas: 1, nadaMuda: false }
    expect(await preverJuncao(atual(outro))).toMatchObject(esperado)
    expect(await lerDadosAtuais()).toEqual(antes)

    const { resumo, totalRegistros } = await juntarBackup(atual(outro))
    expect(resumo).toMatchObject(esperado)
    expect(totalRegistros).toBe(antes.registros.length + 1)
    expect(await db.registros.count()).toBe(totalRegistros)
    expect((await db.configuracoes.get('app'))?.metaMensalHoras).toBe(
      antes.configuracoes.metaMensalHoras,
    )
    expect(await preverJuncao(atual(outro))).toMatchObject({ nadaMuda: true })
  })

  it('estudo lançado depois da prévia também fica', async () => {
    const outro = await prepararOutro()
    await preverJuncao(atual(outro))
    const [algum] = await db.registros.toArray()
    if (!algum) throw new Error('seed sem registros')
    const id = crypto.randomUUID()
    await db.registros.add({ ...algum, id })
    await juntarBackup(atual(outro))
    expect(await db.registros.get(id)).toBeDefined()
  })

  it('sessão ativa bloqueia dentro da transação', async () => {
    const outro = await prepararOutro()
    const antes = await lerDadosAtuais()
    await db.sessaoAtiva.add(sessaoEmAndamento(antes.materias[0]?.id ?? ''))
    await expect(juntarBackup(atual(outro))).rejects.toThrow(MENSAGEM_SESSAO_ATIVA)
    expect(await lerDadosAtuais()).toEqual(antes)
  })

  it('falha no meio da gravação desfaz tudo', async () => {
    const outro = await prepararOutro()
    const antes = await lerDadosAtuais()
    vi.spyOn(db.registros, 'bulkAdd').mockRejectedValueOnce(new Error('disco cheio'))
    await expect(juntarBackup(atual(outro))).rejects.toThrow('disco cheio')
    expect(await lerDadosAtuais()).toEqual(antes)
  })

  it('resultado que não passa na conferência não é gravado', async () => {
    const outro = await prepararOutro()
    const antes = await lerDadosAtuais()
    const [registro] = outro.registros.slice(-1)
    if (registro) registro.materiaId = crypto.randomUUID() // aponta para o nada
    await expect(juntarBackup(atual(outro))).rejects.toThrow('não passou na conferência')
    expect(await lerDadosAtuais()).toEqual(antes)
  })

  it('conflito de nomes: mensagem com a matéria a renomear e nada muda', async () => {
    const outro = await prepararOutro()
    // Os ids do seed são aleatórios: escolhe pela sigla, não pela posição.
    const [uma, outra] = outro.materias.filter((m) => m.codigo.endsWith('-PF'))
    if (!uma || !outra) throw new Error('seed sem matérias')
    // Aqui, uma matéria ganha o nome que, no outro aparelho, já é de outra nova.
    const nova = { ...outra, id: crypto.randomUUID(), nome: 'Estatística', codigo: '' }
    nova.codigo = outra.codigo.replace(outra.nome, 'Estatística')
    outro.materias.push(nova)
    await editarMateria(uma.id, { nome: 'Estatística', descricao: '', cor: uma.cor })
    const antes = await lerDadosAtuais()
    await expect(juntarBackup(atual(outro))).rejects.toThrow(
      `Renomeie neste aparelho a matéria "Estatística`,
    )
    expect(await lerDadosAtuais()).toEqual(antes)
  })

  it('um backup do formato 1 não apaga os dados novos daqui (RN98)', async () => {
    const outro = await prepararOutro()
    const [pf] = await db.objetivos.where('sigla').equals('PF').toArray()
    await db.objetivos.update(pf?.id ?? '', { dataProva: '2027-04-18', descontoPorErro: 1 })
    // O outro aparelho renomeou o objetivo depois, sem conhecer a data da prova.
    const la = outro.objetivos.find((o) => o.id === pf?.id)
    if (la) Object.assign(la, { nome: 'PF 2027', atualizadoEm: '2099-01-01T00:00:00.000Z' })
    await juntarBackup({ dados: outro, schemaVersionOriginal: 1 })
    expect(await db.objetivos.get(pf?.id ?? '')).toMatchObject({
      nome: 'PF 2027',
      dataProva: '2027-04-18',
      descontoPorErro: 1,
    })
  })

  it('um backup do formato 2 não apaga as questões e o peso do edital (RN98)', async () => {
    const outro = await prepararOutro()
    const materia = outro.materias.find((m) => m.codigo.endsWith('-PF'))
    await db.materias.update(materia?.id ?? '', { questoesEdital: 10, pesoEdital: 20 })
    if (materia) {
      Object.assign(materia, { bloco: 'Básicos', atualizadoEm: '2099-01-01T00:00:00.000Z' })
    }
    await juntarBackup({ dados: outro, schemaVersionOriginal: 2 })
    expect(await db.materias.get(materia?.id ?? '')).toMatchObject({
      bloco: 'Básicos',
      questoesEdital: 10,
      pesoEdital: 20,
    })
  })

  it('a cópia de antes da junção tem nome próprio e pode ser restaurada', async () => {
    await cenarioCompleto()
    const copia = await gerarCopiaSeguranca(AGORA, 'antesDaJuncao')
    expect(copia.nome).toBe('study-manager-antes-da-juncao-2026-11-22-1200.json')
    await expect(validarBackup(copia.conteudo)).resolves.toBeDefined()
  })
})
