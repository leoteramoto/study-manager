import { DatabaseBackupIcon, DownloadIcon } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { MENSAGEM_FALHA_COPIA } from '@/db/backupRepositorio'
import type { CopiaFormatoAntigo } from '@/db/conversao'
import { baixarArquivo } from '@/lib/download'

interface Props {
  copia: CopiaFormatoAntigo
  onAtualizar: () => Promise<void>
}

/**
 * Pede a cópia dos dados antes de convertê-los para o formato novo (RN97).
 * Nada é alterado até "Atualizar dados".
 */
export function TelaAtualizacaoDados({ copia: { arquivo }, onAtualizar }: Props) {
  const [liberado, setLiberado] = useState(false)
  const [atualizando, setAtualizando] = useState(false)

  return (
    <main className="bg-background flex min-h-svh items-center justify-center p-4">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle>
            <h1 className="flex items-center gap-2 text-lg">
              <DatabaseBackupIcon className="size-5 text-primary" aria-hidden="true" />
              Antes de atualizar, guarde uma cópia
            </h1>
          </CardTitle>
          <CardDescription>
            Esta versão do app guarda os dados de um jeito novo. Seus objetivos, matérias e estudos
            continuam iguais, mas a versão anterior do app não consegue abrir os dados atualizados.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 text-sm">
          {arquivo ? (
            <>
              <div>
                <Button
                  variant="outline"
                  disabled={atualizando}
                  onClick={() => {
                    baixarArquivo(arquivo.nome, arquivo.conteudo)
                    setLiberado(true)
                  }}
                >
                  <DownloadIcon aria-hidden="true" />
                  Baixar cópia dos dados atuais
                </Button>
              </div>
              {liberado && (
                <p role="status">
                  Cópia baixada: <span className="font-medium break-all">{arquivo.nome}</span>.
                  Confira se o arquivo foi salvo antes de atualizar.
                </p>
              )}
            </>
          ) : (
            <div role="alert" className="grid gap-2">
              <p className="font-medium text-destructive">{MENSAGEM_FALHA_COPIA}</p>
              <p>Sem cópia, não dá para voltar à versão anterior com os seus dados.</p>
              <div>
                <Button
                  variant="outline"
                  disabled={liberado}
                  onClick={() => {
                    setLiberado(true)
                  }}
                >
                  Seguir sem cópia
                </Button>
              </div>
            </div>
          )}
          <p className="text-muted-foreground">
            Usa o app em outro aparelho? Atualize lá também antes de juntar os dados.
          </p>
          <div>
            <Button
              disabled={!liberado || atualizando}
              onClick={() => {
                setAtualizando(true)
                void onAtualizar()
              }}
            >
              {atualizando ? 'Atualizando…' : 'Atualizar dados'}
            </Button>
          </div>
        </CardContent>
      </Card>
    </main>
  )
}
