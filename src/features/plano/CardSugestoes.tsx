import { Link } from 'react-router'
import { AvisoErro } from '@/components/AvisoErro'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useCronometro } from '@/features/cronometro/useCronometro'
import { useExecutar } from '@/lib/useExecutar'
import { AvisoProvaPassada } from './AvisoProvaPassada'
import { ItemSugestao } from './ItemSugestao'
import { useMarcacoes } from './useMarcacoes'
import type { PlanoSemanal } from './usePlanoSemanal'

interface Props {
  plano: PlanoSemanal
  temMeta: boolean
  planoVazio: boolean
  /** Quantas mostrar; o resto fica na tela Plano. Ausente = todas. */
  limite?: number
}

/** "O que estudar agora" (RN78, RN79). Só sugere: nunca escolhe a matéria no cronômetro. */
export function CardSugestoes({ plano, temMeta, planoVazio, limite }: Props) {
  const { sessao, minutos, iniciar } = useCronometro()
  const { erro, executar, limparErro } = useExecutar()
  const { marcarVisto, marcarRevisado } = useMarcacoes(executar, plano.hoje)
  const { sugestoes, cotas, hoje, carregando } = plano
  const visiveis = sugestoes.slice(0, limite)
  const restantes = sugestoes.length - visiveis.length

  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle>
          <h2>O que estudar agora</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        {erro && <AvisoErro mensagem={erro} onFechar={limparErro} />}
        <AvisoProvaPassada provas={plano.provasPassadas} />
        {carregando ? (
          <p className="text-sm text-muted-foreground">Carregando…</p>
        ) : planoVazio ? (
          <p className="text-sm text-muted-foreground">
            Adicione matérias ao planejamento para receber sugestões.
          </p>
        ) : (
          <>
            {!temMeta && (
              <p className="text-sm text-muted-foreground">
                Defina a meta mensal para ver a parte de cada matéria na semana.
              </p>
            )}
            {temMeta && sugestoes.length === 0 && (
              <p className="text-sm">Meta do mês cumprida e nenhuma revisão para hoje.</p>
            )}
            {visiveis.length > 0 && (
              <ol aria-label="Sugestões de estudo" className="grid">
                {visiveis.map((sugestao) => (
                  <ItemSugestao
                    key={sugestao.linha.materiaId}
                    sugestao={sugestao}
                    cota={cotas.find((c) => c.linha.materiaId === sugestao.linha.materiaId)}
                    hoje={hoje}
                    // Os mesmos bloqueios do ▶ da lista (RN16).
                    podeIniciar={sessao === null && minutos !== null}
                    onEstudar={(materiaId) => {
                      if (minutos !== null) void iniciar(materiaId, minutos)
                    }}
                    onVisto={(topicoId) => void marcarVisto(topicoId)}
                    onRevisado={(topicoId) => void marcarRevisado(topicoId)}
                  />
                ))}
              </ol>
            )}
            {limite !== undefined && (
              <Link to="/plano" className="text-sm font-medium underline underline-offset-4">
                {restantes > 0 ? `Ver todas (mais ${restantes})` : 'Ver o plano da semana'}
              </Link>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}
