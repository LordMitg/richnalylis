/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },

  /**
   * CABEÇALHOS DE RESPOSTA
   *
   * Este app serve um cofre com credenciais de exchange e um cookie de sessão. O
   * conjunto abaixo é defesa em profundidade — nada aqui é necessário para o
   * terminal funcionar, e cada linha fecha um caminho concreto:
   *
   *  - `X-Frame-Options: DENY` impede que uma página de terceiro embuta o terminal
   *    num iframe invisível e capture cliques em "Real (LIVE)" ou "Zerar simulação".
   *    O terminal não é feito para ser embutido, então não há o que preservar.
   *  - `nosniff` impede que uma resposta de API seja reinterpretada como script.
   *  - `Referrer-Policy` evita que a URL do terminal viaje para fora em requisição
   *    cross-origin.
   *  - `Permissions-Policy` desliga câmera, microfone e geolocalização, que o app
   *    nunca usa — recurso desligado não pode ser abusado.
   *  - `HSTS` só tem efeito sob HTTPS; em `localhost` é inerte, e existe para o dia
   *    em que este terminal for servido por um domínio.
   *
   * A CSP fica em modo relatório de propósito: o Next injeta scripts inline de
   * hidratação e o servidor fala com Polymarket, Open-Meteo e nós da Polygon. Uma
   * política de aplicação escrita às cegas cortaria justamente as chamadas que
   * fazem o motor ver preço e clima. Em modo relatório as violações aparecem no
   * console e a política pode ser apertada com dado real antes de passar a valer.
   */
  async headers() {
    const reportOnlyCsp = [
      "default-src 'self'",
      "img-src 'self' data: https:",
      "style-src 'self' 'unsafe-inline'",
      "script-src 'self' 'unsafe-inline'",
      "font-src 'self' data:",
      [
        'connect-src',
        "'self'",
        'https://clob.polymarket.com',
        'https://gamma-api.polymarket.com',
        'https://data-api.polymarket.com',
        'https://api.open-meteo.com',
        'https://archive-api.open-meteo.com',
        'https://ensemble-api.open-meteo.com',
        'https://api.telegram.org',
      ].join(' '),
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "object-src 'none'",
    ].join('; ')

    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000' },
          { key: 'Content-Security-Policy-Report-Only', value: reportOnlyCsp },
        ],
      },
    ]
  },
}

export default nextConfig
