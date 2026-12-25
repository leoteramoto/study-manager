import { NavLink } from 'react-router'
import { cn } from '@/lib/utils'
import { TELAS_PRINCIPAIS } from '../navegacao'

/** Telas principais ao alcance do polegar, em telas menores que 1024 px. */
export function BarraInferior() {
  return (
    <nav
      aria-label="Telas do app"
      className="bg-sidebar text-sidebar-foreground fixed inset-x-0 bottom-0 z-30 border-t pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="grid grid-cols-4">
        {TELAS_PRINCIPAIS.map(({ rota, rotulo, icone: Icone }) => (
          <li key={rota}>
            <NavLink
              to={rota}
              end={rota === '/'}
              className={({ isActive }) =>
                cn(
                  'flex h-14 flex-col items-center justify-center gap-1 text-xs font-medium',
                  'focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset',
                  isActive && 'bg-sidebar-accent text-sidebar-accent-foreground',
                )
              }
            >
              <Icone className="size-5" aria-hidden="true" />
              {rotulo}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
