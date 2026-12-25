import { SettingsIcon } from 'lucide-react'
import { NavLink, Outlet } from 'react-router'
import { Button } from '@/components/ui/button'
import { LembreteBackup } from '@/features/backup/LembreteBackup'
import { IndicadorSessao } from '@/features/cronometro/IndicadorSessao'
import { ProvedorCronometro } from '@/features/cronometro/ProvedorCronometro'
import { IndicadorNuvem } from '@/features/nuvem/IndicadorNuvem'
import { ProvedorNuvem } from '@/features/nuvem/ProvedorNuvem'
import { AvisoNovaVersao } from '../pwa/AvisoNovaVersao'
import { SeletorTema } from '../tema/SeletorTema'
import { BarraInferior } from './BarraInferior'
import { BarraLateral } from './BarraLateral'
import { Marca } from './Marca'

export function Layout() {
  return (
    // O provedor da nuvem fica por fora: a confirmação do cronômetro, aberta
    // pelo ProvedorCronometro, dispara o backup (RN43).
    <ProvedorNuvem>
      <ProvedorCronometro>
        <div className="min-h-svh lg:pl-64">
          <a
            href="#conteudo"
            className="bg-primary text-primary-foreground sr-only z-50 rounded-md px-4 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
            onClick={(evento) => {
              // Com HashRouter, o âncora mudaria a rota: movemos o foco manualmente.
              evento.preventDefault()
              document.getElementById('conteudo')?.focus()
            }}
          >
            Pular para o conteúdo
          </a>
          <BarraLateral />
          <LembreteBackup />
          <header className="bg-background/95 sticky top-0 z-30 flex h-14 items-center gap-2 border-b px-4 backdrop-blur lg:px-8">
            <div className="lg:hidden">
              <Marca />
            </div>
            <div className="ml-auto flex items-center gap-2">
              <div className="lg:hidden">
                <IndicadorSessao compacto />
              </div>
              <IndicadorNuvem />
              <AvisoNovaVersao />
              <SeletorTema />
              <Button asChild variant="ghost" size="icon" className="lg:hidden">
                <NavLink to="/configuracoes" aria-label="Configurações" title="Configurações">
                  <SettingsIcon aria-hidden="true" />
                </NavLink>
              </Button>
            </div>
          </header>
          <main id="conteudo" tabIndex={-1} className="p-4 pb-24 outline-none lg:p-8">
            <Outlet />
          </main>
          <BarraInferior />
        </div>
      </ProvedorCronometro>
    </ProvedorNuvem>
  )
}
