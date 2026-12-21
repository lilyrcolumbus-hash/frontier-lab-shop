import { setRequestLocale } from 'next-intl/server'

interface PageProps {
  params: { locale: string }
}

export const metadata = {
  title: 'About',
}

type Lang = 'en' | 'es'

const SECTIONS: { title: Record<Lang, string>; body: Record<Lang, string> }[] = [
  {
    title: { en: 'Wild Genetics. Grown in Our Lab.', es: 'Genética Silvestre. Cultivada en Nuestro Laboratorio.' },
    body: {
      en: "Frontier Lab started with a simple frustration: most mushroom genetics sold online are inconsistent, and most grow instructions are written for someone who's already an expert. So we built a real laboratory — sealed, humidity-controlled growing rooms, professional-grade equipment, and sterile technique at every transfer — held to the standard of precision the word 'laboratory' is supposed to mean. What ships is exactly what we say it is.",
      es: 'Frontier Lab nació de una frustración simple: la mayoría de la genética de hongos que se vende en línea es inconsistente, y la mayoría de las instrucciones de cultivo están escritas para alguien que ya es experto. Por eso construimos un laboratorio real — cuartos de cultivo sellados y con control de humedad, equipo de grado profesional, y técnica estéril en cada transferencia — con el estándar de precisión que la palabra "laboratorio" debería significar. Lo que enviamos es exactamente lo que decimos que es.',
    },
  },
  {
    title: { en: 'How we work', es: 'Cómo trabajamos' },
    body: {
      en: "Every liquid culture, spawn bag, and substrate block that leaves Frontier Lab is prepared inside our own laboratory — the same controlled environment and sterile handling we'd want if we were the ones buying it. From clean-air transfers to sealed incubation, every batch runs through professional lab equipment and passes the same standard before it ships.",
      es: 'Cada cultivo líquido, bolsa de grano y bloque de sustrato que sale de Frontier Lab se prepara dentro de nuestro propio laboratorio — el mismo ambiente controlado y manejo estéril que nosotros mismos querríamos si fuéramos los compradores. Desde transferencias en aire limpio hasta incubación sellada, cada lote pasa por equipo de laboratorio profesional y cumple el mismo estándar antes de enviarse.',
    },
  },
  {
    title: { en: "Who it's for", es: 'Para quién es' },
    body: {
      en: "From your first grow kit to advanced strain work, Frontier Lab is built for the full range of the mycology community — with an Encyclopedia, a Learn library, and hands-on grow tools alongside the catalog, so the products come with the knowledge to actually use them well.",
      es: 'Desde tu primer kit de cultivo hasta el trabajo avanzado con cepas, Frontier Lab está pensado para toda la comunidad de micología — con una Enciclopedia, una biblioteca de Aprendizaje, y herramientas prácticas de cultivo junto al catálogo, para que los productos vengan acompañados del conocimiento para usarlos bien.',
    },
  },
  {
    title: { en: 'Get in touch', es: 'Contáctanos' },
    body: {
      en: 'Questions about a product, an order, or what we do? Email us at smartgrowth.ly@usa.com.',
      es: '¿Preguntas sobre un producto, un pedido, o lo que hacemos? Escríbenos a smartgrowth.ly@usa.com.',
    },
  },
]

export default async function AboutPage({ params }: PageProps) {
  const { locale } = params
  setRequestLocale(locale)
  const lang = locale as Lang

  return (
    <div className="pt-20 min-h-screen">
      <div className="border-b border-ds-border bg-surface py-16">
        <div className="max-w-3xl mx-auto px-4 sm:px-6">
          <h1 className="font-heading font-medium text-3xl sm:text-4xl tracking-tight text-cream">
            {lang === 'en' ? 'About Frontier Lab' : 'Sobre Frontier Lab'}
          </h1>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-12">
        {SECTIONS.map((section, i) => (
          <section data-scroll="rise" key={i}>
            <h2 className="font-heading font-medium text-xl tracking-tight text-cream mb-4">
              {section.title[lang]}
            </h2>
            <p className="text-cream-muted leading-relaxed">{section.body[lang]}</p>
          </section>
        ))}
      </div>
    </div>
  )
}
