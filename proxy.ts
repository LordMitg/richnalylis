import { NextResponse, type NextRequest } from 'next/server'

/**
 * GUARD DE ROTAS
 *
 * Redireciona quem não tem sessão para /login antes da página renderizar,
 * evitando que o terminal apareça por um instante para quem não entrou.
 *
 * Importante: aqui a checagem é apenas de PRESENÇA do cookie. O middleware
 * roda no edge e não tem acesso ao segredo de sessão gravado no cofre, então
 * a validação criptográfica (HMAC + expiração) acontece em /api/vault/session,
 * consultada pelo AuthProvider, e em cada route handler protegido.
 */

const SESSION_COOKIE = 'rq_session'

// Rotas acessíveis sem sessão.
const PUBLIC_ROUTES = ['/login', '/setup', '/register', '/recuperar']

function isPublic(pathname: string): boolean {
  return PUBLIC_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`))
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  const hasSession = Boolean(request.cookies.get(SESSION_COOKIE)?.value)

  // Já autenticado tentando ver o login: manda direto para o terminal.
  if (hasSession && (pathname === '/login' || pathname === '/setup')) {
    return NextResponse.redirect(new URL('/dashboard', request.url))
  }

  if (!hasSession && !isPublic(pathname)) {
    const loginUrl = new URL('/login', request.url)

    // Preserva o destino para voltar depois de destravar o cofre.
    if (pathname !== '/') {
      loginUrl.searchParams.set('next', `${pathname}${search}`)
    }

    return NextResponse.redirect(loginUrl)
  }

  return NextResponse.next()
}

export const config = {
  /**
   * Exclui as rotas de API (elas fazem a própria verificação), os assets
   * estáticos do Next e os arquivos de ícone/imagem da pasta public.
   */
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico|txt|xml|webmanifest)$).*)'],
}
