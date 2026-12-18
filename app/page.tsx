import Link from "next/link";
import { ArrowRight, ArrowUpRight, Award, Compass, Leaf, MapPin } from "lucide-react";
import { assetUrl } from "@/lib/asset";
import { toJsonLd } from "@/lib/jsonld";
import ImageWithSkeleton from "@/app/components/ui/ImageWithSkeleton";
import PrestasiSlider from "@/app/components/ui/PrestasiSlider";
import Reveal from "@/app/components/ui/Reveal";
import { getPrestasiItems } from "@/lib/prestasi";
import {
  getAllWisata,
  getAllHerbal,
  getAllUMKM,
  getAllHomestay,
  getRecentArticles,
  getSiteSettings,
  getSeoSettings,
  getMapsConfig,
  getPublicContact,
} from "@/lib/content";
import type { Wisata } from "@/lib/content";

function tanggal(value: string): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

const ACTION_LINK =
  "inline-flex items-center gap-1.5 text-sm font-semibold text-forest-700 transition-colors hover:text-clay-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clay-400 focus-visible:ring-offset-2 rounded-sm";

const FOTO_LOKAL: Record<string, string> = {
  "curug-cipeuteuy": "/_brand/destinasi-curug-cipeuteuy.webp",
  "terasering-ciboer": "/_brand/destinasi-terasering-ciboer.webp",
  "buper-awilega": "/_brand/destinasi-buper-awilega.webp",
};

function fotoDestinasi(w: Wisata): string {
  const lokal = FOTO_LOKAL[w.slug];
  return assetUrl(lokal ?? w.cover);
}

function SectionHead({
  eyebrow,
  title,
  body,
  action,
  tone = "light",
}: {
  eyebrow: string;
  title: React.ReactNode;
  body?: string;
  action?: React.ReactNode;
  tone?: "light" | "dark";
}) {
  const dark = tone === "dark";
  return (
    <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
      <div className="max-w-2xl">
        <p
          className={`flex items-center gap-3 text-[0.68rem] font-semibold uppercase tracking-[0.22em] ${
            dark ? "text-gold-400" : "text-forest-600"
          }`}
        >
          <span aria-hidden className={`h-px w-8 ${dark ? "bg-gold-400" : "bg-clay-500"}`} />
          {eyebrow}
        </p>
        <h2
          className={`mt-4 font-display text-3xl leading-[1.08] md:text-5xl ${
            dark ? "text-white" : "text-forest-900"
          }`}
        >
          {title}
        </h2>
      </div>
      {(body || action) && (
        <div className="max-w-sm md:text-right">
          {body && (
            <p className={`text-sm leading-relaxed md:text-base ${dark ? "text-white/70" : "text-slate-600"}`}>
              {body}
            </p>
          )}
          {action && <div className="mt-4 md:flex md:justify-end">{action}</div>}
        </div>
      )}
    </div>
  );
}

export default function Home() {
  const site = getSiteSettings();
  const seo = getSeoSettings();
  const contact = getPublicContact();
  const UNGGULAN = ["curug-cipeuteuy", "terasering-ciboer", "buper-awilega"];
  const semuaWisata = getAllWisata();
  const wisata = [
    ...UNGGULAN.map((s) => semuaWisata.find((w) => w.slug === s)).filter((w): w is Wisata => Boolean(w)),
    ...semuaWisata.filter((w) => !UNGGULAN.includes(w.slug)),
  ].slice(0, 3);
  const [featured, ...wisataLain] = wisata;
  const herbal = getAllHerbal();
  const herbalUnggulan = herbal.slice(0, 3);
  const articles = getRecentArticles(3);
  const [leadArticle, ...moreArticles] = articles;
  const prestasi = getPrestasiItems(10);
  const petaKategori = getMapsConfig().categories;
  const totalPeta = petaKategori.reduce((sum, c) => sum + c.maps.length, 0);
  const jumlahUmkm = getAllUMKM().length;
  const jumlahHomestay = getAllHomestay().length;

  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://visitbantaragung.com";
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${baseUrl}/#website`,
        url: baseUrl,
        name: "Desa Wisata Bantaragung",
        description: seo.defaultDescription,
        inLanguage: "id-ID",
        publisher: { "@id": `${baseUrl}/#organization` },
      },
      {
        "@type": "Organization",
        "@id": `${baseUrl}/#organization`,
        name: "Pokdarwis Desa Wisata Bantaragung",
        alternateName: "Kelompok Sadar Wisata Bantaragung",
        url: baseUrl,
        logo: { "@type": "ImageObject", url: assetUrl("_brand/logo/LogoVisitBantaragung.png") },
        sameAs: [
          "https://instagram.com/visitbantaragung",
          "https://instagram.com/kampungherbalmertasela",
          "https://instagram.com/desawisata_bantaragung",
        ],
        contactPoint: {
          "@type": "ContactPoint",
          telephone: `+${contact.whatsapp}`,
          email: contact.email,
          contactType: "customer service",
          areaServed: "ID",
          availableLanguage: "Indonesian",
        },
      },
      {
        "@type": "TouristDestination",
        name: "Desa Wisata Bantaragung",
        alternateName: ["Visit Bantaragung", "Bantaragung Village"],
        description:
          "Desa wisata di kaki Gunung Ciremai, Kecamatan Sindangwangi, Kabupaten Majalengka, Jawa Barat. Menawarkan wisata alam, edukasi, budaya, kampung herbal, dan kuliner tradisional. Peraih penghargaan Surga Tersembunyi Terpopuler API 2017 dan 75 Besar ADWI 2023.",
        url: baseUrl,
        address: {
          "@type": "PostalAddress",
          streetAddress: "Desa Bantaragung",
          addressLocality: "Sindangwangi",
          addressRegion: "Majalengka, Jawa Barat",
          postalCode: "45461",
          addressCountry: "ID",
        },
        touristType: ["Wisata Alam", "Wisata Edukasi", "Wisata Budaya", "Agrowisata"],
      },
    ],
  };

  const fakta = [
    {
      icon: MapPin,
      label: "Lokasi",
      value: `${site.location.district}, ${site.location.regency}`,
    },
    {
      icon: Compass,
      label: "Destinasi",
      value: `${semuaWisata.length} pilihan wisata`,
    },
    {
      icon: Leaf,
      label: "Kampung Herbal",
      value: "Mertasela",
    },
    {
      icon: Award,
      label: "Penghargaan",
      value: "75 Besar ADWI 2023",
    },
  ];

  const statistik = [
    { label: "Destinasi", value: semuaWisata.length },
    { label: "Tanaman herbal", value: herbal.length },
    { label: "UMKM warga", value: jumlahUmkm },
    { label: "Homestay", value: jumlahHomestay },
  ];

  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: toJsonLd(jsonLd) }} />

      <section className="relative isolate flex min-h-[42rem] flex-col overflow-hidden bg-forest-950 text-white lg:min-h-[46rem]">
        <img
          src={assetUrl("/_brand/hero-bantaragung.webp")}
          alt=""
          aria-hidden
          fetchPriority="high"
          className="absolute inset-0 h-full w-full animate-slow-zoom object-cover"
        />
        <div
          aria-hidden
          className="absolute inset-0 bg-gradient-to-r from-forest-950 via-forest-950/75 to-forest-950/10"
        />
        <div
          aria-hidden
          className="absolute inset-0 bg-gradient-to-t from-forest-950 via-forest-950/10 to-forest-950/40"
        />

        <div className="relative mx-auto flex w-full max-w-7xl flex-1 flex-col justify-end px-6 pb-8 pt-24 md:pb-10 md:pt-32">
          <div className="max-w-3xl">
            <p className="flex animate-fade-up items-center gap-3 text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-gold-400">
              <span aria-hidden className="h-px w-10 origin-left animate-rule bg-gold-400" />
              Desa Wisata · Kaki Gunung Ciremai
            </p>
            <h1
              className="mt-5 animate-fade-up font-display font-bold leading-[0.92] text-white"
              style={{ animationDelay: "80ms", fontSize: "clamp(3.2rem, 8vw, 6.5rem)" }}
            >
              Bantaragung
              <span className="mt-3 block text-[0.38em] font-normal italic leading-tight text-white/85">
                di kaki Gunung Ciremai
              </span>
            </h1>
            <p
              className="mt-6 max-w-xl animate-fade-up text-base leading-relaxed text-white/80 md:text-lg"
              style={{ animationDelay: "160ms" }}
            >
              {site.description}
            </p>
            <div
              className="mt-8 flex animate-fade-up flex-wrap items-center gap-4"
              style={{ animationDelay: "240ms" }}
            >
              <Link
                href="/wisata"
                className="group inline-flex items-center gap-2 rounded-full bg-clay-500 px-7 py-3.5 font-semibold text-white transition-colors hover:bg-clay-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clay-400 focus-visible:ring-offset-2 focus-visible:ring-offset-forest-950"
              >
                Jelajahi destinasi
                <ArrowRight
                  className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                  aria-hidden
                />
              </Link>
              <Link
                href="/bmc"
                className="inline-flex items-center gap-2 rounded-full border border-white/35 px-7 py-3.5 font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-forest-950"
              >
                Buka peta digital
              </Link>
            </div>
          </div>

          <dl
            className="mt-12 grid animate-fade-up gap-px overflow-hidden rounded-2xl border border-white/15 bg-white/15 text-sm sm:grid-cols-2 lg:grid-cols-4"
            style={{ animationDelay: "320ms" }}
          >
            {fakta.map((f) => (
              <div
                key={f.label}
                className="flex items-start gap-3 bg-forest-950/55 px-5 py-4 backdrop-blur-sm"
              >
                <f.icon className="mt-0.5 h-4 w-4 shrink-0 text-gold-400" aria-hidden />
                <div>
                  <dt className="text-[0.62rem] font-semibold uppercase tracking-[0.2em] text-white/55">
                    {f.label}
                  </dt>
                  <dd className="mt-0.5 font-medium text-white">{f.value}</dd>
                </div>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="bg-sand-50 py-20 md:py-28">
        <div className="mx-auto max-w-7xl px-6">
          <SectionHead
            eyebrow="Destinasi pilihan"
            title="Tiga lanskap yang paling dicari."
            body="Air terjun, terasering, dan bumi perkemahan hutan pinus, pilihan Pokdarwis untuk kunjungan pertama."
            action={
              <Link href="/wisata" className={ACTION_LINK}>
                Semua destinasi <ArrowUpRight className="h-4 w-4" aria-hidden />
              </Link>
            }
          />
          <div className="mt-10 grid gap-5 lg:grid-cols-12">
            {featured && (
              <Reveal className="lg:col-span-7">
                <Link
                  href={`/wisata/${featured.slug}`}
                  className="group relative flex min-h-[26rem] overflow-hidden rounded-[2rem] bg-forest-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-500 focus-visible:ring-offset-2 md:min-h-[30rem]"
                >
                  <ImageWithSkeleton
                    src={fotoDestinasi(featured)}
                    alt={featured.title}
                    priority
                    className="absolute inset-0 h-full"
                  />
                  <span
                    aria-hidden
                    className="absolute inset-0 bg-gradient-to-t from-forest-950/90 via-forest-950/20 to-transparent"
                  />
                  <div className="relative flex w-full flex-col justify-end p-7 text-white md:p-9">
                    <span className="w-fit rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[0.62rem] font-semibold uppercase tracking-[0.2em] backdrop-blur-sm">
                      {featured.kategori}
                    </span>
                    <h3 className="mt-4 font-display text-3xl leading-tight text-white md:text-4xl">
                      {featured.title}
                    </h3>
                    <p className="mt-2 line-clamp-2 max-w-lg text-sm leading-relaxed text-white/80">
                      {featured.excerpt}
                    </p>
                    <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-white">
                      Lihat destinasi
                      <ArrowRight
                        className="h-4 w-4 transition-transform group-hover:translate-x-1"
                        aria-hidden
                      />
                    </span>
                  </div>
                </Link>
              </Reveal>
            )}
            <div className="grid gap-5 lg:col-span-5 lg:grid-rows-2">
              {wisataLain.map((w, i) => (
                <Reveal key={w.slug} delay={(i + 1) * 80} className="h-full">
                  <Link
                    href={`/wisata/${w.slug}`}
                    className="group relative flex h-full min-h-[13.5rem] overflow-hidden rounded-[2rem] bg-forest-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-500 focus-visible:ring-offset-2"
                  >
                    <ImageWithSkeleton
                      src={fotoDestinasi(w)}
                      alt={w.title}
                      className="absolute inset-0 h-full"
                    />
                    <span
                      aria-hidden
                      className="absolute inset-0 bg-gradient-to-t from-forest-950/90 via-forest-950/15 to-transparent"
                    />
                    <div className="relative flex w-full flex-col justify-end p-6 text-white">
                      <span className="text-[0.62rem] font-semibold uppercase tracking-[0.2em] text-gold-400">
                        {w.kategori}
                      </span>
                      <div className="mt-1 flex items-end justify-between gap-4">
                        <h3 className="font-display text-2xl leading-tight text-white">{w.title}</h3>
                        <span
                          aria-hidden
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/30 bg-white/10 transition-colors group-hover:bg-white group-hover:text-forest-900"
                        >
                          <ArrowUpRight className="h-4 w-4" />
                        </span>
                      </div>
                    </div>
                  </Link>
                </Reveal>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="bg-white py-20 md:py-28">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-6 lg:grid-cols-12">
          <Reveal className="lg:col-span-6">
            <figure>
              <div className="overflow-hidden rounded-[2rem] bg-forest-100">
                <img
                  src={assetUrl("/_brand/tentang-bantaragung.webp")}
                  alt="Warga Desa Bantaragung memasak bubur syura bersama dalam tradisi Nyura"
                  loading="lazy"
                  decoding="async"
                  className="aspect-[4/3] w-full object-cover"
                />
              </div>
              <figcaption className="mt-3 text-xs text-slate-500">
                Tradisi Nyura, memasak bubur syura bersama warga Desa Bantaragung.
              </figcaption>
            </figure>
          </Reveal>
          <div className="lg:col-span-6">
            <p className="flex items-center gap-3 text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-forest-600">
              <span aria-hidden className="h-px w-8 bg-clay-500" />
              Tentang Bantaragung
            </p>
            <h2 className="mt-4 font-display text-3xl leading-[1.08] text-forest-900 md:text-5xl">
              Desa yang tumbuh dari lereng, sawah, dan hutan.
            </h2>
            <p className="mt-5 text-base leading-relaxed text-slate-600">
              Desa Wisata Bantaragung dikembangkan untuk memajukan perekonomian dan kualitas SDM
              warga. Seluruh masyarakat terlibat dalam pengelolaan alam, budaya, dan ekonomi kreatif.
            </p>
            <p className="mt-3 text-base leading-relaxed text-slate-600">
              Berada di kaki Gunung Ciremai, Bantaragung menawarkan wisata alam, edukasi, budaya,
              serta kampung herbal yang dikelola bersama Pokdarwis.
            </p>
            <dl className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-forest-200/70 bg-forest-200/70 sm:grid-cols-4">
              {statistik.map((s) => (
                <div key={s.label} className="flex flex-col-reverse bg-sand-50 px-4 py-5">
                  <dt className="mt-1 text-xs font-medium text-slate-500">{s.label}</dt>
                  <dd className="font-display text-3xl leading-none text-forest-900">{s.value}</dd>
                </div>
              ))}
            </dl>
            <Link href="/tentang" className={`${ACTION_LINK} mt-8`}>
              Kenali Bantaragung <ArrowUpRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        </div>
      </section>

      <section className="bg-sand-50 py-20 md:py-28">
        <div className="mx-auto max-w-7xl px-6">
          <SectionHead
            eyebrow="Kabar desa"
            title="Catatan terbaru dari desa."
            body="Cerita dan dokumentasi kegiatan desa, wisata, dan pemberdayaan masyarakat."
            action={
              <Link href="/bic/artikel" className={ACTION_LINK}>
                Semua berita <ArrowUpRight className="h-4 w-4" aria-hidden />
              </Link>
            }
          />
          <div className="mt-10 grid gap-10 lg:grid-cols-12">
            {leadArticle && (
              <Reveal className="lg:col-span-7">
                <Link href={`/bic/artikel/${leadArticle.slug}`} className="group block">
                  <div className="overflow-hidden rounded-3xl border border-forest-200/60 bg-white/60">
                    <ImageWithSkeleton
                      src={assetUrl(leadArticle.cover)}
                      alt={leadArticle.title}
                      aspectRatio="video"
                      className="transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                  </div>
                  <div className="mt-5 flex flex-wrap items-center gap-2 text-sm text-slate-500">
                    <span className="rounded-full bg-forest-100 px-3 py-1 text-xs font-semibold text-forest-700">
                      {leadArticle.origin === "berita" ? "Berita desa" : "KKN-PPM UGM"}
                    </span>
                    <span>{tanggal(leadArticle.date)}</span>
                  </div>
                  <h3 className="mt-2 font-display text-2xl leading-tight text-forest-900 transition-colors group-hover:text-clay-600 md:text-3xl">
                    {leadArticle.title}
                  </h3>
                  <p className="mt-2 max-w-2xl text-slate-600">{leadArticle.excerpt}</p>
                </Link>
              </Reveal>
            )}
            <div className="lg:col-span-5">
              <div className="divide-y divide-forest-200/70 border-y border-forest-200/70">
                {moreArticles.map((a, i) => (
                  <Reveal key={a.slug} delay={i * 80}>
                    <Link
                      href={`/bic/artikel/${a.slug}`}
                      className="group grid grid-cols-[6rem_1fr] items-center gap-4 py-5"
                    >
                      <ImageWithSkeleton
                        src={assetUrl(a.cover)}
                        alt={a.title}
                        aspectRatio="square"
                        className="rounded-2xl"
                      />
                      <div className="min-w-0">
                        <p className="text-xs text-slate-500">{tanggal(a.date)}</p>
                        <h3 className="mt-1 line-clamp-2 font-display text-lg leading-snug text-forest-900 transition-colors group-hover:text-clay-600">
                          {a.title}
                        </h3>
                      </div>
                    </Link>
                  </Reveal>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-forest-950 py-20 text-white md:py-28">
        <div className="mx-auto max-w-7xl px-6">
          <SectionHead
            tone="dark"
            eyebrow="Prestasi"
            title="Penghargaan yang tumbuh dari kerja bersama."
            body="Pencapaian yang memperkuat identitas Bantaragung sebagai desa wisata yang inovatif dan berkelanjutan."
          />
          <PrestasiSlider items={prestasi} />
        </div>
      </section>

      <section className="bg-white py-20 md:py-28">
        <div className="mx-auto max-w-7xl px-6">
          <div className="grid gap-8 lg:grid-cols-12">
            <Reveal className="lg:col-span-5">
              <div className="relative flex h-full flex-col overflow-hidden rounded-[2rem] bg-forest-900 p-8 text-white md:p-10">
                <img
                  src={assetUrl("/_brand/sprig-herbal.svg")}
                  alt=""
                  aria-hidden
                  className="pointer-events-none absolute -bottom-8 -right-10 w-64 opacity-20"
                />
                <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-gold-400">
                  Kampung Herbal Mertasela
                </p>
                <h2 className="mt-4 max-w-sm font-display text-3xl leading-tight text-white md:text-4xl">
                  Taman obat yang dirawat warga.
                </h2>
                <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/70 md:text-base">
                  Ragam tanaman obat dibudidayakan di Kampung Herbal Mertasela sebagai edukasi
                  kesehatan alami dan produk ekonomi kreatif desa.
                </p>
                <div className="mt-auto pt-8">
                  <Link
                    href="/b2h"
                    className="inline-flex items-center gap-2 rounded-full border border-white/25 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-forest-900"
                  >
                    Buka katalog herbal <ArrowRight className="h-4 w-4" aria-hidden />
                  </Link>
                </div>
              </div>
            </Reveal>
            <div className="lg:col-span-7">
              <div className="divide-y divide-forest-200/70 border-y border-forest-200/70">
                {herbalUnggulan.map((h, i) => (
                  <Reveal key={h.slug} delay={i * 70}>
                    <Link
                      href={`/b2h/katalog/${h.slug}`}
                      className="group flex items-center gap-5 py-5"
                    >
                      <ImageWithSkeleton
                        src={assetUrl(h.cover)}
                        alt={h.name}
                        aspectRatio="square"
                        className="h-20 w-20 shrink-0 rounded-full"
                      />
                      <div className="min-w-0 flex-1">
                        <h3 className="font-display text-xl leading-tight text-forest-900 transition-colors group-hover:text-clay-600">
                          {h.name}
                        </h3>
                        <p className="text-xs italic text-forest-500">{h.latin}</p>
                        <p className="mt-1 line-clamp-2 text-sm text-slate-600">{h.excerpt}</p>
                      </div>
                      <span
                        aria-hidden
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-forest-200 text-forest-600 transition-colors group-hover:border-clay-500 group-hover:bg-clay-500 group-hover:text-white"
                      >
                        <ArrowRight className="h-4 w-4" />
                      </span>
                    </Link>
                  </Reveal>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-sand-50 py-20 md:py-28">
        <div className="mx-auto max-w-7xl px-6">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-stretch">
            <div className="relative flex flex-col overflow-hidden rounded-[2rem] bg-forest-900 p-8 text-white md:p-10 lg:col-span-5">
              <img
                src={assetUrl("/_brand/kontur-bantaragung.svg")}
                alt=""
                aria-hidden
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-15"
              />
              <div className="relative flex h-full flex-col">
                <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-gold-400">
                  Peta Digital
                </p>
                <h2 className="mt-4 font-display text-3xl leading-tight text-white md:text-4xl">
                  Semua lokasi penting desa, dalam satu peta.
                </h2>
                <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/70 md:text-base">
                  {totalPeta} peta warga mencakup destinasi, kampung herbal, homestay, UMKM, hingga
                  titik rawan longsor.
                </p>
                <div className="mt-auto pt-8">
                  <Link
                    href="/bmc"
                    className="inline-flex items-center gap-2 rounded-full bg-clay-500 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-clay-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clay-400 focus-visible:ring-offset-2 focus-visible:ring-offset-forest-900"
                  >
                    Buka Peta Digital <ArrowRight className="h-4 w-4" aria-hidden />
                  </Link>
                </div>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
              {petaKategori.map((c, i) => (
                <Reveal key={c.id} delay={i * 50}>
                  <Link
                    href="/bmc"
                    className="group flex h-full flex-col rounded-2xl border border-forest-200/70 bg-white/80 p-5 transition-colors hover:border-forest-300 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-500"
                  >
                    <span className="flex items-center justify-between gap-3">
                      <span className="font-semibold text-forest-900">{c.name}</span>
                      <ArrowUpRight
                        className="h-4 w-4 shrink-0 text-forest-400 transition-colors group-hover:text-clay-600"
                        aria-hidden
                      />
                    </span>
                    <span className="mt-1 line-clamp-2 text-sm text-slate-600">{c.description}</span>
                    <span className="mt-3 text-xs font-semibold uppercase tracking-[0.16em] text-forest-500">
                      {c.maps.length} peta
                    </span>
                  </Link>
                </Reveal>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="relative overflow-hidden bg-forest-950 text-white">
        <img
          src={assetUrl("/_brand/kontur-bantaragung.svg")}
          alt=""
          aria-hidden
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-10"
        />
        <div className="relative mx-auto max-w-7xl px-6 py-20 text-center md:py-28">
          <p className="text-[0.68rem] font-semibold uppercase tracking-[0.24em] text-gold-400">
            Mulai dari sini
          </p>
          <h2 className="mt-4 font-display text-4xl leading-tight text-white md:text-6xl">
            Rencanakan kunjungan Anda.
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-white/75">
            Temukan pengalaman wisata, peta digital, hingga UMKM dan homestay warga dalam satu
            platform untuk seluruh potensi desa.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-4">
            <Link
              href="/bmc"
              className="inline-flex items-center rounded-full bg-clay-500 px-7 py-3.5 font-semibold text-white transition-colors hover:bg-clay-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clay-400 focus-visible:ring-offset-2 focus-visible:ring-offset-forest-950"
            >
              Peta Digital
            </Link>
            <Link
              href="/bdb"
              className="inline-flex items-center rounded-full border border-white/40 px-7 py-3.5 font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-forest-950"
            >
              UMKM &amp; Homestay
            </Link>
            <Link
              href="/kontak"
              className="inline-flex items-center rounded-full border border-white/40 px-7 py-3.5 font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-forest-950"
            >
              Hubungi Kami
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
