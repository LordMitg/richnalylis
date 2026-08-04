import { NextResponse } from 'next/server'

import { destroyVault, SESSION_COOKIE, sessionCookieAttributes } from '@/lib/vault-server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Frase exata que o usuário precisa digitar. Não é segurança — é atrito
 * deliberado: um clique acidental não pode destruir as credenciais e o histórico.
 */
const CONFIRMATION = 'APAGAR COFRE'

interface ResetBody {
  confirm?: string
}

/**
 * A rota é intencionalmente PÚBLICA (sem sessão).
 *
 * Exigir sessão aqui seria contraditório: quem precisa recomeçar do zero é
 * exatamente quem NÃO consegue destravar o cofre. Isso é aceitável porque o
 * cofre é local — a rota não expõe nenhum segredo, só apaga arquivos no próprio
 * disco de quem está rodando o terminal.
 *
 * O que protege contra um site malicioso disparar isso no seu localhost:
 *   1. `Content-Type: application/json` faz o navegador exigir preflight CORS,
 *      e esta rota não devolve `Access-Control-Allow-Origin` — o POST
 *      cross-site nunca chega ao handler;
 *   2. a checagem de `Origin` abaixo barra o que passar de qualquer forma
 *      (formulário HTML simples, que é isento de preflight);
 *   3. a frase de confirmação impede disparo às cegas.
 */
function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin')

  // Sem Origin (curl, cliente HTTP local) não há navegador para forjar nada.
  if (!origin) return true

  try {
    const host = request.headers.get('host')
    return new URL(origin).host === host
  } catch {
    return false
  }
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { success: false, error: { code: 'FORBIDDEN', message: 'Origem não permitida.' } },
      { status: 403 },
    )
  }

  let body: ResetBody

  try {
    body = (await request.json()) as ResetBody
  } catch {
    return NextResponse.json(
      { success: false, error: { code: 'VALIDATION_ERROR', message: 'Corpo da requisição inválido.' } },
      { status: 400 },
    )
  }

  const confirm = (body.confirm ?? '').trim().toUpperCase()

  if (confirm !== CONFIRMATION) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: `Digite exatamente "${CONFIRMATION}" para confirmar.`,
          details: { field: 'confirm' },
        },
      },
      { status: 422 },
    )
  }

  try {
    const { removed } = await destroyVault()

    const response = NextResponse.json({ success: true, data: { removed } })

    /**
     * Derruba a sessão junto. Sem isso, um cookie ainda válido continuaria
     * passando pelo guarda de rotas apontando para um cofre que não existe mais
     * — o terminal abriria sem dados e sem forma de voltar ao setup.
     *
     * Os atributos precisam ser os mesmos usados na emissão, senão o navegador
     * trata como outro cookie e o antigo sobrevive.
     */
    response.cookies.set({
      name: SESSION_COOKIE,
      value: '',
      ...sessionCookieAttributes(request),
      maxAge: 0,
    })

    return response
  } catch (error) {
    console.log('[v0] Falha ao apagar o cofre:', (error as Error).message)

    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message:
            'Não foi possível apagar todos os arquivos do cofre. Feche o terminal e apague a pasta .data manualmente.',
        },
      },
      { status: 500 },
    )
  }
}
