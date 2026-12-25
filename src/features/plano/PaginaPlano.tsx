import { CabecalhoPagina } from '@/components/CabecalhoPagina'
import { CardRevisoes } from './CardRevisoes'
import { CardSemana } from './CardSemana'
import { CardSugestoes } from './CardSugestoes'
import { useDadosPlanejamento } from './useDadosPlanejamento'
import { usePlanoSemanal } from './usePlanoSemanal'

/** Plano da semana, revisões de hoje e a ordem de estudo completa (RF15, RF16). */
export function PaginaPlano() {
  const dados = useDadosPlanejamento()
  const plano = usePlanoSemanal(dados)
  const temMeta = dados.metaMensalHoras !== null

  return (
    <>
      <CabecalhoPagina titulo="Plano" />
      {plano.carregando ? (
        <p className="text-muted-foreground">Carregando…</p>
      ) : (
        <div className="grid items-start gap-x-6 xl:grid-cols-2">
          <div className="min-w-0">
            <CardSemana plano={plano} temMeta={temMeta} />
            <CardRevisoes plano={plano} />
          </div>
          <CardSugestoes plano={plano} temMeta={temMeta} planoVazio={dados.linhas.length === 0} />
        </div>
      )}
    </>
  )
}
