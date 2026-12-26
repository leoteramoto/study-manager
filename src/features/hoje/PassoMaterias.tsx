import { FileTextIcon } from 'lucide-react'
import { useId, useState, type SyntheticEvent } from 'react'
import { Link } from 'react-router'
import { AvisoErro } from '@/components/AvisoErro'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { criarObjetivoComMaterias } from '@/db/primeirosPassos'
import { TAMANHO_MAXIMO_NOME } from '@/domain/cadastro'
import { TAMANHO_MAXIMO_SIGLA } from '@/domain/codigo'
import { useExecutar } from '@/lib/useExecutar'

/** Primeiro passo: o que estudar (RN106). */
export function PassoMaterias() {
  const id = useId()
  const [nome, setNome] = useState('')
  const [sigla, setSigla] = useState('')
  const [materias, setMaterias] = useState('')
  const [salvando, setSalvando] = useState(false)
  const { erro, executar, limparErro } = useExecutar()

  const salvar = async (evento: SyntheticEvent) => {
    evento.preventDefault()
    setSalvando(true)
    await executar(() => criarObjetivoComMaterias({ nome, sigla }, materias))
    setSalvando(false)
  }

  return (
    <Card className="mx-auto max-w-2xl">
      <CardHeader>
        <CardDescription>Passo 1 de 2</CardDescription>
        <CardTitle>
          <h2 className="text-xl">O que você vai estudar?</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-6">
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(e) => {
            void salvar(e)
          }}
        >
          <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
            <div className="grid content-start gap-2">
              <Label htmlFor={`${id}-nome`}>Concurso ou objetivo</Label>
              <Input
                id={`${id}-nome`}
                autoComplete="off"
                placeholder="Ex.: Polícia Federal"
                value={nome}
                maxLength={TAMANHO_MAXIMO_NOME}
                onChange={(e) => {
                  setNome(e.target.value)
                }}
              />
            </div>
            <div className="grid content-start gap-2">
              <Label htmlFor={`${id}-sigla`}>Sigla</Label>
              <Input
                id={`${id}-sigla`}
                autoComplete="off"
                placeholder="Ex.: PF"
                value={sigla}
                maxLength={TAMANHO_MAXIMO_SIGLA}
                aria-describedby={`${id}-dica`}
                onChange={(e) => {
                  setSigla(e.target.value)
                }}
              />
              <p id={`${id}-dica`} className="text-sm text-muted-foreground">
                Não muda depois.
              </p>
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${id}-materias`}>Matérias, uma por linha</Label>
            <Textarea
              id={`${id}-materias`}
              rows={5}
              placeholder={'Português\nDireito Constitucional\nInformática'}
              value={materias}
              onChange={(e) => {
                setMaterias(e.target.value)
              }}
            />
          </div>
          {erro && <AvisoErro mensagem={erro} onFechar={limparErro} />}
          <div>
            <Button type="submit" disabled={salvando}>
              Continuar
            </Button>
          </div>
        </form>
        <div className="grid justify-items-start gap-2 border-t pt-4 text-sm">
          <p>Tem o PDF do edital? O app lê as matérias e os tópicos para você.</p>
          <Button asChild variant="outline">
            <Link to="/materias/edital">
              <FileTextIcon />
              Cadastrar pelo edital
            </Link>
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">
          Já usa o app em outro aparelho?{' '}
          <Link to="/configuracoes" className="font-medium underline underline-offset-4">
            Traga os seus dados em Configurações
          </Link>
          .
        </p>
      </CardContent>
    </Card>
  )
}
