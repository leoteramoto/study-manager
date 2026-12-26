import { ListChecksIcon } from 'lucide-react'
import { lazy, Suspense, useMemo, useState } from 'react'
import { AvisoErro } from '@/components/AvisoErro'
import { CabecalhoPagina } from '@/components/CabecalhoPagina'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { calcularPainel } from '@/domain/calculos'
import { CardCronometro } from '@/features/cronometro/CardCronometro'
import { useCronometro } from '@/features/cronometro/useCronometro'
import { useDadosPlanejamento } from '@/features/plano/useDadosPlanejamento'
import { usePlanoSemanal } from '@/features/plano/usePlanoSemanal'
import { cn } from '@/lib/utils'
import { useExecutar } from '@/lib/useExecutar'
import { CardEstudoDeHoje } from './CardEstudoDeHoje'
import { DialogoMeta } from './DialogoMeta'
import { DialogoPlanejamento } from './DialogoPlanejamento'
import { PassoHoras } from './PassoHoras'
import { PassoMaterias } from './PassoMaterias'
import { ResumoDoMes } from './ResumoDoMes'
import { TabelaPlanejamento } from './TabelaPlanejamento'

// Ferramenta de desenvolvimento: fora do bundle de produção.
const BotaoSeed = import.meta.env.DEV
  ? lazy(() => import('./BotaoSeed').then((m) => ({ default: m.BotaoSeed })))
  : null

/** O dia: o que estudar, o cronômetro e o mês em uma linha. */
export function PaginaHoje() {
  const dados = useDadosPlanejamento()
  const plano = usePlanoSemanal(dados)
  const { sessao } = useCronometro()
  const { carregando, hoje, planejamento, materias, metaMensalHoras, totalSeg, linhas } = dados
  const [dialogo, setDialogo] = useState<'materias' | 'meta' | null>(null)
  const { erro, executar, limparErro } = useExecutar()
  const fechar = () => {
    setDialogo(null)
  }

  const painel = useMemo(
    () => calcularPainel(metaMensalHoras, totalSeg, linhas.length),
    [metaMensalHoras, totalSeg, linhas.length],
  )
  const minutosPorDia = dados.configuracoes?.minutosPorDia ?? null
  const estudouHoje = (dados.registros ?? []).some((r) => r.data === hoje && r.excluidoEm === null)

  return (
    <>
      <CabecalhoPagina titulo="Hoje">
        {BotaoSeed && (
          <Suspense fallback={null}>
            <BotaoSeed executar={executar} />
          </Suspense>
        )}
      </CabecalhoPagina>

      {erro && <AvisoErro mensagem={erro} onFechar={limparErro} />}

      {carregando ? (
        <p className="text-muted-foreground">Carregando…</p>
      ) : materias?.length === 0 ? (
        <PassoMaterias />
      ) : metaMensalHoras === null && !sessao && dados.registros?.length === 0 ? (
        <PassoHoras minutosPorDia={minutosPorDia} />
      ) : (
        <>
          {metaMensalHoras === null ? (
            <PassoHoras minutosPorDia={minutosPorDia} />
          ) : (
            <ResumoDoMes
              hoje={hoje}
              painel={painel}
              metaMensalHoras={metaMensalHoras}
              onMudarMeta={() => {
                setDialogo('meta')
              }}
            />
          )}

          <div className="grid items-start gap-x-6 xl:grid-cols-2">
            {linhas.length > 0 && (
              <CardEstudoDeHoje
                plano={plano}
                temMeta={metaMensalHoras !== null}
                estudouHoje={estudouHoje}
              />
            )}
            {/* No celular, o cronômetro vem primeiro enquanto há um estudo. */}
            <div className={cn(sessao && 'max-xl:order-first')}>
              <CardCronometro materias={linhas} />
            </div>
          </div>

          <Card>
            <CardHeader className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>
                <h2>Matérias do mês</h2>
              </CardTitle>
              <Button
                variant="outline"
                onClick={() => {
                  setDialogo('materias')
                }}
              >
                <ListChecksIcon />
                Escolher matérias do mês
              </Button>
            </CardHeader>
            <CardContent>
              <TabelaPlanejamento linhas={linhas} />
            </CardContent>
          </Card>
        </>
      )}

      {dialogo === 'materias' && (
        <DialogoPlanejamento
          selecionadasIniciais={(planejamento ?? []).map((item) => item.materiaId)}
          onFechar={fechar}
        />
      )}
      {dialogo === 'meta' && (
        <DialogoMeta metaAtual={metaMensalHoras} minutosPorDia={minutosPorDia} onFechar={fechar} />
      )}
    </>
  )
}
