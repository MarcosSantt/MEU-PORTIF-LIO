import { useEffect, useRef } from 'react'
import marcosSurf from '../assets/marcos-surf.webp'
import marcosRaios from '../assets/marcos-raios.webp'
import marcosRobo from '../assets/marcos-robo.webp'

// Marcos surfando no disco elétrico, no canto da tela, enquanto a pessoa navega.
// Animado como desenho: o disco flutua, os raios piscam, o traço treme de leve e o
// robozinho flutua no próprio ritmo. Ao rolar a página, ele "voa" junto: desce ou sobe
// um pouco na direção da rolagem e inclina, depois volta devagar (como uma mola).
export default function Companheiro() {
  const segue = useRef(null)

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let ultimo = scrollY
    let velocidade = 0
    let y = 0
    let giro = 0
    let quadro = 0

    function passo() {
      const atual = scrollY
      velocidade += (atual - ultimo - velocidade) * 0.25
      ultimo = atual
      const alvoY = Math.max(-55, Math.min(55, velocidade * 1.8))
      const alvoGiro = Math.max(-14, Math.min(14, velocidade * 0.45))
      y += (alvoY - y) * 0.08
      giro += (alvoGiro - giro) * 0.1
      segue.current.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0) rotate(${giro.toFixed(2)}deg)`
      // Para o laço quando tudo assentou (volta a rodar no próximo scroll)
      if (Math.abs(velocidade) < 0.05 && Math.abs(y) < 0.1 && Math.abs(giro) < 0.05) {
        segue.current.style.transform = ''
        quadro = 0
        return
      }
      quadro = requestAnimationFrame(passo)
    }
    function aoRolar() {
      if (!quadro) quadro = requestAnimationFrame(passo)
    }
    addEventListener('scroll', aoRolar, { passive: true })
    return () => {
      removeEventListener('scroll', aoRolar)
      cancelAnimationFrame(quadro)
    }
  }, [])

  return (
    <div className="companheiro" aria-hidden="true">
      <div ref={segue} className="companheiro-segue">
        <div className="companheiro-surf">
          <img src={marcosSurf} alt="" draggable="false" />
          <img src={marcosRaios} alt="" draggable="false" className="companheiro-raios" />
        </div>
        <img src={marcosRobo} alt="" draggable="false" className="companheiro-robo" />
      </div>
    </div>
  )
}
