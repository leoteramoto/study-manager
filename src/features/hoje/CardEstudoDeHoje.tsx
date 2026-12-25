import { useState } from 'react'
import { Link } from 'react-router'
import { AvisoErro } from '@/components/AvisoErro'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { formatarMinutosCurto } from '@/domain/disponibilidade'
import { useCronometro } from '@/features/cronometro/useCronometro'
import { AvisoProvaPassada } from '@/features/plano/AvisoProvaPassada'
import { estudosDoCalendario, estudosSugeridos } from '@/features/plano/estudosDeHoje'
import { useMarcacoes } from '@/features/plano/useMarcacoes'
import type { PlanoSemanal } from '@/features/plano/usePlanoSemanal'
import { useExecutar } from '@/lib/useExecutar'
import { ItemEstudo } from './ItemEstudo'

const LIMITE = 3
const CLASSE_LINK = 'text-sm font-medium underline underline-offset-4'

interface Props {
  plano: PlanoSemanal
  temMeta: boolean
  estudouHoje: boolean
}

/**
 * "Estudo de hoje" (RN78, RN105): o dia do calendário ou, sem ele, as sugestões.
 * Só sugere: nunca escolhe a matéria no cronômetro sozinho.
 */
export function CardEstudoDeHoje({ plano, temMeta, estudouHoje }: Props) {
  const { sessao, minutos, iniciar } = useCronometro()
  const { erro, executar, limparErro } = useExecutar()
  const { marcarVisto, marcarRevisado } = useMarcacoes(executar, plano.hoje)
  const [verTodos, setVerTodos] = useState(false)
  const { calendario, hoje, revisoesForaDoPlano: outras } = plano

  const doDia = estudosDoCalendario(plano)
  const temPlano = doDia !== null && doDia.length > 0
  const todos = temPlano ? doDia : estudosSugeridos(plano)
  const visiveis = temPlano || verTodos ? todos : todos.slice(0, LIMITE)
  const folga = calendario?.dias.get(hoje)?.disponivelMin === 0
  const faltaMin = (doDia ?? []).reduce((soma, e) => soma + (e.minutos ?? 0), 0)

  const recado = !temMeta
    ? 'Defina a meta do mês para ver quanto estudar de cada matéria.'
    : temPlano
      ? `Faltam ${formatarMinutosCurto(faltaMin)} para fechar o dia.`
      : todos.length === 0
        ? 'Meta do mês cumprida e nenhuma revisão para hoje.'
        : folga
          ? 'Hoje é folga no seu calendário. Se quiser estudar mesmo assim, o tempo conta normalmente.'
          : calendario
            ? estudouHoje
              ? 'Plano de hoje cumprido! Se quiser adiantar:'
              : 'Nada previsto para hoje: esta semana já está em dia. Se quiser adiantar:'
            : null

  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle>
          <h2>Estudo de hoje</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        {erro && <AvisoErro mensagem={erro} onFechar={limparErro} />}
        <AvisoProvaPassada provas={plano.provasPassadas} />
        {plano.carregando ? (
          <p className="text-sm text-muted-foreground">Carregando…</p>
        ) : (
          <>
            {recado && <p className="text-sm">{recado}</p>}
            {visiveis.length > 0 && (
              <ol aria-label="Estudos de hoje" className="grid">
                {visiveis.map((estudo, indice) => {
                  const duracao = estudo.minutos ?? minutos
                  return (
                    <ItemEstudo
                      key={estudo.chave}
                      estudo={estudo}
                      destaque={indice === 0}
                      // Um cronômetro por vez (RN16), como no ▶ da lista.
                      podeIniciar={sessao === null && duracao !== null}
                      onComecar={() => {
                        if (duracao !== null) void iniciar(estudo.linha.materiaId, duracao)
                      }}
                      onVisto={(topicoId) => void marcarVisto(topicoId)}
                      onRevisado={(topicoId) => void marcarRevisado(topicoId)}
                    />
                  )
                })}
              </ol>
            )}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 empty:hidden">
              {visiveis.length < todos.length && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setVerTodos(true)
                  }}
                >
                  Mostrar mais {todos.length - visiveis.length}
                </Button>
              )}
              {!calendario && (
                <Link to="/calendario" className={CLASSE_LINK}>
                  Montar um calendário com os meus dias
                </Link>
              )}
            </div>
            {outras > 0 && (
              <p className="text-sm">
                Mais {outras === 1 ? '1 revisão' : `${outras} revisões`} de matérias fora do mês.{' '}
                <Link to="/materias" className={CLASSE_LINK}>
                  Ver em Matérias
                </Link>
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}
