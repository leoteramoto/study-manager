import { useEffect, useRef } from 'react'
import { useCronometro } from '@/features/cronometro/useCronometro'
import { ID_SONDA_HEARTBEAT } from './idSondaHeartbeat'

/**
 * Sonda só de teste: mostra o `ultimoHeartbeatEm` que o motor já enxerga. O
 * motor decide o próximo heartbeat por esse valor; os testes esperam por ele
 * antes de avançar o relógio.
 *
 * O texto é escrito num efeito, e não na renderização: o provedor guarda a
 * sessão para os ticks num efeito, que roda junto com este. Com o texto na
 * renderização, o teste podia avançar o relógio entre a tela pronta e o
 * efeito, e os ticks eram ignorados porque o motor ainda não via a sessão.
 */
export function SondaHeartbeat() {
  const { sessao } = useCronometro()
  const ref = useRef<HTMLSpanElement>(null)
  const heartbeat = sessao?.ultimoHeartbeatEm ?? ''
  useEffect(() => {
    if (ref.current) ref.current.textContent = heartbeat
  }, [heartbeat])
  return <span ref={ref} hidden data-testid={ID_SONDA_HEARTBEAT} />
}
