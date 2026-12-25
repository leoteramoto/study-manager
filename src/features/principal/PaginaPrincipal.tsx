import { PencilIcon } from 'lucide-react'
import { lazy, Suspense, useMemo, useState } from 'react'
import { AvisoErro } from '@/components/AvisoErro'
import { CabecalhoPagina } from '@/components/CabecalhoPagina'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { definirMetaMensal } from '@/db/configuracoesRepositorio'
import { alterarPeso, removerDoPlanejamento } from '@/db/planejamentoRepositorio'
import { calcularPainel } from '@/domain/calculos'
import { CardCronometro } from '@/features/cronometro/CardCronometro'
import { CardSugestoes } from '@/features/plano/CardSugestoes'
import { useDadosPlanejamento } from '@/features/plano/useDadosPlanejamento'
import { usePlanoSemanal } from '@/features/plano/usePlanoSemanal'
import { useExecutar } from '@/lib/useExecutar'
import { DialogoPlanejamento } from './DialogoPlanejamento'
import { PainelIndicadores } from './PainelIndicadores'
import { TabelaPlanejamento } from './TabelaPlanejamento'

// Ferramenta de desenvolvimento: fora do bundle de produção.
const BotaoSeed = import.meta.env.DEV
  ? lazy(() => import('./BotaoSeed').then((m) => ({ default: m.BotaoSeed })))
  : null

export function PaginaPrincipal() {
  const dados = useDadosPlanejamento()
  const plano = usePlanoSemanal(dados)
  const { carregando, hoje, planejamento, metaMensalHoras, totalSeg, linhas } = dados
  const [editandoPlano, setEditandoPlano] = useState(false)
  const { erro, executar, limparErro } = useExecutar()

  const painel = useMemo(
    () => calcularPainel(metaMensalHoras, totalSeg, linhas.length),
    [metaMensalHoras, totalSeg, linhas.length],
  )

  return (
    <>
      <CabecalhoPagina titulo="Principal">
        {BotaoSeed && (
          <Suspense fallback={null}>
            <BotaoSeed executar={executar} />
          </Suspense>
        )}
      </CabecalhoPagina>

      {erro && <AvisoErro mensagem={erro} onFechar={limparErro} />}

      {carregando ? (
        <p className="text-muted-foreground">Carregando…</p>
      ) : (
        <>
          <PainelIndicadores
            hoje={hoje}
            painel={painel}
            metaMensalHoras={metaMensalHoras}
            onSalvarMeta={(horas) => {
              void executar(() => definirMetaMensal(horas))
            }}
          />

          <div className="grid items-start gap-x-6 xl:grid-cols-2">
            <CardCronometro materias={linhas} />
            <CardSugestoes
              plano={plano}
              temMeta={metaMensalHoras !== null}
              planoVazio={linhas.length === 0}
              limite={3}
            />
          </div>

          <Card>
            <CardHeader className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>
                <h2>Planejamento</h2>
              </CardTitle>
              <Button
                variant="outline"
                onClick={() => {
                  setEditandoPlano(true)
                }}
              >
                <PencilIcon />
                Editar planejamento
              </Button>
            </CardHeader>
            <CardContent>
              <TabelaPlanejamento
                linhas={linhas}
                onSalvarPeso={(materiaId, peso) => {
                  void executar(() => alterarPeso(materiaId, peso))
                }}
                onRemover={(materiaId) => {
                  void executar(() => removerDoPlanejamento(materiaId))
                }}
              />
            </CardContent>
          </Card>
        </>
      )}

      {editandoPlano && (
        <DialogoPlanejamento
          selecionadasIniciais={(planejamento ?? []).map((item) => item.materiaId)}
          onFechar={() => {
            setEditandoPlano(false)
          }}
        />
      )}
    </>
  )
}
