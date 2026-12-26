import { ChevronLeftIcon, ChevronRightIcon, ClockIcon } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { CabecalhoPagina } from '@/components/CabecalhoPagina'
import { Button } from '@/components/ui/button'
import { diasDaSemana, fimDoCalendario, semanasDoMes } from '@/domain/calendario'
import { formatarDataCurta, formatarHoras, formatarMesAno, somarDias } from '@/domain/tempo'
import { DialogoMeta } from '@/features/hoje/DialogoMeta'
import { useDadosPlanejamento } from '@/features/plano/useDadosPlanejamento'
import { usePlanoSemanal } from '@/features/plano/usePlanoSemanal'
import { ApresentacaoCalendario } from './ApresentacaoCalendario'
import { CelulaDia } from './CelulaDia'
import { DialogoDia } from './DialogoDia'
import { DialogoHoras } from './DialogoHoras'
import { LegendaCalendario } from './LegendaCalendario'
import { DIAS_DA_SEMANA } from './semanaDigitada'
import { useDiasDoCalendario } from './useDiasDoCalendario'

type Visao = 'semana' | 'mes'
/** Diferença menor que isto vem do tempo mínimo por matéria, não da falta de horas. */
const AVISO_NAO_CABE_SEG = 60 * 60

/** Primeiro dia do mês vizinho. */
function mesVizinho(data: string, direcao: -1 | 1): string {
  const primeiro = `${data.slice(0, 7)}-01`
  return `${somarDias(primeiro, direcao === 1 ? 31 : -1).slice(0, 7)}-01`
}

/** Calendário de estudos (RN99 a RN104): semana ou mês, sempre calculado. */
export function PaginaCalendario() {
  const dados = useDadosPlanejamento()
  const plano = usePlanoSemanal(dados)
  const { hoje, metaMensalHoras, linhas } = dados
  const { disponibilidade, calendario } = plano
  const [visao, setVisao] = useState<Visao>('semana')
  // `null` acompanha o dia de hoje, inclusive na virada.
  const [escolhida, setEscolhida] = useState<string | null>(null)
  const [aberto, setAberto] = useState<string | null>(null)
  const [dialogo, setDialogo] = useState<'horas' | 'meta' | null>(null)
  const referencia = escolhida ?? hoje
  const faltaSeg = linhas.reduce((soma, l) => soma + (l.restanteSeg ?? 0), 0)

  const semanas = visao === 'semana' ? [diasDaSemana(referencia)] : semanasDoMes(referencia)
  const inicio = semanas[0]?.[0] ?? referencia
  const fim = semanas.at(-1)?.[6] ?? referencia
  const lerDia = useDiasDoCalendario(dados, plano, inicio, fim)
  const fechar = () => {
    setDialogo(null)
    setAberto(null)
  }

  if (plano.carregando || !disponibilidade || !calendario) {
    return (
      <>
        <CabecalhoPagina titulo="Calendário" />
        {plano.carregando ? (
          <p className="text-muted-foreground">Carregando…</p>
        ) : (
          <ApresentacaoCalendario />
        )}
      </>
    )
  }

  const navegar = (direcao: -1 | 1) => {
    const nova =
      visao === 'semana' ? somarDias(inicio, 7 * direcao) : mesVizinho(referencia, direcao)
    const contemHoje =
      visao === 'semana' ? diasDaSemana(nova).includes(hoje) : nova.slice(0, 7) === hoje.slice(0, 7)
    setEscolhida(contemHoje ? null : nova)
  }
  const periodo =
    visao === 'semana'
      ? `${formatarDataCurta(inicio)} a ${formatarDataCurta(fim)}`
      : formatarMesAno(referencia)
  const ultimoDia = visao === 'semana' ? fim : `${referencia.slice(0, 7)}-31`

  return (
    <>
      <CabecalhoPagina titulo="Calendário">
        <Button
          variant="outline"
          onClick={() => {
            setDialogo('horas')
          }}
        >
          <ClockIcon />
          Meus dias e horas
        </Button>
      </CabecalhoPagina>

      {(linhas.length === 0 || metaMensalHoras === null) && (
        <p role="status" className="mb-4 rounded-lg border bg-muted px-3 py-2 text-sm">
          Para o calendário mostrar as matérias, falta{' '}
          {metaMensalHoras === null ? 'definir a meta do mês' : 'escolher as matérias do mês'} na
          tela{' '}
          <Link to="/" className="font-medium underline underline-offset-4">
            Hoje
          </Link>
          .
        </p>
      )}
      {calendario.naoCabeSeg >= AVISO_NAO_CABE_SEG && (
        <div
          role="status"
          className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border bg-muted px-3 py-2 text-sm"
        >
          <p className="min-w-0 flex-[1_1_18rem]">
            Nos dias que restam deste mês, cabem {formatarHoras(faltaSeg - calendario.naoCabeSeg)}{' '}
            das {formatarHoras(faltaSeg)} que faltam para a meta. Você pode aumentar as horas de
            algum dia, reduzir a meta ou deixar assim: no mês que vem ela recomeça inteira.
          </p>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setDialogo('meta')
            }}
          >
            Mudar meta
          </Button>
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="icon"
          aria-label={`${visao === 'semana' ? 'Semana' : 'Mês'} anterior`}
          onClick={() => {
            navegar(-1)
          }}
        >
          <ChevronLeftIcon />
        </Button>
        <Button
          variant="outline"
          size="icon"
          aria-label={visao === 'semana' ? 'Próxima semana' : 'Próximo mês'}
          disabled={ultimoDia >= fimDoCalendario(hoje)}
          onClick={() => {
            navegar(1)
          }}
        >
          <ChevronRightIcon />
        </Button>
        <h2 aria-live="polite" className="min-w-0 font-medium first-letter:uppercase">
          {periodo}
        </h2>
        {escolhida !== null && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setEscolhida(null)
            }}
          >
            Voltar para hoje
          </Button>
        )}
        <div role="group" aria-label="Visão do calendário" className="ml-auto flex gap-1">
          {(['semana', 'mes'] as const).map((opcao) => (
            <Button
              key={opcao}
              size="sm"
              variant={visao === opcao ? 'default' : 'outline'}
              aria-pressed={visao === opcao}
              onClick={() => {
                setVisao(opcao)
              }}
            >
              {opcao === 'semana' ? 'Semana' : 'Mês'}
            </Button>
          ))}
        </div>
      </div>

      <LegendaCalendario />
      {visao === 'mes' && (
        <div aria-hidden className="mb-1 grid grid-cols-7 gap-1 text-center text-xs md:gap-2">
          {DIAS_DA_SEMANA.map((dia) => (
            <span key={dia}>{dia.slice(0, 3)}</span>
          ))}
        </div>
      )}
      <ul
        aria-label={visao === 'semana' ? 'Dias da semana' : 'Dias do mês'}
        className={
          visao === 'semana'
            ? 'grid gap-2 lg:grid-cols-7'
            : 'grid grid-cols-7 gap-1 md:gap-2 [&>li]:min-w-0'
        }
      >
        {semanas.flat().map((data, i) => (
          <li key={data} className="flex min-w-0">
            <CelulaDia
              dia={lerDia(data)}
              posicao={i % 7}
              visao={visao}
              foraDoMes={visao === 'mes' && data.slice(0, 7) !== referencia.slice(0, 7)}
              onAbrir={() => {
                setAberto(data)
              }}
            />
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-muted-foreground">
        Toque num dia para ver os detalhes, marcar folga ou mudar as horas dele. O calendário é uma
        sugestão e se refaz a cada estudo.
      </p>

      {aberto !== null && (
        <DialogoDia
          key={aberto}
          dia={lerDia(aberto)}
          disponibilidade={disponibilidade}
          onFechar={fechar}
        />
      )}
      {dialogo === 'horas' && (
        <DialogoHoras
          minutosPorDia={disponibilidade.minutosPorDia}
          blocoMinimoMin={plano.blocoMinimoMin}
          onFechar={fechar}
        />
      )}
      {dialogo === 'meta' && (
        <DialogoMeta
          metaAtual={metaMensalHoras}
          minutosPorDia={disponibilidade.minutosPorDia}
          onFechar={fechar}
        />
      )}
    </>
  )
}
