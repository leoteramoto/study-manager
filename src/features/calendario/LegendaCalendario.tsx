import { Marcador } from './Marcador'

/** O que quer dizer cada marca do calendário (RN104). */
export function LegendaCalendario() {
  return (
    <ul aria-label="Legenda" className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
      <li className="flex items-center gap-2">
        <Marcador cor="var(--muted-foreground)" feito />
        <span className="rounded bg-muted px-1.5 font-medium">Estudado</span>
      </li>
      <li className="flex items-center gap-2">
        <Marcador cor="var(--muted-foreground)" feito={false} />
        <span className="text-muted-foreground">Previsto no plano</span>
      </li>
    </ul>
  )
}
