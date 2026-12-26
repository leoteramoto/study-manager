import { useCallback } from 'react'
import { marcarRevisao, marcarTeoria } from '@/db/topicosRepositorio'
import { useComBackup } from '@/features/nuvem/useComBackup'
import type { Executar } from '@/lib/useExecutar'

/**
 * Marca teoria e revisão no dia de hoje, com backup no Drive (RN43). Chamar de
 * forma síncrona no clique.
 */
export function useMarcacoes(executar: Executar, hoje: string) {
  const comBackup = useComBackup()
  const marcarVisto = useCallback(
    (topicoId: string) => executar(() => comBackup(() => marcarTeoria(topicoId, hoje))),
    [executar, comBackup, hoje],
  )
  const marcarRevisado = useCallback(
    (topicoId: string) => executar(() => comBackup(() => marcarRevisao(topicoId, hoje))),
    [executar, comBackup, hoje],
  )
  return { marcarVisto, marcarRevisado }
}
