import { useEffect, useRef, useState } from 'react'
import marcosPessoa from '../assets/marcos-pessoa.webp'
import marcosRobo from '../assets/marcos-robo.webp'

// Abertura com a logo, com cara de cinema. Primeiro o voo (VOO segundos): a logo chega
// atrasada, entrando rápido pela diagonal, faz a curva e freia derrapando no meio. Depois, 4 atos (tempos em
// segundos contados a partir do fim do voo, ver LINHA_DO_TEMPO):
//  1. raios elétricos saem das bordas da tela e atingem o símbolo lá no fundo
//  2. o símbolo, eletrificado, gira e vem para perto enquanto se desenha (arcos no anel)
//  3. carga máxima e o símbolo é disparado contra a tela (descarga, clarão e onda de choque)
//  4. os raios se dissipam, a assinatura aparece e a câmera atravessa o símbolo
// O giro do símbolo é calculado aqui em JS (e não em CSS) para que a ponta de cada
// raio acompanhe exatamente o anel do símbolo em perspectiva.
// Só roda quando o index.html marca <html data-intro> (sempre que a página carrega,
// exceto com movimento reduzido).
const VOO = 2.45 // duração do voo da logo até o meio (igual a --voo no CSS)
const CHEGADA = 2.0 // quando a logo para no meio (o resto do voo é o balanço da freada)
const DURACAO = 3900 + VOO * 1000
const CAMADAS = 10 // espessura do símbolo (fatias empilhadas no eixo Z)
const PERSPECTIVA = 900 // igual ao perspective de .intro-lente

const LINHA_DO_TEMPO = {
  agarra: 0.85, // raios atingem o símbolo
  giraFim: 2.0, // fim do giro segurando
  solta: 2.14, // fim do impulso: disparo
  impacto: 2.36, // símbolo bate na tela
  recolhe: 2.75, // descarga dissipada
}

// Raio: núcleo branco, borda ciano e halo de luz azul
const CORES = {
  escuro: { aditivo: true, nucleo: [255, 255, 255], borda: [165, 225, 255], contorno: [12, 30, 78], halo: [60, 170, 255], onda: [96, 165, 250] },
  claro: { aditivo: false, nucleo: [255, 255, 255], borda: [56, 189, 248], contorno: [29, 78, 216], halo: [37, 99, 235], onda: [37, 99, 235] },
}

const limitar = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const misturar = (a, b, k) => a + (b - a) * k
const saida = (k) => 1 - (1 - k) ** 3
const entraESai = (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2)
const rgb = (c) => `rgb(${c[0]},${c[1]},${c[2]})`
const GRAU = Math.PI / 180

// Pose do símbolo no tempo t: profundidade (z, px) e rotações (graus)
function pose(t) {
  const L = LINHA_DO_TEMPO
  const balanco = (s) => 25 * Math.sin(s * 3)
  if (t < L.agarra) {
    const k = t / L.agarra
    return { z: -900 + 250 * saida(k), a: 15, b: balanco(t), c: -60 * k }
  }
  if (t < L.giraFim) {
    const e = entraESai((t - L.agarra) / (L.giraFim - L.agarra))
    return { z: -650 + 590 * e, a: 15 - 5 * e, b: balanco(t) * (1 - e * 0.5), c: -60 - 660 * e }
  }
  const bSolta = balanco(L.giraFim) * 0.5
  if (t < L.solta) {
    const k = (t - L.giraFim) / (L.solta - L.giraFim)
    return { z: -60 - 160 * saida(k), a: 10, b: bSolta, c: -720 - 40 * k }
  }
  if (t < L.impacto) {
    const e = 1 - (1 - (t - L.solta) / (L.impacto - L.solta)) ** 2
    return { z: -220 + 470 * e, a: 10 * (1 - e), b: misturar(bSolta, 360, e), c: misturar(-760, -1080, e) }
  }
  // Mola amortecida depois do impacto
  const s = t - L.impacto
  const mola = Math.exp(-8 * s)
  return { z: 250 * mola * Math.cos(14 * s), a: 6 * mola * Math.sin(16 * s), b: 360, c: -1080 }
}

// Pose durante o voo: a tela fica vazia por um instante (ESPERA) e a logo chega atrasada:
// entra voando rápido pela diagonal, de fora da tela, deitada como uma prancha voadora,
// passa do ponto, faz a curva de volta e freia derrapando no meio. O caminho é uma curva
// suave (Catmull-Rom) por pontos da tela, convertida para o deslocamento 3D que cai
// naquele ponto. Termina exatamente na pose inicial do ato 1 (centro, z -900, inclinada 15°).
const ESPERA = 0.4
const CAMINHO_VOO = [
  [-0.78, 0.55], // fora da tela, canto de baixo à esquerda
  [-0.22, 0.1],
  [0.3, -0.2], // passou do ponto
  [0.44, 0.04], // curva de volta
  [0.2, 0.14],
  [0, 0], // centro
]
function pontoDoCaminho(u, w, h) {
  const P = CAMINHO_VOO
  const n = P.length - 1
  const x = limitar(u) * n
  const i = Math.min(n - 1, Math.floor(x))
  const f = x - i
  const p0 = P[Math.max(0, i - 1)]
  const p1 = P[i]
  const p2 = P[i + 1]
  const p3 = P[Math.min(n, i + 2)]
  const cr = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (-a + 3 * b - 3 * c + d) * f ** 3)
  return [cr(p0[0], p1[0], p2[0], p3[0]) * w, cr(p0[1], p1[1], p2[1], p3[1]) * h]
}
function poseVoo(t, w, h) {
  const uEm = (tt) => {
    const k = limitar((tt - ESPERA) / (CHEGADA - ESPERA))
    return 1 - (1 - k) ** 2.2 // entra com tudo e freia forte no fim
  }
  const u = uEm(t)
  const [sx, sy] = pontoDoCaminho(u, w, h)
  // Inclina para dentro da curva conforme a velocidade com que muda de direção
  const dt = 0.03
  const a0 = pontoDoCaminho(uEm(t - dt), w, h)
  const a1 = pontoDoCaminho(uEm(t - 2 * dt), w, h)
  const rumo = Math.atan2(sy - a0[1], sx - a0[0])
  const rumoAntes = Math.atan2(a0[1] - a1[1], a0[0] - a1[0])
  let curva = rumo - rumoAntes
  if (curva > Math.PI) curva -= Math.PI * 2
  if (curva < -Math.PI) curva += Math.PI * 2
  const parado = Math.hypot(sx - a0[0], sy - a0[1]) < 0.5
  const z = misturar(-650, -900, u)
  const escala = PERSPECTIVA / (PERSPECTIVA - z)
  // Freada: empina para trás ao derrapar, depois endireita para a pose do ato 1 e balança
  const freando = limitar((u - 0.85) / 0.15) * (1 - limitar((t - CHEGADA) / 0.3))
  const s = Math.max(0, t - CHEGADA)
  const endireita = entraESai(limitar(s / (VOO - CHEGADA)))
  const balanco = Math.exp(-8 * s) * Math.sin(19 * s)
  const flutua = Math.sin(t * 9) * 5 * (1 - endireita)
  return {
    x: sx / escala,
    y: (sy + flutua) / escala + balanco * 8,
    z,
    a: misturar(62 + freando * 14, 15, endireita) + balanco * 12, // deitada (vista de cima)
    b: parado ? 0 : limitar((curva / dt) * 4, -40, 40) * (1 - endireita), // inclina na curva
    c: 360 * u, // gira uma volta enquanto voa (360° = 0°)
  }
}

// Mesma ordem do CSS "translate3d rotateX rotateY rotateZ": gira em Z, Y, X, desloca e projeta
function projetar(x, y, p, cx, cy) {
  const [a, b, c] = [p.a * GRAU, p.b * GRAU, p.c * GRAU]
  const x1 = x * Math.cos(c) - y * Math.sin(c)
  const y1 = x * Math.sin(c) + y * Math.cos(c)
  const x2 = x1 * Math.cos(b)
  const z2 = -x1 * Math.sin(b)
  const y3 = y1 * Math.cos(a) - z2 * Math.sin(a)
  const z3 = y1 * Math.sin(a) + z2 * Math.cos(a)
  const escala = PERSPECTIVA / (PERSPECTIVA - (z3 + p.z))
  return [cx + (x2 + (p.x || 0)) * escala, cy + (y3 + (p.y || 0)) * escala]
}

function Simbolo({ desenhar = false }) {
  return (
    <svg viewBox="0 0 512 512" aria-hidden="true">
      <circle cx="256" cy="256" r="191" fill="none" strokeWidth="35" className={desenhar ? 'intro-circulo' : 'intro-circulo-fatia'} pathLength="1" />
      <line x1="314" y1="156" x2="198" y2="356" strokeWidth="35" strokeLinecap="round" className={desenhar ? 'intro-traco' : 'intro-traco-fatia'} pathLength="1" />
    </svg>
  )
}

// Gerador pseudoaleatório com semente: o mesmo raio mantém o formato por alguns
// milissegundos e depois "estala" para um formato novo (o tremeluzir da eletricidade)
function sorteio(semente) {
  let x = Math.floor(semente) * 2654435761 >>> 0
  return () => {
    x = (x + 0x6d2b79f5) >>> 0
    let r = Math.imul(x ^ (x >>> 15), 1 | x)
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

// Linha fractal de a até b (deslocamento do ponto médio): cada nível divide os segmentos
// ao meio e empurra o meio para o lado, com força cada vez menor. Dá o formato natural
// de raio: grandes desvios + detalhes finos, em vez de um zigue-zague regular
function fractal(a, b, niveis, rnd, rugosidade = 0.17) {
  let pts = [a, b]
  let desloc = Math.hypot(b[0] - a[0], b[1] - a[1]) * rugosidade
  for (let n = 0; n < niveis; n++) {
    const novo = [pts[0]]
    for (let i = 1; i < pts.length; i++) {
      const [px, py] = pts[i - 1]
      const [qx, qy] = pts[i]
      const dx = qx - px
      const dy = qy - py
      const len = Math.hypot(dx, dy) || 1
      const d = (rnd() - 0.5) * 2 * desloc
      novo.push([(px + qx) / 2 + (-dy / len) * d, (py + qy) / 2 + (dx / len) * d], pts[i])
    }
    pts = novo
    desloc *= 0.52
  }
  return pts
}

// Raio de a até b com galhos (e galhos dos galhos). alcance (0..1) corta o raio no meio do
// caminho (o raio "viajando" até o alvo). Devolve [{pts, w, luz}] (tronco + galhos)
function zigueZague(a, b, largura, rnd, alcance = 1, nGalhos = 2) {
  const comp = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  const niveis = comp > 320 ? 7 : comp > 120 ? 6 : 4
  const pts = fractal(a, b, niveis, rnd)
  const corte = Math.max(2, Math.ceil(pts.length * alcance))
  const partes = [{ pts: pts.slice(0, corte), w: largura, luz: 1 }]
  for (let g = 0; g < nGalhos; g++) {
    const i = Math.floor((0.12 + rnd() * 0.62) * (pts.length - 1))
    if (i >= corte - 2) continue
    const o = pts[i]
    const adiante = pts[Math.min(pts.length - 1, i + 6)]
    const ang = Math.atan2(adiante[1] - o[1], adiante[0] - o[0]) + (rnd() < 0.5 ? 1 : -1) * (0.35 + rnd() * 0.5)
    const tam = comp * (0.12 + rnd() * 0.2) * Math.min(1, (corte - i) / 12)
    const galho = fractal(o, [o[0] + Math.cos(ang) * tam, o[1] + Math.sin(ang) * tam], niveis - 2, rnd, 0.22)
    partes.push({ pts: galho, w: largura * 0.5, luz: 0.75 })
    // Galho do galho
    if (rnd() < 0.6 && galho.length > 4) {
      const o2 = galho[Math.floor(galho.length * (0.3 + rnd() * 0.4))]
      const ang2 = ang + (rnd() < 0.5 ? 1 : -1) * (0.4 + rnd() * 0.5)
      const tam2 = tam * (0.35 + rnd() * 0.25)
      partes.push({ pts: fractal(o2, [o2[0] + Math.cos(ang2) * tam2, o2[1] + Math.sin(ang2) * tam2], niveis - 3, rnd, 0.25), w: largura * 0.28, luz: 0.55 })
    }
  }
  return partes
}

// Camadas de luz de cada raio, de fora para dentro (largura em múltiplos da grossura).
// No tema escuro as camadas SOMAM luz ("lighter"): onde os raios se cruzam fica mais
// claro, como eletricidade de verdade. No claro, halo azul e um traço azul firme.
const CAMADAS_RAIO = {
  escuro: [
    { k: 3.4, cor: 'halo', a: 0.045 },
    { k: 1.9, cor: 'halo', a: 0.09 },
    { k: 0.95, cor: 'borda', a: 0.3 },
    { k: 0.42, cor: 'borda', a: 0.85 },
    { k: 0.17, cor: 'nucleo', a: 1 },
  ],
  claro: [
    { k: 3, cor: 'halo', a: 0.07 },
    { k: 1.6, cor: 'halo', a: 0.13 },
    { k: 0.6, cor: 'contorno', a: 0.9 },
    { k: 0.36, cor: 'borda', a: 1 },
    { k: 0.15, cor: 'nucleo', a: 1 },
  ],
}

// Desenha o raio como traços contínuos (sem emendas), camada por camada
function desenharRaio(ctx, partes, cores, forca = 1, rnd = Math.random, tabela = CAMADAS_RAIO) {
  if (forca <= 0) return
  const camadas = tabela[cores.aditivo ? 'escuro' : 'claro']
  const tremor = 0.8 + rnd() * 0.2 // tremeluz a cada estalo
  ctx.save()
  if (cores.aditivo) ctx.globalCompositeOperation = 'lighter'
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const c of camadas) {
    const cor = cores[c.cor]
    for (const parte of partes) {
      if (parte.pts.length < 2) continue
      const alfa = Math.min(1, c.a * parte.luz * tremor * Math.min(1, forca))
      ctx.strokeStyle = `rgba(${cor[0]},${cor[1]},${cor[2]},${alfa})`
      ctx.lineWidth = Math.max(0.6, parte.w * c.k * (0.7 + 0.3 * Math.min(1.4, forca)))
      ctx.beginPath()
      ctx.moveTo(parte.pts[0][0], parte.pts[0][1])
      for (let i = 1; i < parte.pts.length; i++) ctx.lineTo(parte.pts[i][0], parte.pts[i][1])
      ctx.stroke()
    }
  }
  ctx.restore()
}

// Camadas do raio grosso principal: miolo branco largo e borda azul-clara, como uma
// descarga forte (o raio fino usa CAMADAS_RAIO, com miolo bem fino)
const CAMADAS_GROSSO = {
  escuro: [
    { k: 2.3, cor: 'halo', a: 0.07 },
    { k: 1.6, cor: 'halo', a: 0.14 },
    { k: 1.0, cor: 'borda', a: 0.95 },
    { k: 0.55, cor: 'nucleo', a: 1 },
  ],
  claro: [
    { k: 2.1, cor: 'halo', a: 0.1 },
    { k: 1.12, cor: 'contorno', a: 1 },
    { k: 0.95, cor: 'borda', a: 1 },
    { k: 0.5, cor: 'nucleo', a: 1 },
  ],
}

// Descarga grossa de a até b: um raio principal largo em zigue-zague, com galhos, e dois
// raios finos trançados em volta dele. alcance (0..1) corta tudo no meio do caminho.
// Devolve o caminho do raio principal (para soltar faíscas dele)
function desenharDescarga(ctx, a, b, largura, rnd, alcance, cores, forca) {
  if (forca <= 0 || alcance <= 0) return null
  const principal = zigueZague(a, b, largura, rnd, alcance, 4)
  // Galhos do principal: mais finos que ele, mas ainda grossos
  for (const parte of principal.slice(1)) parte.w = largura * 0.26
  // Raios finos trançados: mesma origem e destino, formato próprio, saindo um pouco acima e abaixo
  for (const lado of [-1, 1]) {
    const de = [a[0], a[1] + lado * largura * 0.9]
    desenharRaio(ctx, zigueZague(de, b, largura * 0.32, rnd, alcance, 2), cores, forca * 0.9, rnd)
  }
  desenharRaio(ctx, principal, cores, forca, rnd, CAMADAS_GROSSO)
  return principal[0].pts
}

// Clarão redondo onde o raio toca o símbolo
function faisca(ctx, x, y, r, cores, forca) {
  if (forca <= 0 || r <= 0) return
  ctx.save()
  if (cores.aditivo) ctx.globalCompositeOperation = 'lighter'
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, `rgba(255,255,255,${0.95 * forca})`)
  g.addColorStop(0.35, `rgba(${cores.borda[0]},${cores.borda[1]},${cores.borda[2]},${0.6 * forca})`)
  g.addColorStop(1, `rgba(${cores.halo[0]},${cores.halo[1]},${cores.halo[2]},0)`)
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

// Reflexo de lente anamórfico: faixa de luz horizontal, como nas câmeras de cinema
function reflexoLente(ctx, x, y, comprimento, cores, forca) {
  if (forca <= 0) return
  ctx.save()
  if (cores.aditivo) ctx.globalCompositeOperation = 'lighter'
  ctx.translate(x, y)
  ctx.scale(1, 0.035)
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, comprimento)
  g.addColorStop(0, `rgba(255,255,255,${0.9 * forca})`)
  g.addColorStop(0.15, `rgba(${cores.borda[0]},${cores.borda[1]},${cores.borda[2]},${0.55 * forca})`)
  g.addColorStop(1, `rgba(${cores.halo[0]},${cores.halo[1]},${cores.halo[2]},0)`)
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(0, 0, comprimento, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function useRaios(atras, frente, lente, cena, heroi, robo) {
  useEffect(() => {
    const telas = [atras.current, frente.current]
    const [ctxA, ctxF] = telas.map((c) => c.getContext('2d'))
    const L = LINHA_DO_TEMPO
    let w = 0
    let h = 0
    let cx = 0
    let cy = 0
    let raio = 0

    // Mede a tela e a posição do símbolo. Roda a cada quadro: no celular a barra de endereço
    // aparece e some e muda a altura da tela no meio da abertura (nem sempre com evento de
    // resize), e os raios precisam continuar mirando onde o símbolo está de fato.
    function medir() {
      const largura = telas[0].clientWidth
      const altura = telas[0].clientHeight
      // Telas grandes desenham em até 1,5x (já fica nítido e pesa bem menos); celular em até 2x
      const dpr = Math.min(devicePixelRatio || 1, largura * altura > 600000 ? 1.5 : 2)
      if (largura !== w || altura !== h || telas[0].width !== Math.round(largura * dpr)) {
        w = largura
        h = altura
        for (const c of telas) {
          c.width = Math.round(w * dpr)
          c.height = Math.round(h * dpr)
          c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0)
        }
      }
      // Relativo à própria tela de desenho (e não à janela), para nunca desalinhar
      const base = telas[0].getBoundingClientRect()
      const r = lente.current.getBoundingClientRect()
      cx = r.left - base.left + r.width / 2
      cy = r.top - base.top + r.height / 2
      raio = (r.width * 191) / 512
    }
    medir()

    const escuro = document.documentElement.dataset.theme === 'dark'
    const cores = escuro ? CORES.escuro : CORES.claro
    const total = w < 700 ? 6 : 8
    const grossura = Math.max(8, Math.min(14, Math.min(w, h) / 60))
    // Uma descarga grossa vinda do lado direito da tela, como se alguém fora de cena
    // estivesse carregando a logo com toda a força
    const sementeFeixe = Math.floor(Math.random() * 1e6)
    // Sementes da descarga (raios curtos que saem da logo depois do disparo)
    const raios = Array.from({ length: total }, () => ({ semente: Math.floor(Math.random() * 1e6) }))

    // Distância do centro até fora da borda da tela, na direção do ângulo
    function foraDaTela(angulo, margem) {
      const dx = Math.cos(angulo)
      const dy = Math.sin(angulo)
      const d = Math.min(Math.abs(w / 2 / (dx || 1e-6)), Math.abs(h / 2 / (dy || 1e-6)))
      return [cx + dx * (d + margem), cy + dy * (d + margem)]
    }

    function desenharQuadro(t, p) {
      // Ponto do anel do símbolo (em coordenadas do próprio símbolo, antes do giro)
      const noAnel = (ang) => projetar(Math.cos(ang) * raio, Math.sin(ang) * raio, p, cx, cy)
      const estalo = Math.floor(t * 22) // o formato dos raios muda ~22 vezes por segundo
      // Carga: cresce enquanto o símbolo gira e explode no impulso
      const carga = t < L.agarra ? 0.8 : t < L.giraFim ? 0.85 + 0.15 * Math.sin(t * 30) ** 2 : t < L.solta ? 1.35 : 0
      const pontas = []

      if (t < L.solta) {
        const rnd = sorteio(sementeFeixe + estalo * 97)
        // Ponto do anel virado para a direita (compensa o giro do símbolo, então a descarga
        // continua acertando o lado de onde vem enquanto ele gira)
        const local = -p.c * GRAU
        const alvo = noAnel(local)
        const base = foraDaTela(0, 60)
        // Ato 1: a descarga "viaja" da borda até a logo
        const alcance = t < L.agarra ? saida(limitar(t / (L.agarra - 0.1))) : 1
        // A largura cresce na entrada e pulsa com a carga
        // Largura proporcional à logo (quase o diâmetro do anel), como na referência:
        // fica grosso em qualquer tela, inclusive no celular
        const larguraFeixe = raio * (PERSPECTIVA / (PERSPECTIVA - p.z)) * 1.9
        const larguraAgora = larguraFeixe * (0.55 + 0.45 * limitar(t / L.agarra))
        const caminho = desenharDescarga(ctxF, base, alvo, larguraAgora, rnd, alcance, cores, carga)
        // Faíscas finas soltando da descarga (textura de energia)
        if (caminho && caminho.length > 4) {
          const nFaiscas = w < 700 ? 3 : 5
          for (let i = 0; i < nFaiscas; i++) {
            const j = Math.floor(rnd() * (caminho.length - 2))
            const [px, py] = caminho[j]
            const lado = rnd() < 0.5 ? 1 : -1
            const comp = larguraAgora * (0.8 + rnd() * 1.4)
            const ang = lado * (Math.PI / 2) + (rnd() - 0.5) * 1.2
            const ate = [px + Math.cos(ang) * comp - comp * 0.3, py + Math.sin(ang) * comp]
            desenharRaio(ctxF, zigueZague([px, py], ate, grossura * 0.45, rnd, 1, 1), cores, carga * 0.8, rnd)
          }
        }
        if (alcance >= 1) pontas.push({ alvo, local, rnd })
        // Arcos que correm pelo anel enquanto o símbolo está "carregado"
        for (const { alvo, local, rnd } of pontas) {
          const sentido = rnd() < 0.5 ? 1 : -1
          const fim = noAnel(local + sentido * (0.5 + rnd() * 0.7))
          desenharRaio(ctxF, zigueZague(alvo, fim, grossura * 0.45, rnd, 1, 0), cores, carga * 0.9, rnd)
          faisca(ctxF, alvo[0], alvo[1], raio * (PERSPECTIVA / (PERSPECTIVA - p.z)) * 2.6 * carga, cores, 0.9)
        }
      } else if (t < L.recolhe) {
        // Descarga: raios curtos saindo do símbolo para fora, sumindo rápido
        const k = limitar((t - L.solta) / (L.recolhe - L.solta))
        const forca = 1 - k
        const n = total + 3
        for (let i = 0; i < n; i++) {
          const rnd = sorteio(raios[i % total].semente + i * 13 + estalo * 31)
          const ang = (i / n) * Math.PI * 2 + rnd() * 0.4
          const de = noAnel(ang)
          const dist = raio * (0.6 + saida(k) * 2.2)
          const ate = [de[0] + Math.cos(ang) * dist, de[1] + Math.sin(ang) * dist]
          desenharRaio(ctxF, zigueZague(de, ate, grossura * 0.8, rnd, 1, 1), cores, forca, rnd)
        }
      }
    }

    // Voo: clarão onde a logo surge, rastro elétrico atrás dela, faíscas e arcos no anel
    const rastro = []
    const fagulhas = []
    let ultimoT = 0
    function desenharVoo(t, p) {
      const dt = Math.max(0, Math.min(0.05, t - ultimoT))
      ultimoT = t
      const centro = projetar(0, 0, p, cx, cy)
      const escala = PERSPECTIVA / (PERSPECTIVA - p.z)
      if (escala < 1.6) rastro.push({ x: centro[0], y: centro[1], t, r: raio * escala })
      while (rastro.length && t - rastro[0].t > 0.32) rastro.shift()

      // Clarão quando para no meio
      if (t > CHEGADA - 0.05 && t < CHEGADA + 0.4) {
        const k = (t - CHEGADA + 0.05) / 0.45
        reflexoLente(ctxF, centro[0], centro[1], w * 0.45, cores, 0.6 * (1 - k))
      }
      // Rastro: faixa que afina e some atrás da logo (some depois que ela para)
      const sumir = 1 - limitar((t - CHEGADA) / 0.25)
      if (sumir > 0 && rastro.length > 1) {
        ctxA.lineCap = 'round'
        const camadas = [
          [cores.halo, 0.18, 0.5],
          [cores.borda, 0.6, 0.22],
          [cores.nucleo, 0.9, 0.08],
        ]
        for (const [cor, alfa, k] of camadas) {
          for (let i = 1; i < rastro.length; i++) {
            const idade = 1 - (t - rastro[i].t) / 0.32
            ctxA.strokeStyle = `rgba(${cor[0]},${cor[1]},${cor[2]},${alfa * idade * sumir})`
            ctxA.lineWidth = Math.max(1, rastro[i].r * 2 * k * idade)
            ctxA.beginPath()
            ctxA.moveTo(rastro[i - 1].x, rastro[i - 1].y)
            ctxA.lineTo(rastro[i].x, rastro[i].y)
            ctxA.stroke()
          }
        }
      }
      // Fagulhas que se soltam enquanto voa
      if (t > ESPERA && t < CHEGADA + 0.1 && escala < 2.5) {
        const freada = t > CHEGADA - 0.45 ? 4 : 2 // derrapando solta mais faísca
        for (let i = 0; i < freada; i++) {
          const ang = Math.random() * Math.PI * 2
          const v = 60 + Math.random() * 160
          fagulhas.push({ x: centro[0], y: centro[1], vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, vida: 1 })
        }
      }
      ctxF.lineCap = 'round'
      for (let i = fagulhas.length - 1; i >= 0; i--) {
        const f = fagulhas[i]
        f.vida -= dt * 2.4
        if (f.vida <= 0) {
          fagulhas.splice(i, 1)
          continue
        }
        f.vy += 260 * dt
        const x0 = f.x
        const y0 = f.y
        f.x += f.vx * dt
        f.y += f.vy * dt
        ctxF.strokeStyle = `rgba(${cores.borda[0]},${cores.borda[1]},${cores.borda[2]},${f.vida})`
        ctxF.lineWidth = 3 * f.vida + 0.5
        ctxF.beginPath()
        ctxF.moveTo(x0 - f.vx * 0.02, y0 - f.vy * 0.02)
        ctxF.lineTo(f.x, f.y)
        ctxF.stroke()
      }
      // Pequenos choques estalando em volta do anel
      const rnd = sorteio(Math.floor(t * 22) * 53 + 7)
      const n = t < CHEGADA ? 2 : 1
      for (let i = 0; i < n; i++) {
        const ang = rnd() * Math.PI * 2
        const de = projetar(Math.cos(ang) * raio, Math.sin(ang) * raio, p, cx, cy)
        const fora = projetar(Math.cos(ang + 0.3) * raio * 1.45, Math.sin(ang + 0.3) * raio * 1.45, p, cx, cy)
        desenharRaio(ctxF, zigueZague(de, fora, grossura * 0.4 * escala + 1, rnd, 1, 1), cores, 0.8, rnd)
      }
    }

    // Onda de choque, clarão e tremor da tela no impacto
    function impacto(t) {
      const s = t - L.impacto
      if (s < 0 || s > 0.7) {
        cena.current.style.transform = ''
        return
      }
      const forca = Math.exp(-7 * s) * Math.min(w, h) * 0.018
      cena.current.style.transform = `translate(${(Math.random() - 0.5) * forca}px, ${(Math.random() - 0.5) * forca}px)`
      faisca(ctxF, cx, cy, raio * (1.4 + s * 4), cores, Math.exp(-9 * s) * 0.7)
      reflexoLente(ctxF, cx, cy, w * 0.9, cores, Math.exp(-5 * s))
      for (let i = 0; i < 2; i++) {
        const k = limitar((s - i * 0.08) / 0.6)
        if (k <= 0) continue
        ctxF.strokeStyle = `rgba(${cores.onda[0]},${cores.onda[1]},${cores.onda[2]},${(1 - k) * 0.6})`
        ctxF.lineWidth = (1 - k) * 14 + 1
        ctxF.beginPath()
        ctxF.arc(cx, cy, raio * (1.1 + saida(k) * 5), 0, Math.PI * 2)
        ctxF.stroke()
      }
    }

    // Desfoque de lente: perto da câmera fica fora de foco
    let filtroAtual = ''
    function desfoque(tempo, p) {
      let px = 0
      if (tempo < VOO) {
        const perto = limitar((p.z + 100) / 700) // de z -100 a z 600
        px = Math.round(perto * 12) // em degraus de 1px: mudar o filtro a cada quadro pesa
        lente.current.style.opacity = limitar(tempo / 0.12)
      } else {
        lente.current.style.opacity = '1'
      }
      const filtro = px > 0 ? `blur(${px}px)` : ''
      if (filtro !== filtroAtual) lente.current.style.filter = filtroAtual = filtro
    }

    // Marcos surfando na logo, em estilo desenho animado: em pé em cima dela durante o voo
    // (inclina nas curvas, vira de lado quando muda de direção), pula quando ela freia
    // (agacha antes e estica no pulo), flutua em cima enquanto ela carrega e sai voando
    // para o canto onde fica acompanhando o site. O traço "treme" 12 vezes por segundo,
    // como desenho feito à mão, e o robozinho vem atrás com atraso.
    const ALTURA_IMG = 357 / 460 // proporção da imagem da pessoa
    let lado = 1
    let ultimoCentro = null
    let alturaPulo = 0
    const posRobo = { x: 0, y: 0, ok: false }
    function animarHeroi(tempo, t, p) {
      const el = heroi.current
      const elRobo = robo.current
      if (!el || !elRobo) return
      const escala = PERSPECTIVA / (PERSPECTIVA - p.z)
      const centro = projetar(0, 0, p, cx, cy)
      const vx = ultimoCentro ? (centro[0] - ultimoCentro[0]) * 60 : 0
      ultimoCentro = centro
      // Tamanho: em pé na logo, um pouco maior que ela
      let altura = 2 * raio * escala * 1.55
      let x = centro[0]
      let y = centro[1] + raio * escala * 0.12 // pés na face de cima da logo
      let giroZ = 0
      let esticaX = 1
      let esticaY = 1 + 0.03 * Math.sin(tempo * 14) // leve "respira" de desenho
      let opacidade = 1
      const pulo = CHEGADA + 0.12
      if (tempo < pulo) {
        // Surfando: inclina com a curva da logo e vira o corpo para onde vai
        const alvoLado = vx < -60 ? -1 : vx > 60 ? 1 : lado
        lado += (alvoLado - lado) * 0.22
        giroZ = limitar(-(p.b || 0) * 0.7 + vx * 0.012, -25, 25)
        alturaPulo = altura
        if (tempo > CHEGADA - 0.05) {
          // Antecipação: agacha antes de pular
          const k = limitar((tempo - (CHEGADA - 0.05)) / 0.17)
          esticaY = 1 - 0.18 * Math.sin(Math.PI * k)
          esticaX = 1 + 0.12 * Math.sin(Math.PI * k)
        }
      } else {
        // Pula para cima da logo e fica flutuando
        lado += (1 - lado) * 0.22
        altura = alturaPulo
        const subida = limitar((tempo - pulo) / 0.45)
        const alto = raio * escala * 1.25 + altura * 0.15
        const arco = saida(subida)
        y = centro[1] - alto * arco - Math.sin(Math.PI * subida) * altura * 0.25
        x = centro[0]
        if (subida < 1) {
          // Estica subindo e amassa um pouco quando "assenta" no ar
          esticaY = 1 + 0.16 * Math.sin(Math.PI * Math.min(1, subida * 1.6))
          esticaX = 1 / esticaY
        } else {
          y += Math.sin(tempo * 4) * altura * 0.035
          giroZ = Math.sin(tempo * 2.3) * 3
        }
        // Sai voando para o canto de baixo à direita, onde vai ficar no site
        const saidaK = limitar((t - 2.95) / 0.5)
        if (saidaK > 0) {
          const e = saidaK * saidaK
          x = misturar(x, w + altura, e)
          y = misturar(y, h * 0.92, e)
          giroZ = misturar(giroZ, 25, e)
          opacidade = 1 - limitar((saidaK - 0.7) / 0.3)
        }
      }
      // Tremidinha de desenho à mão (muda 12x por segundo)
      const quadroDesenho = Math.floor(tempo * 12)
      const tr = sorteio(quadroDesenho * 7 + 3)
      const tremX = (tr() - 0.5) * 1.6
      const tremY = (tr() - 0.5) * 1.6
      const tremR = (tr() - 0.5) * 1.2
      const k = altura / (el.offsetWidth * ALTURA_IMG || 1)
      el.style.opacity = opacidade
      el.style.transform = `translate(${x + tremX}px, ${y + tremY}px) translate(-50%, -100%) rotate(${giroZ + tremR}deg) scale(${k * esticaX * lado}, ${k * esticaY})`

      // Robozinho: segue o Marcos com atraso, do lado de trás, flutuando no próprio ritmo
      const tamRobo = altura * 0.36
      const alvoX = x + lado * altura * 0.7
      const alvoY = y - altura * 0.95 + Math.sin(tempo * 5.2) * tamRobo * 0.12
      if (!posRobo.ok) Object.assign(posRobo, { x: alvoX + 200, y: alvoY - 120, ok: true })
      posRobo.x += (alvoX - posRobo.x) * 0.1
      posRobo.y += (alvoY - posRobo.y) * 0.1
      const kr = tamRobo / (elRobo.offsetWidth * (208 / 200) || 1)
      const inclRobo = limitar((alvoX - posRobo.x) * 0.15, -20, 20)
      elRobo.style.opacity = opacidade
      elRobo.style.transform = `translate(${posRobo.x}px, ${posRobo.y}px) translate(-50%, -50%) rotate(${inclRobo}deg) scale(${kr * lado}, ${kr})`
    }

    const giro = lente.current.firstElementChild
    const inicio = performance.now()
    // Só no servidor de desenvolvimento: ?quadro=1.5 congela a abertura em 1,5s para inspecionar
    const congelado = import.meta.env.DEV ? parseFloat(new URLSearchParams(location.search).get('quadro')) : NaN
    if (!Number.isNaN(congelado)) {
      for (const a of cena.current.closest('.intro').getAnimations({ subtree: true })) {
        a.pause()
        a.currentTime = congelado * 1000
      }
    }
    let quadro = 0
    function animar(agora) {
      if (!cena.current) return // a abertura já foi desmontada (pulada)
      const tempo = Number.isNaN(congelado) ? (agora - inicio) / 1000 : congelado
      medir()
      const t = tempo - VOO // tempo dos 4 atos (negativo durante o voo)
      const p = t < 0 ? poseVoo(tempo, w, h) : { ...pose(t) }
      // Enquanto recebe a carga, a logo treme com a força dos raios
      if (t >= 0 && t < LINHA_DO_TEMPO.solta) {
        const forca = t < LINHA_DO_TEMPO.agarra ? t / LINHA_DO_TEMPO.agarra : 1
        p.x = (Math.random() - 0.5) * 6 * forca
        p.y = (Math.random() - 0.5) * 6 * forca
      }
      giro.style.transform = `translate3d(${p.x || 0}px, ${p.y || 0}px, ${p.z}px) rotateX(${p.a}deg) rotateY(${p.b}deg) rotateZ(${p.c}deg)`

      ctxA.clearRect(0, 0, w, h)
      ctxF.clearRect(0, 0, w, h)
      if (tempo < VOO + 0.3) desenharVoo(tempo, p)
      if (t >= 0) desenharQuadro(t, p)
      impacto(t)
      desfoque(tempo, p)
      animarHeroi(tempo, t, p)
      if (tempo < DURACAO / 1000) quadro = requestAnimationFrame(animar)
    }
    quadro = requestAnimationFrame(animar)

    return () => {
      cancelAnimationFrame(quadro)
    }
  }, [atras, frente, lente, cena, heroi, robo])
}

export default function Intro() {
  const [ativa, setAtiva] = useState(() => document.documentElement.hasAttribute('data-intro'))
  const [saindo, setSaindo] = useState(false)
  if (!ativa) return null
  return <Abertura saindo={saindo} pular={() => { setSaindo(true); setTimeout(() => setAtiva(false), 350) }} fim={() => setAtiva(false)} />
}

function Abertura({ saindo, pular, fim }) {
  const atras = useRef(null)
  const frente = useRef(null)
  const lente = useRef(null)
  const cena = useRef(null)
  const heroi = useRef(null)
  const robo = useRef(null)
  useRaios(atras, frente, lente, cena, heroi, robo)

  useEffect(() => {
    const raiz = document.documentElement
    raiz.classList.add('intro-rodando')
    const congelado = import.meta.env.DEV && new URLSearchParams(location.search).has('quadro')
    const t = congelado ? 0 : setTimeout(fim, DURACAO)
    addEventListener('keydown', pular, { once: true })
    return () => {
      clearTimeout(t)
      removeEventListener('keydown', pular)
      raiz.classList.remove('intro-rodando')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className={`intro ${saindo ? 'intro-pulando' : ''}`} onClick={pular} role="presentation">
      <div ref={cena} className="intro-cena">
        <div className="intro-brilho" aria-hidden="true" />
        <canvas ref={atras} className="intro-tela" aria-hidden="true" />
        <div className="intro-palco">
          <div ref={lente} className="intro-lente">
            <div className="intro-giro">
              {Array.from({ length: CAMADAS }, (_, i) => (
                <div key={i} className="intro-fatia" style={{ '--z': `${-(i + 1) * 2.4}px`, '--sombra': (i + 1) / CAMADAS }}>
                  <Simbolo />
                </div>
              ))}
              <div className="intro-frente">
                <Simbolo desenhar />
              </div>
              <div className="intro-reflexo" aria-hidden="true" />
            </div>
          </div>
        </div>
        <canvas ref={frente} className="intro-tela intro-tela-frente" aria-hidden="true" />
        {/* Marcos surfando em cima da logo e o robozinho atrás dele (posicionados pelo JS) */}
        <img ref={robo} className="intro-ator intro-robo" src={marcosRobo} alt="" draggable="false" aria-hidden="true" />
        <img ref={heroi} className="intro-ator intro-heroi" src={marcosPessoa} alt="" draggable="false" aria-hidden="true" />
        <p className="intro-assinatura" aria-hidden="true">
          marcos dev
        </p>
      </div>
      <div className="intro-vinheta" aria-hidden="true" />
      <p className="sr-only">Carregando o portfólio de Marcos</p>
    </div>
  )
}
