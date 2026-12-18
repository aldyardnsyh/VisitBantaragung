import Link from "next/link";
import type { Metadata } from "next";
import {
    getAllArticles,
    getPageTags,
    getArticlesByOrigin,
    type Article,
    type ArticleOrigin,
} from "@/lib/content";
import { assetUrl } from "@/lib/asset";
import PageHeader from "@/app/components/layout/PageHeader";
import ImageWithSkeleton from "@/app/components/ui/ImageWithSkeleton";

interface ListPageProps {
    searchParams: Promise<{ origin?: string; page?: string }>;
}

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://visitbantaragung.com";
const PER_PAGE = 12;

const TABS: { key: ArticleOrigin | "all"; label: string }[] = [
    { key: "all", label: "Semua" },
    { key: "kkn", label: "KKN-PPM UGM" },
    { key: "berita", label: "Berita Desa" },
];

function parsePage(value: string | undefined, totalPages: number): number {
    const n = Number.parseInt(value ?? "", 10);
    if (!Number.isFinite(n) || n < 1) return 1;
    return Math.min(n, totalPages);
}

function pageHref(origin: ArticleOrigin | "all", page: number): string {
    const params = new URLSearchParams();
    if (origin !== "all") params.set("origin", origin);
    if (page > 1) params.set("page", String(page));
    const qs = params.toString();
    return qs ? `/bic/artikel?${qs}` : "/bic/artikel";
}

function pageWindow(current: number, total: number): (number | "ellipsis")[] {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    const pages = Array.from(new Set([1, total, current - 1, current, current + 1]))
        .filter((p) => p >= 1 && p <= total)
        .sort((a, b) => a - b);
    const out: (number | "ellipsis")[] = [];
    let prev = 0;
    for (const p of pages) {
        if (prev && p - prev > 1) out.push("ellipsis");
        out.push(p);
        prev = p;
    }
    return out;
}

function formatDate(date: string): string {
    const d = new Date(date);
    if (Number.isNaN(d.getTime())) return date;
    return new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
    }).format(d);
}

function ArticleCard({ article }: { article: Article }) {
    return (
        <Link href={`/bic/artikel/${article.slug}`} className="group block h-full">
            <article className="h-full flex flex-col rounded-2xl overflow-hidden bg-white/80 border border-forest-200/60 shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all duration-300">
                <div className="relative">
                    <ImageWithSkeleton
                        src={assetUrl(article.cover)}
                        alt={article.title}
                        className="aspect-[16/10] overflow-hidden group-hover:scale-105 transition-transform duration-300"
                    />
                    <span
                        className={`absolute top-3 left-3 rounded-full px-3 py-1 text-xs font-semibold ${
                            article.origin === "berita"
                                ? "bg-forest-100 text-forest-700"
                                : "bg-clay-100 text-clay-500"
                        }`}
                    >
                        {article.origin === "berita" ? "Berita Desa" : "KKN-PPM UGM"}
                    </span>
                </div>
                <div className="p-5 flex flex-col gap-2 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                        <span className="bg-sand-100 text-forest-700 border border-forest-200/60 rounded-full px-3 py-1 text-xs">
                            {article.category}
                        </span>
                        <span className="text-sm text-slate-500">
                            {formatDate(article.date)}
                            <span aria-hidden> · </span>
                            {article.author || "Admin"}
                        </span>
                    </div>
                    <h3 className="font-display text-xl leading-snug text-forest-900 line-clamp-2">
                        {article.title}
                    </h3>
                    <p className="text-sm text-slate-600 line-clamp-2 flex-1">{article.excerpt}</p>
                    <span className="inline-flex items-center gap-1 text-forest-600 text-sm font-medium transition-colors duration-200 group-hover:text-clay-600">
                        Baca Selengkapnya
                        <span aria-hidden className="transition-transform group-hover:translate-x-0.5">→</span>
                    </span>
                </div>
            </article>
        </Link>
    );
}

export async function generateMetadata({
    searchParams,
}: ListPageProps): Promise<Metadata> {
    const { origin, page: pageParam } = await searchParams;
    const isBerita = origin === "berita";
    const isKkn = origin === "kkn";
    const label = isBerita ? "Berita Desa" : isKkn ? "KKN-PPM UGM" : "Artikel";
    const pageNum = Number.parseInt(pageParam ?? "", 10);
    const pageQuery = Number.isFinite(pageNum) && pageNum > 1 ? `&page=${pageNum}` : "";
    return {
        title: `${label}${Number.isFinite(pageNum) && pageNum > 1 ? ` (Halaman ${pageNum})` : ""} | Pusat Informasi`,
        description:
            "Kumpulan artikel kegiatan, edukasi, dan publikasi program pengembangan masyarakat Desa Bantaragung.",
        alternates: {
            canonical: `${SITE_URL}/bic/artikel${
                isBerita || isKkn ? `?origin=${origin}${pageQuery}` : pageQuery ? `?page=${pageNum}` : ""
            }`,
        },
    };
}

export default async function ArtikelListPage({ searchParams }: ListPageProps) {
    const { origin, page: pageParam } = await searchParams;
    const selected: ArticleOrigin | "all" =
        origin === "kkn" || origin === "berita" ? origin : "all";
    const articles =
        selected === "all" ? getAllArticles() : getArticlesByOrigin(selected);

    const totalArticles = articles.length;
    const totalPages = Math.max(1, Math.ceil(totalArticles / PER_PAGE));
    const currentPage = parsePage(pageParam, totalPages);
    const startIndex = (currentPage - 1) * PER_PAGE;
    const pageArticles = articles.slice(startIndex, startIndex + PER_PAGE);
    const showingFrom = totalArticles === 0 ? 0 : startIndex + 1;
    const showingTo = Math.min(totalArticles, startIndex + PER_PAGE);

    const allCount = getAllArticles().length;
    const kknCount = getArticlesByOrigin("kkn").length;
    const beritaCount = getArticlesByOrigin("berita").length;
    const counts: Record<ArticleOrigin | "all", number> = {
        all: allCount,
        kkn: kknCount,
        berita: beritaCount,
    };

    return (
        <main className="min-h-screen">
            <PageHeader
                breadcrumb={[
                    { label: "Pusat Informasi", href: "/bic" },
                    { label: "Artikel" },
                ]}
                eyebrow="Publikasi Desa"
                title="Pusat Pengetahuan Bantaragung"
                subtitle="Dokumentasi kegiatan KKN, berita desa, edukasi, dan publikasi program Desa Bantaragung."
            />

            <section className="max-w-7xl mx-auto px-6 py-12 md:py-16 space-y-10">
                <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filter asal artikel">
                    {TABS.map((tab) => {
                        const active = selected === tab.key;
                        const href =
                            tab.key === "all"
                                ? "/bic/artikel"
                                : `/bic/artikel?origin=${tab.key}`;
                        return (
                            <Link
                                key={tab.key}
                                href={href}
                                role="tab"
                                aria-selected={active}
                                className={`rounded-full px-5 py-2 text-sm font-semibold transition ${
                                    active
                                        ? "bg-forest-800 text-white shadow-sm"
                                        : "bg-white/80 border border-forest-200/70 text-forest-700 hover:bg-forest-100"
                                }`}
                            >
                                {tab.label} ({counts[tab.key]})
                            </Link>
                        );
                    })}
                </div>

                {totalArticles > 0 ? (
                    <>
                        <p className="text-sm text-slate-500 -mt-4" aria-live="polite">
                            Menampilkan {showingFrom}–{showingTo} dari {totalArticles} artikel
                        </p>
                        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 items-stretch" data-stagger>
                            {pageArticles.map((article) => (
                                <ArticleCard key={article.slug} article={article} />
                            ))}
                        </div>
                        {totalPages > 1 && (
                            <nav
                                aria-label="Navigasi halaman artikel"
                                className="flex flex-wrap items-center justify-center gap-2 pt-2"
                            >
                                {currentPage > 1 ? (
                                    <Link
                                        href={pageHref(selected, currentPage - 1)}
                                        rel="prev"
                                        className="rounded-full border border-forest-200/70 bg-white/80 px-4 py-2 text-sm font-semibold text-forest-700 transition-colors hover:bg-forest-100"
                                    >
                                        Sebelumnya
                                    </Link>
                                ) : (
                                    <span
                                        aria-disabled="true"
                                        className="rounded-full border border-forest-200/40 px-4 py-2 text-sm font-semibold text-forest-300"
                                    >
                                        Sebelumnya
                                    </span>
                                )}
                                {pageWindow(currentPage, totalPages).map((p, idx) =>
                                    p === "ellipsis" ? (
                                        <span key={`ellipsis-${idx}`} className="px-1 text-slate-400" aria-hidden>
                                            …
                                        </span>
                                    ) : (
                                        <Link
                                            key={p}
                                            href={pageHref(selected, p)}
                                            aria-current={p === currentPage ? "page" : undefined}
                                            aria-label={`Halaman ${p}`}
                                            className={`inline-flex h-10 min-w-10 items-center justify-center rounded-full px-3 text-sm font-semibold transition-colors ${
                                                p === currentPage
                                                    ? "bg-forest-800 text-white shadow-sm"
                                                    : "border border-forest-200/70 bg-white/80 text-forest-700 hover:bg-forest-100"
                                            }`}
                                        >
                                            {p}
                                        </Link>
                                    )
                                )}
                                {currentPage < totalPages ? (
                                    <Link
                                        href={pageHref(selected, currentPage + 1)}
                                        rel="next"
                                        className="rounded-full border border-forest-200/70 bg-white/80 px-4 py-2 text-sm font-semibold text-forest-700 transition-colors hover:bg-forest-100"
                                    >
                                        Berikutnya
                                    </Link>
                                ) : (
                                    <span
                                        aria-disabled="true"
                                        className="rounded-full border border-forest-200/40 px-4 py-2 text-sm font-semibold text-forest-300"
                                    >
                                        Berikutnya
                                    </span>
                                )}
                            </nav>
                        )}
                    </>
                ) : (
                    <div className="rounded-2xl bg-white/80 border border-forest-200/70 p-12 text-center text-slate-600">
                        Belum ada artikel pada kategori ini.
                    </div>
                )}
            </section>

            {/* Tag cloud: pintu masuk ke seluruh halaman tag dari daftar utama,
                supaya crawler bisa menjangkau semua topik tanpa harus membaca
                tiap artikel satu per satu. */}
            {getPageTags().length > 0 && (
                <section className="max-w-7xl mx-auto px-6 pb-16">
                    <div className="rounded-2xl bg-white/60 border border-forest-200/60 p-6 md:p-8">
                        <h2 className="font-display font-bold text-forest-800 text-xl mb-1">
                            Jelajahi Topik
                        </h2>
                        <p className="text-sm text-slate-600 mb-4">
                            Kumpulan artikel berdasarkan topik yang paling sering muncul.
                        </p>
                        <div className="flex flex-wrap gap-2">
                            {getPageTags().slice(0, 60).map((t) => (
                                <Link
                                    key={t.slug}
                                    href={`/tag/${t.slug}`}
                                    className="rounded-full bg-forest-100 text-forest-700 px-3 py-1.5 text-sm hover:bg-forest-200 transition-colors"
                                >
                                    {t.slug.replace(/-/g, " ")}
                                    <span className="ml-1.5 text-xs text-forest-500">{t.count}</span>
                                </Link>
                            ))}
                        </div>
                    </div>
                </section>
            )}
        </main>
    );
}
