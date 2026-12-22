import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { ProductDetailClient } from '@/components/shop/ProductDetailClient'
import { ProductCard } from '@/components/shop/ProductCard'
import { ScrollText } from '@/components/ui/ScrollText'
import { prisma } from '@/lib/prisma'
import { toProduct } from '@/lib/product-mappers'
import { SITE_URL, localizedPath } from '@/lib/site-url'

// Reads live from the DB, editable via /admin — must not be frozen at build time.
// A slug with a space or capital letter arrives percent-encoded ("All-In-One%20Bag"), so it has
// to be decoded before the lookup or the product 404s.
function decodeSlug(slug: string): string {
  try {
    return decodeURIComponent(slug)
  } catch {
    return slug
  }
}

export const dynamic = 'force-dynamic'

/** Trims to a length search engines actually display, cutting on a word boundary. */
function truncate(text: string, max: number): string {
  const plain = text.replace(/\s+/g, ' ').trim()
  if (plain.length <= max) return plain
  const cut = plain.slice(0, max)
  return `${cut.slice(0, cut.lastIndexOf(' ')) || cut}…`
}

export async function generateMetadata({
  params,
}: {
  params: { slug: string; locale: string }
}): Promise<Metadata> {
  const product = await prisma.product.findUnique({
    where: { slug: decodeSlug(params.slug) },
    select: {
      nameEn: true, nameEs: true, descriptionEn: true, descriptionEs: true,
      images: true, imageAlts: true, status: true, metaTitle: true, metaDescription: true,
    },
  })
  if (!product || product.status !== 'active') return {}

  const isSpanish = params.locale === 'es'
  const name = isSpanish ? product.nameEs : product.nameEn
  const description = isSpanish ? product.descriptionEs : product.descriptionEn

  // The admin's override wins; otherwise the product's own copy is the honest default.
  const title = product.metaTitle?.trim() || name
  const summary = product.metaDescription?.trim() || truncate(description, 160)
  const path = localizedPath(params.locale, `/shop/${encodeURIComponent(decodeSlug(params.slug))}`)

  return {
    title,
    description: summary,
    alternates: {
      canonical: path,
      languages: {
        en: `/shop/${encodeURIComponent(decodeSlug(params.slug))}`,
        es: `/es/shop/${encodeURIComponent(decodeSlug(params.slug))}`,
      },
    },
    openGraph: {
      type: 'website',
      title,
      description: summary,
      url: `${SITE_URL}${path}`,
      images: product.images.length ? [{ url: product.images[0], alt: product.imageAlts[0] || name }] : undefined,
    },
  }
}

export default async function ProductPage({ params }: { params: { slug: string; locale: string } }) {
  setRequestLocale(params.locale)

  const row = await prisma.product.findUnique({
    where: { slug: decodeSlug(params.slug) },
    include: { variants: true, species: true, shopCategory: true, shopSubcategory: true },
  })
  if (!row || row.status !== 'active') notFound()

  // Related products are stored as slugs. A draft or deleted slug simply drops out of the row
  // rather than rendering a dead card, and the admin's chosen order is preserved.
  const relatedRows = row.relatedProducts.length
    ? await prisma.product.findMany({
        where: { slug: { in: row.relatedProducts }, storeId: row.storeId, status: 'active' },
        include: { variants: true, species: true, shopCategory: true, shopSubcategory: true },
      })
    : []
  const related = row.relatedProducts
    .map((slug) => relatedRows.find((candidate) => candidate.slug === slug))
    .filter((candidate): candidate is (typeof relatedRows)[number] => Boolean(candidate))

  const t = await getTranslations({ locale: params.locale, namespace: 'shop.product' })

  return (
    <>
      <ProductDetailClient product={toProduct(row)} />

      {related.length > 0 && (
        <section className="border-t border-ds-border bg-surface">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
            <ScrollText text={t('related')} className="font-heading font-medium text-2xl sm:text-3xl tracking-tight text-cream mb-8" />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {related.map((candidate) => (
                <div key={candidate.id} data-scroll="rise" className="h-full">
                  <ProductCard product={toProduct(candidate)} />
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  )
}
