// Backup e restauração no banco (RN32, RN33, RN36). As regras ficam em
// `domain/backup`; aqui só se lê e grava o IndexedDB.
import { db, criarBanco, type BancoStudyManager } from './banco'
import { lerCopiaSemConverter } from './conversao'
import { ID_CONFIGURACOES } from './configuracoesRepositorio'
import { ErroNegocio } from './erros'
import {
  type ArquivoBackup,
  type BackupValidado,
  type ContextoBackup,
  type DadosBackup,
  montarArquivoBackup,
  resumirBackup,
  type ResumoBackup,
  type TipoArquivoBackup,
  validarArquivoBackup,
  validarDados,
} from '@/domain/backup'
import {
  juntarDados,
  manterCamposNovos,
  type ResultadoJuncao,
  type ResumoJuncao,
} from '@/domain/juncao'
import { criptografiaDisponivel, MENSAGEM_SEM_CRIPTOGRAFIA } from '@/lib/criptografia'
import { fusoValido } from '@/lib/fuso'
import { SONS } from '@/lib/sons'

export const MENSAGEM_SESSAO_ATIVA =
  'Há uma sessão do cronômetro em andamento. Encerre ou descarte a sessão antes de restaurar ou juntar um backup.'

export const MENSAGEM_DADOS_MUDARAM =
  'Os dados deste aparelho mudaram depois da cópia. Nada foi alterado. Baixe outra cópia antes de substituir.'

export const MENSAGEM_SEM_ESPACO =
  'Não foi possível gravar o backup neste navegador. Seus dados antigos não foram apagados. Libere espaço no aparelho e tente de novo.'

export const MENSAGEM_TROCA_INTERROMPIDA =
  'A restauração não terminou. Guarde o arquivo do backup e restaure-o de novo.'

/** Os dados mudaram entre a cópia de segurança e a restauração (RN33). */
export class ErroDadosMudaram extends ErroNegocio {
  constructor() {
    super(MENSAGEM_DADOS_MUDARAM)
    this.name = 'ErroDadosMudaram'
  }
}

const CONTEXTO: ContextoBackup = {
  idsSons: SONS.map((som) => som.id),
  fusoValido,
}

function garantirCriptografia(): void {
  if (!criptografiaDisponivel()) throw new ErroNegocio(MENSAGEM_SEM_CRIPTOGRAFIA)
}

/** Tabelas que entram no backup: todas, menos a sessão ativa (RN32). */
function tabelasDoBackup(banco: BancoStudyManager) {
  return [
    banco.objetivos,
    banco.materias,
    banco.planejamento,
    banco.registros,
    banco.topicos,
    banco.marcacoes,
    banco.questoes,
    banco.configuracoes,
  ]
}

/**
 * Lê todas as tabelas do backup numa transação só (leitura consistente):
 * inclui objetivos e matérias arquivados e registros excluídos logicamente.
 * A sessão ativa fica de fora (RN32).
 */
export async function lerDadosAtuais(banco: BancoStudyManager = db): Promise<DadosBackup> {
  return banco.transaction('r', tabelasDoBackup(banco), async () => {
    const [
      objetivos,
      materias,
      planejamento,
      registros,
      topicos,
      marcacoes,
      questoes,
      configuracoes,
    ] = await Promise.all([
      banco.objetivos.toArray(),
      banco.materias.toArray(),
      banco.planejamento.toArray(),
      banco.registros.toArray(),
      banco.topicos.toArray(),
      banco.marcacoes.toArray(),
      banco.questoes.toArray(),
      banco.configuracoes.get(ID_CONFIGURACOES),
    ])
    if (!configuracoes) throw new ErroNegocio('As configurações do app não foram encontradas.')
    return {
      objetivos,
      materias,
      planejamento,
      registros,
      topicos,
      marcacoes,
      questoes,
      configuracoes,
    }
  })
}

/** Converte o resultado da validação em `ErroNegocio`, com a mensagem pronta. */
async function validarOuLancar(texto: string): Promise<BackupValidado> {
  const resultado = await validarArquivoBackup(texto, CONTEXTO)
  if (!resultado.ok) throw new ErroNegocio(resultado.erro)
  return resultado.valor
}

export interface BackupGerado {
  arquivo: ArquivoBackup
  /** Resumo do arquivo já validado (o total de registros inclui os excluídos). */
  resumo: ResumoBackup
  /** Fuso configurado no momento da geração. */
  fuso: string
}

/**
 * Gera o arquivo de backup dos dados atuais (RN32) e o valida com as mesmas
 * regras da restauração: o app nunca entrega um backup que depois recusaria.
 * Usado pela exportação e pelo envio ao Google Drive (RN44). Não grava nada.
 */
export async function gerarBackupValidado(agora: Date = new Date()): Promise<BackupGerado> {
  garantirCriptografia()
  const dados = await lerDadosAtuais()
  const fuso = dados.configuracoes.fusoHorario
  const arquivo = await montarArquivoBackup(dados, agora, fuso)
  try {
    const validado = await validarOuLancar(arquivo.conteudo)
    return { arquivo, resumo: resumirBackup(validado), fuso }
  } catch (erro) {
    if (erro instanceof ErroNegocio) {
      throw new ErroNegocio(
        `O backup não foi gerado porque os dados atuais não passaram na validação. ${erro.message}`,
      )
    }
    throw erro
  }
}

/** Exportação em arquivo (RN32). Depois do download, chame `registrarBackupFeito`. */
export async function gerarBackup(agora: Date = new Date()): Promise<ArquivoBackup> {
  return (await gerarBackupValidado(agora)).arquivo
}

/** Atualiza `ultimoBackupEm` depois de baixar o arquivo (RN32, RN34). */
export async function registrarBackupFeito(exportadoEm: string): Promise<void> {
  await db.configuracoes.update(ID_CONFIGURACOES, { ultimoBackupEm: exportadoEm })
}

/** Valida o texto de um arquivo de backup sem tocar no banco (RN33, passos 2 a 5). */
export async function validarBackup(texto: string): Promise<BackupValidado> {
  garantirCriptografia()
  return validarOuLancar(texto)
}

export async function existeSessaoAtiva(banco: BancoStudyManager = db): Promise<boolean> {
  return (await banco.sessaoAtiva.count()) > 0
}

/**
 * Texto que só muda se o conteúdo mudar: as linhas vão em ordem de chave. A data
 * do último backup fica de fora, porque não é dado do usuário.
 */
function retratar(dados: DadosBackup): string {
  const ordenar = <T>(linhas: readonly T[], chave: (linha: T) => string) =>
    [...linhas].sort((a, b) => (chave(a) < chave(b) ? -1 : 1))
  const porId = (linhas: readonly { id: string }[]) => ordenar(linhas, (linha) => linha.id)
  return JSON.stringify([
    porId(dados.objetivos),
    porId(dados.materias),
    ordenar(dados.planejamento, (item) => item.materiaId),
    porId(dados.registros),
    porId(dados.topicos),
    porId(dados.marcacoes),
    porId(dados.questoes),
    { ...dados.configuracoes, ultimoBackupEm: null },
  ])
}

/**
 * Substitui todos os dados numa única transação (RN33, passo 9). A sessão do
 * cronômetro é conferida de novo dentro da transação: se outra aba iniciou uma
 * sessão, nada é alterado. Com `retratoDaCopia`, também nada é alterado se os
 * dados mudaram depois da cópia. Qualquer falha desfaz tudo.
 */
export async function restaurarBackup(
  dados: DadosBackup,
  banco: BancoStudyManager = db,
  retratoDaCopia: string | null = null,
): Promise<void> {
  await banco.transaction('rw', [...tabelasDoBackup(banco), banco.sessaoAtiva], async () => {
    if ((await banco.sessaoAtiva.count()) > 0) throw new ErroNegocio(MENSAGEM_SESSAO_ATIVA)
    if (retratoDaCopia !== null && retratar(await lerDadosAtuais(banco)) !== retratoDaCopia) {
      throw new ErroDadosMudaram()
    }
    await substituirTudo(dados, banco)
  })
}

/** Troca o conteúdo das tabelas. Só dentro de uma transação `rw`. */
async function substituirTudo(dados: DadosBackup, banco: BancoStudyManager): Promise<void> {
  await Promise.all(tabelasDoBackup(banco).map((tabela) => tabela.clear()))
  await banco.objetivos.bulkAdd(dados.objetivos)
  await banco.materias.bulkAdd(dados.materias)
  await banco.planejamento.bulkAdd(dados.planejamento)
  await banco.registros.bulkAdd(dados.registros)
  await banco.topicos.bulkAdd(dados.topicos)
  await banco.marcacoes.bulkAdd(dados.marcacoes)
  await banco.questoes.bulkAdd(dados.questoes)
  await banco.configuracoes.add(dados.configuracoes)
}

/** Backup já validado; a versão original diz se os campos novos existiam (RN98). */
export type BackupParaJuntar = Pick<BackupValidado, 'dados' | 'schemaVersionOriginal'>

/**
 * Junta com os dados atuais e confere o resultado inteiro, com as mesmas
 * regras de um backup (RN59). Não grava nada.
 */
async function calcularJuncao(
  { dados: outro, schemaVersionOriginal }: BackupParaJuntar,
  banco: BancoStudyManager,
): Promise<ResultadoJuncao> {
  const atuais = await lerDadosAtuais(banco)
  const juncao = juntarDados(atuais, manterCamposNovos(atuais, outro, schemaVersionOriginal))
  if (!juncao.ok) throw new ErroNegocio(juncao.erro)
  const validos = validarDados(juncao.valor.dados, CONTEXTO)
  if (!validos.ok) {
    throw new ErroNegocio(
      `Não foi possível juntar: o resultado não passou na conferência. Nada foi alterado. ${validos.erro}`,
    )
  }
  return juncao.valor
}

/** O que a junção mudaria neste aparelho, para a confirmação (RN54). */
export async function preverJuncao(
  outro: BackupParaJuntar,
  banco: BancoStudyManager = db,
): Promise<ResumoJuncao> {
  return (await calcularJuncao(outro, banco)).resumo
}

/**
 * Junta os dados de outro aparelho aos atuais numa única transação (RN59). Os
 * dados atuais são relidos dentro dela: um estudo lançado em outra aba depois
 * da confirmação também entra. Qualquer falha desfaz tudo. Devolve o que mudou
 * e o total de registros.
 */
export async function juntarBackup(
  outro: BackupParaJuntar,
  banco: BancoStudyManager = db,
): Promise<{ resumo: ResumoJuncao; totalRegistros: number }> {
  return banco.transaction('rw', [...tabelasDoBackup(banco), banco.sessaoAtiva], async () => {
    if ((await banco.sessaoAtiva.count()) > 0) throw new ErroNegocio(MENSAGEM_SESSAO_ATIVA)
    const { dados, resumo } = await calcularJuncao(outro, banco)
    if (!resumo.nadaMuda) await substituirTudo(dados, banco)
    return { resumo, totalRegistros: dados.registros.length }
  })
}

/**
 * Restauração na tela de falha do banco (RN36): o banco não abre ou está
 * corrompido, então é apagado e recriado antes de receber o backup. Só é
 * chamada depois da confirmação explícita do usuário.
 *
 * O backup é gravado primeiro num banco temporário e conferido: se não couber
 * ou não gravar, o banco antigo continua como estava. O IndexedDB não sabe
 * renomear um banco, por isso os dados são gravados de novo no definitivo.
 */
export async function restaurarEmBancoNovo(
  dados: DadosBackup,
  banco: BancoStudyManager = db,
): Promise<void> {
  const temporario = criarBanco(`${banco.name}-temporario`)
  try {
    try {
      await temporario.delete() // sobra de uma tentativa interrompida
      await temporario.open()
      await gravarConferindo(dados, temporario)
    } catch (erro) {
      if (import.meta.env.DEV) console.error('Falha ao gravar o banco temporário', erro)
      throw new ErroNegocio(MENSAGEM_SEM_ESPACO)
    }
    try {
      banco.close()
      await banco.delete()
      await banco.open()
      await gravarConferindo(dados, banco)
    } catch (erro) {
      if (import.meta.env.DEV) console.error('Falha ao trocar o banco', erro)
      throw new ErroNegocio(MENSAGEM_TROCA_INTERROMPIDA)
    }
  } finally {
    await temporario.delete().catch(() => undefined)
  }
}

/** Grava e lê de volta: o que ficou no banco tem de ser igual ao backup. */
async function gravarConferindo(dados: DadosBackup, banco: BancoStudyManager): Promise<void> {
  await restaurarBackup(dados, banco)
  if (retratar(await lerDadosAtuais(banco)) !== retratar(dados)) {
    throw new Error('Os dados gravados são diferentes dos do backup.')
  }
}

export const MENSAGEM_FALHA_COPIA = 'Não foi possível copiar os dados atuais.'

/** `retrato`: os dados copiados, para saber depois se algo mudou (RN33). */
export interface CopiaSeguranca extends ArquivoBackup {
  retrato: string
}

/**
 * Cópia dos dados atuais antes de restaurar (RN33, passo 8) ou juntar (RN59). Não passa pela
 * validação: ela guarda o que existe, mesmo que esteja inconsistente. Mesmo
 * formato da exportação (RN32), então também pode ser restaurada.
 */
export async function gerarCopiaSeguranca(
  agora: Date = new Date(),
  tipo: Exclude<TipoArquivoBackup, 'backup'> = 'antesDaRestauracao',
): Promise<CopiaSeguranca> {
  garantirCriptografia()
  let dados: DadosBackup
  try {
    dados = await lerDadosAtuais()
  } catch (erro) {
    if (import.meta.env.DEV) console.error('Falha ao ler os dados para a cópia', erro)
    throw new ErroNegocio(MENSAGEM_FALHA_COPIA)
  }
  const arquivo = await montarArquivoBackup(dados, agora, dados.configuracoes.fusoHorario, tipo)
  return { ...arquivo, retrato: retratar(dados) }
}

/**
 * Cópia na tela de falha (RN36): às vezes o banco não abre no app, mas ainda dá
 * para ler. Sem retrato: não há o que comparar depois.
 */
export async function gerarCopiaBancoComFalha(agora: Date = new Date()): Promise<ArquivoBackup> {
  garantirCriptografia()
  const arquivo = await lerCopiaSemConverter(db.name, agora, 'antesDaRestauracao')
  if (!arquivo) throw new ErroNegocio(MENSAGEM_FALHA_COPIA)
  return arquivo
}
