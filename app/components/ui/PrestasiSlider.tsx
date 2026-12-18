"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";

export interface PrestasiSlide {
    year: string;
    title: string;
    desc: string;
    href: string;
    date: string;
    source: "berita" | "profil";
}

const AUTOPLAY_MS = 6500;

const CONTROL_CLASS =
    "inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/20 text-white/80 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-400";

const TONE_CLASS: Record<"gold" | "clay" | "forest", string> = {
    gold: "border-gold-400/50 bg-gold-400/15 text-gold-200",
    clay: "border-clay-400/50 bg-clay-500/15 text-clay-200",
    forest: "border-forest-300/40 bg-forest-300/10 text-forest-100",
};

/** Judul panjang dari berita dipangkas supaya frasa penghargaannya yang menonjol. */
function shortTitle(title: string): string {
    const cleaned = title
        .replace(/^(Desa Wisata\s+)?(Bantaragung|Bantar Agung)\s+/i, "")
        .replace(/\s+(19|20)\d{2}\s*$/i, "")
        .trim();
    return cleaned || title;
}

function badgeFor(p: PrestasiSlide): { label: string; tone: "gold" | "clay" | "forest" } {
    if (/\b(terbaik\s*1|peringkat\s*1|juara\s*1)\b/i.test(p.title)) {
        return { label: "Juara 1", tone: "gold" };
    }
    if (/\bterbaik\b/i.test(p.title)) {
        return { label: "Terbaik", tone: "gold" };
    }
    if (/\b15 besar\b/i.test(p.title)) {
        return { label: "15 Besar", tone: "clay" };
    }
    const kategori = p.desc.match(/^Kategori\s+(.+)$/i);
    if (kategori) {
        return { label: kategori[1], tone: "clay" };
    }
    return { label: "Penghargaan", tone: "forest" };
}

export default function PrestasiSlider({ items }: { items: PrestasiSlide[] }) {
    const listRef = useRef<HTMLOListElement>(null);
    const rowRefs = useRef<(HTMLButtonElement | null)[]>([]);
    const [active, setActive] = useState(0);
    const [hold, setHold] = useState(false);
    const [paused, setPaused] = useState(false);
    const [reduced, setReduced] = useState(false);
    const [listAtEnd, setListAtEnd] = useState(true);

    const syncListEnd = useCallback(() => {
        const list = listRef.current;
        if (!list) return;
        setListAtEnd(list.scrollHeight <= list.clientHeight + 4 || list.scrollTop + list.clientHeight >= list.scrollHeight - 8);
    }, []);

    useEffect(() => {
        const raf = window.requestAnimationFrame(syncListEnd);
        window.addEventListener("resize", syncListEnd);
        return () => {
            window.cancelAnimationFrame(raf);
            window.removeEventListener("resize", syncListEnd);
        };
    }, [syncListEnd]);

    useEffect(() => {
        const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
        const update = () => setReduced(mq.matches);
        update();
        mq.addEventListener("change", update);
        return () => mq.removeEventListener("change", update);
    }, []);

    const count = items.length;
    const safeActive = Math.min(active, Math.max(0, count - 1));

    const goTo = useCallback(
        (next: number) => {
            if (count <= 0) return;
            setActive(((next % count) + count) % count);
        },
        [count]
    );

    useEffect(() => {
        if (hold || paused || reduced || count <= 1) return;
        const id = window.setInterval(() => goTo(active + 1), AUTOPLAY_MS);
        return () => window.clearInterval(id);
    }, [active, count, goTo, hold, paused, reduced]);

    /** Di layar lebar daftar bisa digulir; jaga baris aktif tetap terlihat. */
    useEffect(() => {
        const list = listRef.current;
        const row = rowRefs.current[safeActive];
        if (!list || !row) return;
        if (list.scrollHeight <= list.clientHeight + 4) return;
        const rowTop = row.offsetTop;
        const rowBottom = rowTop + row.offsetHeight;
        const viewTop = list.scrollTop;
        const viewBottom = viewTop + list.clientHeight;
        if (rowTop < viewTop || rowBottom > viewBottom) {
            list.scrollTo({
                top: Math.max(0, rowTop - (list.clientHeight - row.offsetHeight) / 2),
                behavior: reduced ? "auto" : "smooth",
            });
        }
    }, [safeActive, reduced, syncListEnd]);

    if (!count) {
        return <p className="mt-10 text-white/70">Belum ada data penghargaan.</p>;
    }

    const current = items[safeActive];
    const badge = badgeFor(current);
    const title = shortTitle(current.title);
    const playing = !paused && !hold && !reduced && count > 1;

    return (
        <div
            className="mt-12"
            role="region"
            aria-roledescription="carousel"
            aria-label="Penghargaan desa"
            onPointerEnter={() => setHold(true)}
            onPointerLeave={() => setHold(false)}
            onFocus={() => setHold(true)}
            onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHold(false);
            }}
        >
            <div className="grid gap-6 lg:grid-cols-12 lg:gap-8">
                <div className="relative lg:col-span-7">
                    <article
                        key={safeActive}
                        aria-roledescription="slide"
                        aria-label={`${safeActive + 1} dari ${count}`}
                        aria-live={playing ? "off" : "polite"}
                        className="animate-rise relative flex min-h-[25rem] flex-col overflow-hidden rounded-[2rem] border border-white/10 bg-white/[0.04] p-7 md:p-10 lg:min-h-[27rem]"
                    >
                        <svg
                            aria-hidden
                            viewBox="0 0 120 120"
                            className="pointer-events-none absolute -right-2 -top-2 h-32 w-32 text-gold-400/40"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.2"
                            strokeLinecap="round"
                        >
                            <path
                                className="vb-draw"
                                style={{ "--vb-dash": 220 } as CSSProperties}
                                strokeDasharray="220"
                                d="M118 2 H72 C56 2 48 12 48 26 M118 2 V48 C118 64 108 72 94 72"
                            />
                            <path
                                className="vb-draw"
                                style={{ "--vb-dash": 160, animationDelay: "150ms" } as CSSProperties}
                                strokeDasharray="160"
                                opacity="0.6"
                                d="M118 14 H80 C68 14 60 22 60 34 M118 14 V52 C118 64 110 72 98 72"
                            />
                        </svg>
                        <span
                            aria-hidden
                            className="pointer-events-none absolute -bottom-6 right-3 select-none font-display text-[8rem] leading-none text-white/[0.05] md:text-[11rem]"
                        >
                            {current.year || "•"}
                        </span>

                        <div className="relative flex flex-wrap items-center gap-3">
                            <span
                                className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold ${TONE_CLASS[badge.tone]}`}
                            >
                                <svg
                                    aria-hidden
                                    viewBox="0 0 16 16"
                                    className="h-3.5 w-3.5"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="1.4"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                >
                                    <circle cx="8" cy="6" r="3.2" />
                                    <path d="M5.6 8.8 4.8 14l3.2-1.8L11.2 14l-.8-5.2" />
                                </svg>
                                {badge.label}
                            </span>
                            <span className="text-xs font-medium uppercase tracking-[0.18em] text-white/45">
                                {current.source === "berita" ? "Liputan berita" : "Arsip prestasi"}
                            </span>
                            <span className="ml-auto font-display text-sm italic text-white/50">
                                {String(safeActive + 1).padStart(2, "0")} / {String(count).padStart(2, "0")}
                            </span>
                        </div>

                        <p className="relative mt-7 font-display text-6xl leading-none text-gold-400 md:text-7xl">
                            {current.year || "—"}
                        </p>
                        <h3 className="relative mt-4 max-w-2xl text-balance font-display text-2xl leading-tight text-white md:text-4xl">
                            {title}
                        </h3>
                        {current.desc ? (
                            <p className="relative mt-4 line-clamp-3 max-w-xl text-sm leading-relaxed text-white/70 md:text-base">
                                {current.desc}
                            </p>
                        ) : null}

                        <div className="relative mt-auto flex flex-wrap items-center justify-between gap-4 pt-8">
                            <Link
                                href={current.href}
                                className="group inline-flex items-center gap-2 rounded-sm text-sm font-semibold text-gold-200 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-400 focus-visible:ring-offset-2 focus-visible:ring-offset-forest-950"
                            >
                                {current.source === "berita" ? "Baca berita lengkap" : "Lihat profil desa"}
                                <svg
                                    aria-hidden
                                    viewBox="0 0 16 16"
                                    className="h-4 w-4 transition-transform group-hover:translate-x-1"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="1.6"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                >
                                    <path d="M3 8h10M9 4l4 4-4 4" />
                                </svg>
                            </Link>
                            {count > 1 ? (
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => goTo(safeActive - 1)}
                                        aria-label="Penghargaan sebelumnya"
                                        className={CONTROL_CLASS}
                                    >
                                        <svg
                                            aria-hidden
                                            viewBox="0 0 20 20"
                                            className="h-4 w-4 fill-none stroke-current stroke-2"
                                        >
                                            <path d="M12.5 4 6.5 10l6 6" strokeLinecap="round" strokeLinejoin="round" />
                                        </svg>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setPaused((v) => !v)}
                                        aria-label={paused ? "Jalankan slider otomatis" : "Jeda slider otomatis"}
                                        className={`${CONTROL_CLASS} w-auto px-4 text-xs font-semibold`}
                                    >
                                        {paused ? "Putar" : "Jeda"}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => goTo(safeActive + 1)}
                                        aria-label="Penghargaan berikutnya"
                                        className={CONTROL_CLASS}
                                    >
                                        <svg
                                            aria-hidden
                                            viewBox="0 0 20 20"
                                            className="h-4 w-4 fill-none stroke-current stroke-2"
                                        >
                                            <path d="m7.5 4 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                                        </svg>
                                    </button>
                                </div>
                            ) : null}
                        </div>

                        {count > 1 && !reduced ? (
                            <span aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 bg-white/10">
                                <span
                                    key={`${safeActive}-${paused}-${hold}`}
                                    className="animate-progress block h-full w-full bg-gold-400"
                                    style={{
                                        animationDuration: `${AUTOPLAY_MS}ms`,
                                        animationPlayState: playing ? "running" : "paused",
                                    }}
                                />
                            </span>
                        ) : null}
                    </article>
                </div>

                <div className="lg:col-span-5">
                    <ol
                        ref={listRef}
                        onScroll={syncListEnd}
                        className={`relative grid grid-cols-2 gap-2 sm:grid-cols-3 lg:max-h-[27rem] lg:grid-cols-1 lg:gap-1.5 lg:overflow-y-auto lg:pr-2 lg:[scrollbar-width:thin] lg:[scrollbar-color:rgba(212,163,115,0.4)_transparent] ${
                            listAtEnd ? "" : "lg:[mask-image:linear-gradient(to_bottom,#000_88%,transparent)]"
                        }`}
                    >
                        {items.map((p, i) => {
                            const isActive = i === safeActive;
                            return (
                                <li key={`${p.source}-${p.year}-${p.title}`}>
                                    <button
                                        ref={(el) => {
                                            rowRefs.current[i] = el;
                                        }}
                                        type="button"
                                        onClick={() => setActive(i)}
                                        aria-label={`Tampilkan penghargaan ${i + 1}: ${shortTitle(p.title)}`}
                                        aria-current={isActive ? "true" : undefined}
                                        className={`group flex h-full w-full items-start gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-400 ${
                                            isActive
                                                ? "border-gold-400/50 bg-white/10"
                                                : "border-white/[0.06] bg-white/[0.03] hover:border-white/15 hover:bg-white/[0.06]"
                                        }`}
                                    >
                                        <span
                                            className={`mt-0.5 w-9 shrink-0 font-display text-sm leading-5 ${
                                                isActive ? "text-gold-400" : "text-white/40"
                                            }`}
                                        >
                                            {p.year || "—"}
                                        </span>
                                        <span
                                            className={`min-w-0 flex-1 text-sm leading-snug ${
                                                isActive
                                                    ? "font-medium text-white"
                                                    : "text-white/65 group-hover:text-white/85"
                                            }`}
                                        >
                                            <span className="line-clamp-2">{shortTitle(p.title)}</span>
                                        </span>
                                        <svg
                                            aria-hidden
                                            viewBox="0 0 16 16"
                                            className={`mt-1 h-3.5 w-3.5 shrink-0 transition-all duration-300 ${
                                                isActive
                                                    ? "translate-x-0 text-gold-400 opacity-100"
                                                    : "-translate-x-1 text-white/50 opacity-0 group-hover:translate-x-0 group-hover:opacity-100"
                                            }`}
                                            fill="none"
                                            stroke="currentColor"
                                            strokeWidth="1.6"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                        >
                                            <path d="M3 8h10M9 4l4 4-4 4" />
                                        </svg>
                                    </button>
                                </li>
                            );
                        })}
                    </ol>
                </div>
            </div>
        </div>
    );
}
