// Cópia dos dados antes de converter um banco de formato anterior (RN97).
import Dexie from 'dexie'
import { NOME_BANCO, SCHEMA_VERSION } from './banco'
import { ID_CONFIGURACOES } from './configuracoesRepositorio'
import { type ArquivoBackup, montarArquivo } from '@/domain/backup'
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
  const formato = banco.verno
  const tabelas = formato === 1 ? TABELAS_V1 : TABELAS_V2
  try {
    const quantidades = await Promise.all(tabelas.map((tabela) => banco.table(tabela).count()))
    if (quantidades.every((quantidade) => quantidade === 0)) return null
    if (!criptografiaDisponivel()) return { arquivo: null }
    const linhas = await Promise.all(
      tabelas.map(async (tabela) => [tabela, await banco.table<object>(tabela).toArray()] as const),
    )
    const configuracoes = await banco
      .table<{ fusoHorario?: string }, string>('configuracoes')
      .get(ID_CONFIGURACOES)
    if (!configuracoes) return { arquivo: null }
    const arquivo = await montarArquivo(
      { ...Object.fromEntries(linhas), configuracoes },
      formato,
      agora,
      configuracoes.fusoHorario ?? FUSO_PADRAO,
      'antesDaAtualizacao',
    )
    return { arquivo }
  } catch (erro) {
    if (import.meta.env.DEV) console.error('Falha ao copiar os dados do formato anterior', erro)
    return { arquivo: null }
  } finally {
    banco.close()
  }
}
