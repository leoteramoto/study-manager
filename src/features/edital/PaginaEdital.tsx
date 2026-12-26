import { ArrowLeftIcon } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { AvisoErro } from '@/components/AvisoErro'
import { CabecalhoPagina } from '@/components/CabecalhoPagina'
import { Button } from '@/components/ui/button'
import {
  type Conferencia,
  conferirCargo,
  type EditalLido,
  lerEditalEmTexto,
} from '@/domain/leitorEdital/conferencia'
import { listarCargos, rotuloDoCargo } from '@/domain/leitorEdital/leitura'
import { type LinhaEdital, linhasDeTexto, montarLinhas } from '@/domain/leitorEdital/linhas'
import { lerPdf } from '@/lib/pdf'
import { useExecutar } from '@/lib/useExecutar'
import { PassoArquivo } from './PassoArquivo'
import { PassoCargo } from './PassoCargo'
import { PassoConferencia } from './PassoConferencia'
import { SemConteudo } from './SemConteudo'

type Passo =
  | { tipo: 'arquivo' }
  | { tipo: 'semConteudo'; linhas: LinhaEdital[] }
  | { tipo: 'cargo'; lido: EditalLido; cargos: string[][] }
  | {
      tipo: 'conferencia'
      conferencia: Conferencia
      /** `null` quando o edital só tem um cargo ou veio da IA. */
      escolha: { lido: EditalLido; cargos: string[][]; cargo: string[] } | null
      /** Escolhendo outro cargo: a conferência fica escondida, com o que já foi mudado. */
      trocando: boolean
    }

/** Cadastro das matérias a partir do edital (RF19). Nada é gravado até a confirmação. */
export function PaginaEdital() {
  const navegar = useNavigate()
  const { erro, executar, limparErro } = useExecutar()
  const [passo, setPasso] = useState<Passo>({ tipo: 'arquivo' })
  const [progresso, setProgresso] = useState<string | null>(null)

  const abrir = (linhas: LinhaEdital[], trecho: { de: number; ate: number } | null = null) => {
    let lido = lerEditalEmTexto(linhas, trecho)
    // Texto colado sem o título "Conteúdo programático": é o próprio conteúdo.
    if (lido.conteudo.materias.length === 0 && linhas.every((l) => l.pagina === null)) {
      lido = lerEditalEmTexto(linhas, { de: 0, ate: 0 })
    }
    const cargos = listarCargos(lido.conteudo.materias)
    if (lido.conteudo.materias.length === 0) setPasso({ tipo: 'semConteudo', linhas })
    else if (cargos.length > 1) setPasso({ tipo: 'cargo', lido, cargos })
    else conferir(conferirCargo(lido, cargos[0] ?? null))
  }

  const lerArquivo = async (arquivo: File) => {
    setProgresso('Abrindo o PDF…')
    await executar(async () => {
      const paginas = await lerPdf(arquivo, (pagina, total) => {
        setProgresso(`Lendo a página ${String(pagina)} de ${String(total)}…`)
      })
      abrir(montarLinhas(paginas))
    })
    setProgresso(null)
  }

  const concluir = () => {
    void navegar('/materias')
  }

  const conferir = (conferencia: Conferencia) => {
    setPasso({ tipo: 'conferencia', conferencia, escolha: null, trocando: false })
  }

  const escolherCargo = (lido: EditalLido, cargos: string[][], cargo: string[]) => {
    setPasso({
      tipo: 'conferencia',
      conferencia: conferirCargo(lido, cargo),
      escolha: { lido, cargos, cargo },
      trocando: false,
    })
  }

  return (
    <>
      <CabecalhoPagina titulo="Cadastrar pelo edital">
        {passo.tipo === 'arquivo' ? (
          <Button asChild variant="outline">
            <Link to="/materias">
              <ArrowLeftIcon />
              Voltar para Matérias
            </Link>
          </Button>
        ) : (
          <Button
            variant="outline"
            onClick={() => {
              setPasso({ tipo: 'arquivo' })
            }}
          >
            <ArrowLeftIcon />
            Escolher outro edital
          </Button>
        )}
      </CabecalhoPagina>

      {erro && <AvisoErro mensagem={erro} onFechar={limparErro} />}

      {passo.tipo === 'arquivo' && (
        <PassoArquivo
          progresso={progresso}
          onArquivo={(arquivo) => void lerArquivo(arquivo)}
          onTexto={(texto) => {
            abrir(linhasDeTexto(texto))
          }}
          onConferir={conferir}
          onConcluir={concluir}
        />
      )}
      {passo.tipo === 'semConteudo' && (
        <SemConteudo
          linhas={passo.linhas}
          onTrecho={(trecho) => {
            abrir(passo.linhas, trecho)
          }}
          onConferir={conferir}
        />
      )}
      {passo.tipo === 'cargo' && (
        <PassoCargo
          cargos={passo.cargos}
          atual={null}
          semMaterias={passo.lido.cargosSemMaterias}
          onEscolher={(cargo) => {
            escolherCargo(passo.lido, passo.cargos, cargo)
          }}
        />
      )}
      {passo.tipo === 'conferencia' && passo.trocando && passo.escolha && (
        <PassoCargo
          cargos={passo.escolha.cargos}
          atual={passo.escolha.cargo}
          semMaterias={passo.escolha.lido.cargosSemMaterias}
          onEscolher={(cargo) => {
            const { escolha } = passo
            // O mesmo cargo volta à conferência como estava.
            if (cargo === escolha?.cargo) setPasso({ ...passo, trocando: false })
            else if (escolha) escolherCargo(escolha.lido, escolha.cargos, cargo)
          }}
        />
      )}
      {passo.tipo === 'conferencia' && (
        <div hidden={passo.trocando}>
          <PassoConferencia
            key={passo.escolha?.cargo.join('\n') ?? ''}
            conferencia={passo.conferencia}
            cargo={passo.escolha ? rotuloDoCargo(passo.escolha.cargo) : null}
            onTrocarCargo={() => {
              setPasso({ ...passo, trocando: true })
            }}
            onConcluir={concluir}
          />
        </div>
      )}
    </>
  )
}
