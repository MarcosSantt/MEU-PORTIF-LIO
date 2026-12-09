import { useEffect, useRef, useState } from 'react'

// Marcos no canto da tela enquanto a pessoa olha o portfólio. Fica parado de braços
// cruzados (com o robozinho acenando) e, de tempos em tempos, toca a cena em que o
// robozinho vira o robozão e depois volta. As animações são WebP com fundo transparente
// (funcionam em todos os navegadores, inclusive no iPhone).
const BASE = import.meta.env.BASE_URL
const PARADO = `${BASE}personagem/marcos-parado.webp`
const ROBO = `${BASE}personagem/marcos-robo.webp`
const DURACAO_ROBO = 10000 // 100 quadros a 10 por segundo
const PRIMEIRA_VEZ = 9000 // espera antes da primeira transformação
const INTERVALO = 26000 // de uma transformação até a próxima

export default function Personagem() {
  const [cena, setCena] = useState(null) // null = parado; senão, URL da cena do robô
  const robo = useRef(null)

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let cancelado = false
    let espera = 0
    let blob = null
    let atual = null

    async function transformar() {
      if (cancelado) return
      // Só baixa a cena do robô quando for usar, e uma vez só
      if (!blob) {
        try {
          blob = await (await fetch(ROBO)).blob()
        } catch {
          return
        }
      }
      if (cancelado) return
      // URL nova a cada vez: assim a animação sempre começa do primeiro quadro
      if (atual) URL.revokeObjectURL(atual)
      atual = URL.createObjectURL(blob)
      setCena(atual)
      espera = setTimeout(() => {
        setCena(null)
        espera = setTimeout(transformar, INTERVALO - DURACAO_ROBO)
      }, DURACAO_ROBO)
    }
    // Só conta o tempo com a aba visível (ninguém está olhando com a aba escondida)
    function comecar() {
      clearTimeout(espera)
      if (!document.hidden) espera = setTimeout(transformar, PRIMEIRA_VEZ)
    }
    comecar()
    document.addEventListener('visibilitychange', comecar)
    return () => {
      cancelado = true
      clearTimeout(espera)
      document.removeEventListener('visibilitychange', comecar)
      if (atual) URL.revokeObjectURL(atual)
    }
  }, [])

  return (
    <div className="personagem" aria-hidden="true">
      <img src={PARADO} alt="" draggable="false" className={`personagem-img ${cena ? 'personagem-oculto' : ''}`} />
      {cena && <img ref={robo} src={cena} alt="" draggable="false" className="personagem-img personagem-robo" />}
    </div>
  )
}
