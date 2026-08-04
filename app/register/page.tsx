import { redirect } from 'next/navigation'

/**
 * O terminal usa um único cofre local, não contas de usuário.
 * A criação passou a ser feita em /setup, então esta rota só redireciona.
 *
 * A versão anterior desta página importava `validateEmail` e `validatePassword`
 * de `@/lib/utils`, onde essas funções não existem — ela quebrava em runtime.
 */
export default function RegisterPage() {
  redirect('/setup')
}
