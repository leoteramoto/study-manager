import { Link } from 'react-router'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { formatarDataCurta, formatarHoras, formatarTempoRestante } from '@/domain/tempo'
import { nomeDoRitmo } from './textosPlano'
import type { PlanoSemanal } from './usePlanoSemanal'

/** A parte de cada matéria nesta semana (RN71 a RN76). */
export function CardSemana({ plano, temMeta }: { plano: PlanoSemanal; temMeta: boolean }) {
  const { cotas, semana, ritmo } = plano
  const total = cotas.reduce((soma, c) => soma + c.cotaSeg, 0)
  const feito = cotas.reduce((soma, c) => soma + c.feitoSeg, 0)

  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle>
          <h2>
            Semana de {formatarDataCurta(semana.inicio)} a {formatarDataCurta(semana.fim)}
          </h2>
        </CardTitle>
        <CardDescription>
          Ritmo: {nomeDoRitmo(ritmo)}.{' '}
          <Link
            to="/configuracoes"
            className="font-medium text-foreground underline underline-offset-4"
          >
            Mudar em Configurações
          </Link>
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {cotas.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {temMeta
              ? 'Adicione matérias ao planejamento na tela Principal.'
              : 'Defina a meta mensal na tela Principal para ver a parte de cada matéria.'}
          </p>
        ) : (
          <>
            <p className="text-sm">
              Estudado nesta semana: <strong>{formatarHoras(feito)}</strong> de{' '}
              <strong>{formatarHoras(total)}</strong>. O que sobrar ou passar é redistribuído na
              semana seguinte.
            </p>
            <ul aria-label="Matérias da semana" className="grid">
              {cotas.map(({ linha, cotaSeg, feitoSeg, pendente }) => (
                <li
                  key={linha.materiaId}
                  className="grid gap-1.5 border-b py-3 first:pt-0 last:border-0 last:pb-0"
                >
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span
                      aria-hidden
                      className="size-3 shrink-0 rounded-full"
                      style={{ backgroundColor: linha.cor }}
                    />
                    <span className="min-w-0 wrap-break-word">
                      <span className="font-medium">{linha.nome}</span>{' '}
                      <span className="text-xs text-muted-foreground">{linha.sigla}</span>
                    </span>
                    {!pendente && (
                      <Badge variant="secondary">
                        {linha.atingida
                          ? 'Meta do mês atingida'
                          : cotaSeg < 1
                            ? 'Na fila'
                            : 'Semana cumprida'}
                      </Badge>
                    )}
                    <span className="ml-auto text-sm tabular-nums">
                      {formatarHoras(feitoSeg)} de {formatarHoras(cotaSeg)}
                      {pendente && (
                        <span className="text-muted-foreground">
                          {' '}
                          · faltam {formatarTempoRestante(cotaSeg, feitoSeg, false)}
                        </span>
                      )}
                    </span>
                  </div>
                  <div aria-hidden className="h-2 overflow-hidden rounded-full bg-foreground/15">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${String(pendente ? (feitoSeg / cotaSeg) * 100 : cotaSeg < 1 ? 0 : 100)}%`,
                        backgroundColor: linha.cor,
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  )
}
