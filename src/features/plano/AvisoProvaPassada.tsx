import { Link } from 'react-router'
import { formatarDataCurta } from '@/domain/tempo'
import type { PlanoSemanal } from './usePlanoSemanal'

/** Prova que já passou: sugere, mas não arquiva nada (RN63). */
export function AvisoProvaPassada({ provas }: { provas: PlanoSemanal['provasPassadas'] }) {
  return provas.map(({ id, nome, dataProva }) => (
    <p key={id} role="status" className="rounded-lg border bg-muted px-3 py-2 text-sm">
      A prova de {nome} foi em {formatarDataCurta(dataProva)}. Atualize a data no{' '}
      <Link to="/cadastro" className="font-medium underline underline-offset-4">
        Cadastro
      </Link>{' '}
      ou tire as matérias dela do planejamento.
    </p>
  ))
}
