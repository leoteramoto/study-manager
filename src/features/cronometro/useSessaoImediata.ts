import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useEffect, useRef, useState } from 'react'
import { obterSessao } from '@/db/sessaoRepositorio'
import type { SessaoAtiva } from '@/db/tipos'

type Exibivel = SessaoAtiva | null

interface Antecipada {
  sessao: Exibivel
  /**
   * Leitura do banco que estava na tela quando a ação terminou: a primeira
   * leitura diferente dela passa a valer. `emCurso` enquanto a ação grava.
   */
  base: Exibivel | undefined | 'emCurso'
}

/**
 * Sessão do banco, com o resultado das ações desta aba mostrado na hora do
 * clique. Sem isso, a tela só mudava depois da gravação e da releitura pelo
 * `liveQuery`, e um navegador lento fazia o botão parecer sem resposta. O banco
 * continua sendo a fonte da verdade: se a gravação falhar, a tela volta a ele.
 */
export function useSessaoImediata() {
  const gravada = useLiveQuery(obterSessao)
  const [antecipada, setAntecipada] = useState<Antecipada | null>(null)
  const gravadaRef = useRef(gravada)
  const ultimaAcao = useRef(0)
  const emCurso = useRef(0)
  useEffect(() => {
    gravadaRef.current = gravada
  })

  const vale = antecipada !== null && (antecipada.base === 'emCurso' || antecipada.base === gravada)

  /**
   * Mostra `prevista` (se houver), executa `acao` e fica com a sessão que ela
   * gravou. Com várias ações em curso, vale sempre a mais recente.
   */
  const executarAcao = useCallback(
    async <T>(
      prevista: Exibivel | undefined,
      acao: () => Promise<T>,
      sessaoDe: (resultado: T) => Exibivel,
    ): Promise<T> => {
      const id = ++ultimaAcao.current
      emCurso.current += 1
      if (prevista !== undefined) setAntecipada({ sessao: prevista, base: 'emCurso' })
      try {
        const resultado = await acao()
        if (id === ultimaAcao.current) {
          setAntecipada({ sessao: sessaoDe(resultado), base: gravadaRef.current })
        }
        return resultado
      } catch (e) {
        if (id === ultimaAcao.current) setAntecipada(null)
        throw e
      } finally {
        emCurso.current -= 1
      }
    },
    [],
  )

  /** Sessão gravada pelo próprio motor (heartbeat, fim do tempo, suspensão). */
  const receberDoMotor = useCallback((sessao: Exibivel) => {
    // Um clique em curso é mais novo que a verificação que terminou agora.
    if (emCurso.current === 0) setAntecipada({ sessao, base: gravadaRef.current })
  }, [])

  return { sessao: vale ? antecipada.sessao : gravada, executarAcao, receberDoMotor }
}
