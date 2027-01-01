// Cópia dos dados antes de converter um banco de formato anterior (RN97).
import Dexie from 'dexie'
import { NOME_BANCO, SCHEMA_VERSION } from './banco'
import { ID_CONFIGURACOES } from './configuracoesRepositorio'
import { type ArquivoBackup, montarArquivo, type TipoArquivoBackup } from '@/domain/backup'
import { criptografiaDisponivel } from '@/lib/criptografia'
import { FUSO_PADRAO } from '@/lib/fuso'

/** `arquivo: null` = os dados estão num formato anterior, mas a cópia não pôde ser montada. */
export interface CopiaFormatoAntigo {
  arquivo: ArquivoBackup | null
}

const TABELAS_V1 = ['objetivos', 'materias', 'planejamento', 'registros']
const TABELAS_V2 = [...TABELAS_V1, 'topicos', 'marcacoes', 'questoes']

/**
 * Se o banco está num formato anterior e tem dados, devolve a cópia dele nesse mesmo
 * formato, que a versão anterior do app também lê. `null` = nada a copiar:
 * banco novo, vazio, já convertido ou que não abre (a abertura normal trata).
 *
 * O banco é aberto sem declarar versão: assim o Dexie não converte nada.
 */
export async function lerCopiaFormatoAntigo(
  nome = NOME_BANCO,
  agora: Date = new Date(),
): Promise<CopiaFormatoAntigo | null> {
  const banco = new Dexie(nome)
  try {
    if (!(await Dexie.exists(nome))) return null
    await banco.open()
    if (banco.verno >= SCHEMA_VERSION) return null
  } catch {
    banco.close()
    return null
  }
  try {
    const quantidades = await Promise.all(
      tabelasDoFormato(banco.verno).map((tabela) => banco.table(tabela).count()),
    )
    if (quantidades.every((quantidade) => quantidade === 0)) return null
    return { arquivo: await montarCopia(banco, agora, 'antesDaAtualizacao') }
  } catch (erro) {
    if (import.meta.env.DEV) console.error('Falha ao copiar os dados do formato anterior', erro)
    return { arquivo: null }
  } finally {
    banco.close()
  }
}

/**
 * Lê o banco como está, sem o esquema do app, e devolve a cópia dele no próprio
 * formato. `null` = não deu para ler tudo. Serve à tela de falha (RN36).
 */
export async function lerCopiaSemConverter(
  nome: string,
  agora: Date,
  tipo: TipoArquivoBackup,
): Promise<ArquivoBackup | null> {
  const banco = new Dexie(nome)
  try {
    if (!(await Dexie.exists(nome))) return null
    await banco.open()
    return await montarCopia(banco, agora, tipo)
  } catch (erro) {
    if (import.meta.env.DEV) console.error('Falha ao ler o banco com problema', erro)
    return null
  } finally {
    banco.close()
  }
}

function tabelasDoFormato(formato: number): readonly string[] {
  return formato === 1 ? TABELAS_V1 : TABELAS_V2
}

/** Cópia no formato do banco aberto; `null` sem criptografia ou sem configurações. */
async function montarCopia(
  banco: Dexie,
  agora: Date,
  tipo: TipoArquivoBackup,
): Promise<ArquivoBackup | null> {
  if (!criptografiaDisponivel()) return null
  const formato = banco.verno
  const linhas = await Promise.all(
    tabelasDoFormato(formato).map(
      async (tabela) => [tabela, await banco.table<object>(tabela).toArray()] as const,
    ),
  )
  const configuracoes = await banco
    .table<{ fusoHorario?: string }, string>('configuracoes')
    .get(ID_CONFIGURACOES)
  if (!configuracoes) return null
  return montarArquivo(
    { ...Object.fromEntries(linhas), configuracoes },
    formato,
    agora,
    configuracoes.fusoHorario ?? FUSO_PADRAO,
    tipo,
  )
}
