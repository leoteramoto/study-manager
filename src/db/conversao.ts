// Cópia dos dados antes de converter o banco do formato 1 para o 2 (RN97).
import Dexie from 'dexie'
import { NOME_BANCO } from './banco'
import { ID_CONFIGURACOES } from './configuracoesRepositorio'
import { type ArquivoBackup, montarArquivo } from '@/domain/backup'
import { criptografiaDisponivel } from '@/lib/criptografia'
import { FUSO_PADRAO } from '@/lib/fuso'

/** `arquivo: null` = os dados estão no formato 1, mas a cópia não pôde ser montada. */
export interface CopiaFormatoAntigo {
  arquivo: ArquivoBackup | null
}

const TABELAS = ['objetivos', 'materias', 'planejamento', 'registros'] as const

/**
 * Se o banco está no formato 1 e tem dados, devolve a cópia dele nesse mesmo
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
    if (banco.verno !== 1) return null
  } catch {
    banco.close()
    return null
  }
  try {
    const quantidades = await Promise.all(TABELAS.map((tabela) => banco.table(tabela).count()))
    if (quantidades.every((quantidade) => quantidade === 0)) return null
    if (!criptografiaDisponivel()) return { arquivo: null }
    const [objetivos, materias, planejamento, registros] = await Promise.all(
      TABELAS.map((tabela) => banco.table<object>(tabela).toArray()),
    )
    const configuracoes = await banco
      .table<{ fusoHorario?: string }, string>('configuracoes')
      .get(ID_CONFIGURACOES)
    if (!configuracoes) return { arquivo: null }
    const arquivo = await montarArquivo(
      { objetivos, materias, planejamento, registros, configuracoes },
      1,
      agora,
      configuracoes.fusoHorario ?? FUSO_PADRAO,
      'antesDaAtualizacao',
    )
    return { arquivo }
  } catch (erro) {
    if (import.meta.env.DEV) console.error('Falha ao copiar os dados do formato 1', erro)
    return { arquivo: null }
  } finally {
    banco.close()
  }
}
