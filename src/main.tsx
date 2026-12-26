// Precisa ser o primeiro import (ver o arquivo).
import './lib/configurarZod'
import { StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { App } from './app/App'
import { AvisoIframe } from './app/AvisoIframe'
import { TelaAtualizacaoDados } from './app/TelaAtualizacaoDados'
import { TelaFalhaBanco } from './app/TelaFalhaBanco'
import { sinalizarNovaVersao } from './app/pwa/novaVersao'
import { lerCopiaFormatoAntigo } from './db/conversao'
import { classificarFalhaBanco, inicializarBanco } from './db/inicializar'
import { avisarRestauracao, ouvirRestauracao } from './lib/canalRestauracao'
import { estaEmIframe } from './lib/iframe'
import { recarregarPagina } from './lib/recarregar'
import './index.css'

const raiz = document.getElementById('root')
if (!raiz) throw new Error('Elemento #root não encontrado')

const arvore = createRoot(raiz)

function renderizar(conteudo: ReactNode) {
  arvore.render(<StrictMode>{conteudo}</StrictMode>)
}

function iniciarApp() {
  // Nova versão não recarrega sozinha: o usuário escolhe quando, e nunca com
  // o cronômetro em andamento (ver AvisoNovaVersao).
  const atualizarServiceWorker = registerSW({
    immediate: true,
    onNeedRefresh() {
      sinalizarNovaVersao(() => atualizarServiceWorker(true))
    },
  })

  // Outra aba restaurou um backup: recarrega para não ficar com estado de tela antigo.
  ouvirRestauracao(recarregarPagina)

  void lerCopiaFormatoAntigo().then((copia) => {
    if (copia === null) {
      void abrirBanco()
      return
    }
    // RN97: nada é convertido antes da cópia. Depois da conversão, as outras
    // abas recarregam, para uma versão antiga do app não gravar no banco novo.
    renderizar(
      <TelaAtualizacaoDados
        copia={copia}
        onAtualizar={async () => {
          if (await abrirBanco()) avisarRestauracao()
        }}
      />,
    )
  })
}

/** Abre (e converte, se for o caso) o banco e mostra o app. `false` = falhou. */
async function abrirBanco(): Promise<boolean> {
  try {
    await inicializarBanco()
    renderizar(<App />)
    return true
  } catch (erro) {
    // RN36: tela de falha em vez de tela branca. Detalhes só no console em desenvolvimento.
    if (import.meta.env.DEV) console.error('Falha ao inicializar o banco', erro)
    renderizar(<TelaFalhaBanco tipo={classificarFalhaBanco(erro)} />)
    return false
  }
}

// Proteção contra clickjacking (Fase 8): dentro de um iframe, só o aviso. Nem
// banco, nem service worker, nem canal entre abas; a janela de cima não é tocada.
if (estaEmIframe()) {
  renderizar(<AvisoIframe />)
} else {
  iniciarApp()
}
