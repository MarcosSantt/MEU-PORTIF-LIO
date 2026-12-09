import { useEffect, useRef, useState } from 'react'

// Abertura com a logo, em 4 atos (tempos em segundos, ver LINHA_DO_TEMPO):
//  1. raios elétricos saem das bordas da tela e atingem o símbolo lá no fundo
//  2. o símbolo, eletrificado, gira e vem para perto enquanto se desenha (arcos no anel)
//  3. carga máxima e o símbolo é disparado contra a tela (descarga, clarão e onda de choque)
//  4. os raios se dissipam, a assinatura aparece e a câmera atravessa o símbolo
// O giro do símbolo é calculado aqui em JS (e não em CSS) para que a ponta de cada
// raio acompanhe exatamente o anel do símbolo em perspectiva.
// Só roda quando o index.html marca <html data-intro> (sempre que a página carrega,
// exceto com movimento reduzido).
const DURACAO = 3900
const CAMADAS = 10 // espessura do símbolo (fatias empilhadas no eixo Z)
const PERSPECTIVA = 900 // igual ao perspective de .intro-lente

const LINHA_DO_TEMPO = {
  agarra: 0.85, // raios atingem o símbolo
  giraFim: 2.0, // fim do giro segurando
  solta: 2.14, // fim do impulso: disparo
  impacto: 2.36, // símbolo bate na tela
  recolhe: 2.75, // descarga dissipada
}

// Raio: núcleo branco, borda ciano, contorno azul-escuro e halo de luz
const CORES = {
  escuro: { nucleo: [255, 255, 255], borda: [125, 211, 252], contorno: [12, 30, 78], halo: [56, 189, 248], onda: [96, 165, 250] },
  claro: { nucleo: [255, 255, 255], borda: [56, 189, 248], contorno: [15, 23, 60], halo: [37, 99, 235], onda: [37, 99, 235] },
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
    return { z: -1700 + 1050 * saida(k), a: 15, b: balanco(t), c: -60 * k }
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

// Mesma ordem do CSS "translateZ rotateX rotateY rotateZ": gira em Z, Y, X, empurra em Z e projeta
function projetar(x, y, p, cx, cy) {
  const [a, b, c] = [p.a * GRAU, p.b * GRAU, p.c * GRAU]
  const x1 = x * Math.cos(c) - y * Math.sin(c)
  const y1 = x * Math.sin(c) + y * Math.cos(c)
  const x2 = x1 * Math.cos(b)
  const z2 = -x1 * Math.sin(b)
  const y3 = y1 * Math.cos(a) - z2 * Math.sin(a)
  const z3 = y1 * Math.sin(a) + z2 * Math.cos(a)
  const escala = PERSPECTIVA / (PERSPECTIVA - (z3 + p.z))
  return [cx + x2 * escala, cy + y3 * escala]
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

// Caminho em zigue-zague de a até b, com galhos. alcance (0..1) corta o raio no meio do
// caminho (o raio "viajando" até o alvo). Devolve [{pts, w}] (tronco + galhos)
function zigueZague(a, b, largura, rnd, alcance = 1, nGalhos = 2) {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const comp = Math.hypot(dx, dy) || 1
  const [nx, ny] = [-dy / comp, dx / comp]
  const passos = Math.max(6, Math.round(comp / 38))
  const amp = Math.min(70, comp * 0.09)
  const tronco = [a]
  const fim = Math.max(1, Math.round(passos * alcance))
  for (let i = 1; i <= fim; i++) {
    const u = i / passos
    const desvio = i === passos ? 0 : (rnd() - 0.5) * 2 * amp * Math.sin(Math.PI * u) ** 0.5
    tronco.push([a[0] + dx * u + nx * desvio, a[1] + dy * u + ny * desvio])
  }
  const partes = [{ pts: tronco, w: largura }]
  // Galhos: saem de pontos do tronco num ângulo aberto e afinam
  for (let g = 0; g < nGalhos && tronco.length > 3; g++) {
    const i = 1 + Math.floor(rnd() * (tronco.length - 2))
    const [ox, oy] = tronco[i]
    const lado = rnd() < 0.5 ? 1 : -1
    const ang = Math.atan2(dy, dx) + lado * (0.5 + rnd() * 0.6)
    const tam = comp * (0.08 + rnd() * 0.14)
    const galho = [[ox, oy]]
    const n = 3 + Math.floor(rnd() * 2)
    for (let j = 1; j <= n; j++) {
      const v = j / n
      const d = (rnd() - 0.5) * tam * 0.35
      galho.push([ox + Math.cos(ang) * tam * v - Math.sin(ang) * d, oy + Math.sin(ang) * tam * v + Math.cos(ang) * d])
    }
    partes.push({ pts: galho, w: largura * 0.5 })
  }
  return partes
}

// Desenha um raio no estilo cartoon: halo de luz, contorno escuro, borda ciano e núcleo branco.
// Cada segmento muda de grossura, o que dá o aspecto de "chama elétrica" desenhada à mão
function desenharRaio(ctx, partes, cores, forca = 1, rnd = Math.random) {
  if (forca <= 0) return
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const camadas = [
    { cor: `rgba(${cores.halo[0]},${cores.halo[1]},${cores.halo[2]},${0.18 * forca})`, k: 3.2, extra: 10 },
    { cor: rgb(cores.contorno), k: 1, extra: 5 },
    { cor: rgb(cores.borda), k: 1, extra: 2 },
    { cor: rgb(cores.nucleo), k: 0.45, extra: 0 },
  ]
  // Mesma variação de grossura em todas as camadas
  const larguras = partes.map((p) => p.pts.map(() => p.w * forca * (0.55 + rnd() * 0.9)))
  for (const c of camadas) {
    ctx.strokeStyle = c.cor
    partes.forEach((p, pi) => {
      for (let i = 1; i < p.pts.length; i++) {
        const afina = 1 - (i / p.pts.length) * 0.35
        ctx.lineWidth = Math.max(1, larguras[pi][i] * afina * c.k + c.extra * forca)
        ctx.beginPath()
        ctx.moveTo(p.pts[i - 1][0], p.pts[i - 1][1])
        ctx.lineTo(p.pts[i][0], p.pts[i][1])
        ctx.stroke()
      }
    })
  }
}

// Clarão redondo onde o raio toca o símbolo
function faisca(ctx, x, y, r, cores, forca) {
  if (forca <= 0 || r <= 0) return
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, `rgba(255,255,255,${0.95 * forca})`)
  g.addColorStop(0.35, `rgba(${cores.borda[0]},${cores.borda[1]},${cores.borda[2]},${0.6 * forca})`)
  g.addColorStop(1, `rgba(${cores.halo[0]},${cores.halo[1]},${cores.halo[2]},0)`)
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
}

function useRaios(atras, frente, lente, cena) {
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
      const dpr = Math.min(devicePixelRatio || 1, 2)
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
    const total = w < 700 ? 5 : 7
    const grossura = Math.max(7, Math.min(16, Math.min(w, h) / 55))

    // Cada raio nasce fora da tela, numa direção em volta do centro
    const raios = Array.from({ length: total }, (_, i) => ({
      angulo: (i / total) * Math.PI * 2 + 0.35 + (Math.random() - 0.5) * 0.35,
      semente: Math.floor(Math.random() * 1e6),
      atraso: Math.random() * 0.25,
      grossura: grossura * (0.8 + Math.random() * 0.4),
      frente: i % 2 === 0, // metade passa por cima do símbolo, metade por trás
    }))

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
      // Redemoinho: as bases giram junto com o símbolo (como antes, para os raios não se cruzarem)
      const giroDesde = (pose(Math.min(Math.max(t, L.agarra), L.solta)).c - pose(L.agarra).c) * GRAU
      const pontas = []

      if (t < L.solta) {
        for (const r of raios) {
          const rnd = sorteio(r.semente + estalo * 97)
          const local = r.angulo - pose(L.agarra).c * GRAU
          const alvo = noAnel(local)
          const base = foraDaTela(r.angulo + giroDesde * 0.9, 40)
          // Ato 1: o raio "viaja" da borda até o símbolo
          const alcance = t < L.agarra ? saida(limitar((t - r.atraso) / (L.agarra - r.atraso - 0.1))) : 1
          if (alcance <= 0) continue
          const ctx = r.frente ? ctxF : ctxA
          desenharRaio(ctx, zigueZague(base, alvo, r.grossura, rnd, alcance, 2 + Math.floor(rnd() * 2)), cores, carga, rnd)
          if (alcance >= 1) pontas.push({ alvo, local, rnd })
        }
        // Arcos que correm pelo anel enquanto o símbolo está "carregado"
        for (const { alvo, local, rnd } of pontas) {
          const sentido = rnd() < 0.5 ? 1 : -1
          const fim = noAnel(local + sentido * (0.5 + rnd() * 0.7))
          desenharRaio(ctxF, zigueZague(alvo, fim, grossura * 0.45, rnd, 1, 0), cores, carga * 0.9, rnd)
          faisca(ctxF, alvo[0], alvo[1], grossura * 3.2 * carga, cores, 0.9)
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
      const t = Number.isNaN(congelado) ? (agora - inicio) / 1000 : congelado
      medir()
      const p = pose(t)
      giro.style.transform = `translateZ(${p.z}px) rotateX(${p.a}deg) rotateY(${p.b}deg) rotateZ(${p.c}deg)`

      ctxA.clearRect(0, 0, w, h)
      ctxF.clearRect(0, 0, w, h)
      desenharQuadro(t, p)
      impacto(t)
      if (t < DURACAO / 1000) quadro = requestAnimationFrame(animar)
    }
    quadro = requestAnimationFrame(animar)

    return () => {
      cancelAnimationFrame(quadro)
    }
  }, [atras, frente, lente, cena])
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
  useRaios(atras, frente, lente, cena)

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
        <p className="intro-assinatura" aria-hidden="true">
          marcos dev
        </p>
      </div>
      <p className="sr-only">Carregando o portfólio de Marcos</p>
    </div>
  )
}
