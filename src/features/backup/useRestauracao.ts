// Fluxo único da restauração e da junção (RN33, RN47, RN54): a mesma
// validação, a mesma confirmação e a mesma cópia dos dados atuais, venha o
// arquivo do computador ou do Google Drive. Só mudam a leitura do texto e o
// que é feito com os dados: substituir tudo ou somar aos atuais.
import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useState } from 'react'
import {
  existeSessaoAtiva,
  gerarCopiaSeguranca,
  juntarBackup,
  MENSAGEM_SESSAO_ATIVA,
  preverJuncao,
  restaurarBackup,
  restaurarEmBancoNovo,
  validarBackup,
} from '@/db/backupRepositorio'
import { ErroNegocio } from '@/db/erros'
import { registrarRestauracaoNuvem } from '@/db/nuvemRepositorio'
import type { BackupValidado } from '@/domain/backup'
import type { ResumoJuncao } from '@/domain/juncao'
import { useNuvem } from '@/features/nuvem/useNuvem'
import { avisarRestauracao } from '@/lib/canalRestauracao'
import { baixarArquivo } from '@/lib/download'
import { useExecutar } from '@/lib/useExecutar'

/** De onde veio o backup escolhido. */
export type OrigemRestauracao = 'arquivo' | 'drive'

/** `substituir`: restauração. `juntar`: soma os dados aos atuais (Fase 9). */
export type AcaoBackup = 'substituir' | 'juntar'

/** O backup escolhido e já validado, à espera da confirmação. */
interface Escolha {
  backup: BackupValidado
  origem: OrigemRestauracao
  acao: AcaoBackup
  /** O que a junção vai mudar aqui; `null` na restauração. */
  previa: ResumoJuncao | null
}

/**
 * `normal`: Configurações; exige não haver sessão e que o usuário baixe a
 * cópia dos dados atuais antes de substituir (RN33).
 * `bancoComFalha`: tela de falha do banco (RN36); apaga e recria o banco,
 * sem cópia prévia, porque os dados atuais não podem ser lidos.
 */
export type ModoRestauracao = 'normal' | 'bancoComFalha'

export type EtapaRestauracao =
  | { tipo: 'ocioso' }
  | ({ tipo: 'confirmar' } & Escolha)
  | ({ tipo: 'gravando' } & Escolha)
  | { tipo: 'concluido'; acao: AcaoBackup }

/** Cópia dos dados atuais antes de substituir (RN33, passo 8) ou juntar (RN59). */
export type CopiaRestauracao =
  | { situacao: 'pendente' }
  | { situacao: 'copiando' }
  | { situacao: 'baixada'; nome: string }
  | { situacao: 'falhou' }
  /** O usuário confirmou, uma segunda vez, seguir sem cópia. */
  | { situacao: 'dispensada' }

function registrarErroDev(contexto: string, erro: unknown): void {
  if (import.meta.env.DEV) console.error(`Restauração (${contexto})`, erro)
}

export function useRestauracao(modo: ModoRestauracao) {
  const [etapa, setEtapa] = useState<EtapaRestauracao>({ tipo: 'ocioso' })
  const [copia, setCopia] = useState<CopiaRestauracao>({ situacao: 'pendente' })
  const { erro, executar, limparErro } = useExecutar()
  const { disponivel, orquestrador } = useNuvem()
  const normal = modo === 'normal'
  // Na tela de falha o banco não abre: a consulta não é feita.
  const sessaoAtiva = useLiveQuery(() => (normal ? existeSessaoAtiva() : false), [normal])

  /**
   * Passos 1 a 5: bloqueia com sessão ativa, lê o texto e o valida, sem tocar
   * no banco. `lerTexto` pode já estar em andamento (download iniciado no clique).
   */
  const iniciar = useCallback(
    (origem: OrigemRestauracao, lerTexto: () => Promise<string>, acao: AcaoBackup = 'substituir') =>
      executar(async () => {
        if (normal && (await existeSessaoAtiva())) throw new ErroNegocio(MENSAGEM_SESSAO_ATIVA)
        const backup = await validarBackup(await lerTexto())
        const previa = acao === 'juntar' ? await preverJuncao(backup.dados) : null
        setCopia({ situacao: 'pendente' })
        setEtapa({ tipo: 'confirmar', backup, origem, acao, previa })
      }),
    [executar, normal],
  )

  // Passo 8: a cópia é baixada por um clique próprio, antes de substituir.
  const baixarCopia = useCallback(async (acao: AcaoBackup) => {
    setCopia({ situacao: 'copiando' })
    try {
      const arquivo = await gerarCopiaSeguranca(
        new Date(),
        acao === 'juntar' ? 'antesDaJuncao' : 'antesDaRestauracao',
      )
      baixarArquivo(arquivo.nome, arquivo.conteudo)
      setCopia({ situacao: 'baixada', nome: arquivo.nome })
    } catch {
      setCopia({ situacao: 'falhou' })
    }
  }, [])

  const confirmar = useCallback(
    async ({ backup, origem, acao, previa }: Escolha) => {
      setEtapa({ tipo: 'gravando', backup, origem, acao, previa })
      let totalRegistros = backup.dados.registros.length
      const ok = await executar(async () => {
        if (!normal) {
          await restaurarEmBancoNovo(backup.dados)
          return
        }
        if (await existeSessaoAtiva()) throw new ErroNegocio(MENSAGEM_SESSAO_ATIVA)
        // Passo 9: tudo numa transação só.
        if (acao === 'juntar') ({ totalRegistros } = await juntarBackup(backup.dados))
        else await restaurarBackup(backup.dados)
      })
      if (!ok) {
        setEtapa({ tipo: 'ocioso' })
        return
      }
      // RN45, RN59: a referência passa a ser a dos dados novos. Só com o
      // recurso do Drive: sem ele, o banco da nuvem nem é criado.
      if (disponivel) {
        try {
          await registrarRestauracaoNuvem(totalRegistros)
        } catch (falha) {
          registrarErroDev('estado da nuvem', falha)
        }
      }
      if (acao === 'juntar') {
        // As telas e as outras abas se atualizam sozinhas, sem recarregar. Com
        // token nesta aba, o resultado já vai para o Drive; sem, fica pendente.
        if (orquestrador?.temToken()) void orquestrador.reconectar()
      } else {
        // As outras abas recarregam sozinhas; esta espera o clique em "Recarregar".
        avisarRestauracao()
      }
      setEtapa({ tipo: 'concluido', acao })
    },
    [executar, normal, disponivel, orquestrador],
  )

  return {
    modo,
    normal,
    etapa,
    copia,
    erro,
    limparErro,
    /** Restauração bloqueada por uma sessão do cronômetro (passo 1). */
    bloqueado: normal && sessaoAtiva === true,
    iniciar,
    baixarCopia,
    dispensarCopia: () => {
      setCopia({ situacao: 'dispensada' })
    },
    confirmar,
    /** Fecha a confirmação sem fazer nada, ou o aviso de junção concluída. */
    fechar: () => {
      setEtapa({ tipo: 'ocioso' })
    },
  }
}

export type FluxoRestauracao = ReturnType<typeof useRestauracao>
