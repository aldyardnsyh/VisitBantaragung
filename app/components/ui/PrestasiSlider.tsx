"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

export interface PrestasiSlide {
    year: string;
    title: string;
    desc: string;
    href: string;
    date: string;
    source: "berita" | "profil";
}

const AUTOPLAY_MS = 6000;

const CONTROL_CLASS =
    "inline-flex h-11 min-w-11 items-center justify-center rounded-full border border-white/20 text-white/80 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-400";

export default function PrestasiSlider({ items }: { items: PrestasiSlide[] }) {
    const trackRef = useRef<HTMLDivElement>(null);
    const scrollTimer = useRef<number | null>(null);
    const [index, setIndex] = useState(0);
    const [visible, setVisible] = useState(1);
    const [hold, setHold] = useState(false);
    const [paused, setPaused] = useState(false);
    const [reduced, setReduced] = useState(false);

    useEffect(() => {
        const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
        const update = () => setReduced(mq.matches);
        update();
        mq.addEventListener("change", update);
        return () => mq.removeEventListener("change", update);
    }, []);

    useEffect(() => {
        const update = () => {
            const w = window.innerWidth;
            setVisible(w >= 1024 ? 4 : w >= 768 ? 2 : 1);
        };
        update();
        window.addEventListener("resize", update);
        return () => window.removeEventListener("resize", update);
    }, []);

    const maxIndex = Math.max(0, items.length - visible);
    const active = Math.min(index, maxIndex);

    const goTo = useCallback(
        (next: number, smooth = true) => {
            const track = trackRef.current;
            if (!track) return;
            const child = track.children[next] as HTMLElement | undefined;
            if (!child) return;
            const left =
                child.getBoundingClientRect().left -
                track.getBoundingClientRect().left +
                track.scrollLeft;
            track.scrollTo({
                left,
                behavior: smooth && !reduced ? "smooth" : "auto",
            });
        },
        [reduced]
    );

    const select = useCallback(
        (next: number) => {
            const clamped = Math.min(Math.max(next, 0), maxIndex);
            setIndex(clamped);
            goTo(clamped);
        },
        [goTo, maxIndex]
    );

    useEffect(() => {
        if (paused || hold || reduced || items.length <= visible) return;
        const id = window.setInterval(() => {
            select(active >= maxIndex ? 0 : active + 1);
        }, AUTOPLAY_MS);
        return () => window.clearInterval(id);
    }, [active, hold, items.length, maxIndex, paused, reduced, select, visible]);

    useEffect(
        () => () => {
            if (scrollTimer.current) window.clearTimeout(scrollTimer.current);
        },
        []
    );

    const onScroll = () => {
        if (scrollTimer.current) window.clearTimeout(scrollTimer.current);
        scrollTimer.current = window.setTimeout(() => {
            const track = trackRef.current;
            if (!track) return;
            const children = Array.from(track.children) as HTMLElement[];
            const left = track.scrollLeft;
            let best = 0;
            let bestDistance = Number.POSITIVE_INFINITY;
            children.forEach((child, i) => {
                const offset =
                    child.getBoundingClientRect().left -
                    track.getBoundingClientRect().left +
                    left;
                const distance = Math.abs(offset - left);
                if (distance < bestDistance) {
                    bestDistance = distance;
                    best = i;
                }
            });
            setIndex(Math.min(best, maxIndex));
        }, 150);
    };

    if (!items.length) {
        return <p className="text-white/70">Belum ada data penghargaan.</p>;
    }

    return (
        <div
            className="mt-10"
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
            <div
                ref={trackRef}
                data-prestasi-track
                onScroll={onScroll}
                className="flex items-stretch gap-6 overflow-x-auto snap-x snap-mandatory pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
                {items.map((p, i) => (
                    <article
                        key={`${p.source}-${p.year}-${p.title}`}
                        role="group"
                        aria-roledescription="slide"
                        aria-label={`${i + 1} dari ${items.length}`}
                        className="shrink-0 snap-start basis-full md:basis-[calc(50%-0.75rem)] lg:basis-[calc(25%-1.125rem)]"
                    >
                        <Link
                            href={p.href}
                            className="group flex h-full flex-col rounded-2xl border border-white/10 bg-white/5 p-8 text-center transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-400 focus-visible:ring-offset-2 focus-visible:ring-offset-forest-950"
                        >
                            <span className="mx-auto mb-4 inline-flex h-16 w-16 items-center justify-center rounded-full bg-gold-400 text-xl font-bold text-forest-950">
                                {p.year || "•"}
                            </span>
                            <h3 className="mb-2 line-clamp-3 text-lg font-bold text-white">
                                {p.title}
                            </h3>
                            {p.desc ? (
                                <p className="line-clamp-3 text-sm text-white/70">{p.desc}</p>
                            ) : null}
                            <span className="mt-auto pt-4 text-sm font-medium text-gold-400 transition-colors group-hover:text-white">
                                {p.source === "berita" ? "Baca berita lengkap" : "Lihat profil desa"}
                            </span>
                        </Link>
                    </article>
                ))}
            </div>

            {items.length > visible ? (
                <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-1" role="group" aria-label="Pilih penghargaan">
                        {Array.from({ length: maxIndex + 1 }, (_, i) => (
                            <button
                                key={i}
                                type="button"
                                onClick={() => select(i)}
                                aria-label={`Ke penghargaan ${i + 1}`}
                                aria-current={i === active ? "true" : undefined}
                                className="flex h-11 w-6 items-center justify-center rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-400"
                            >
                                <span
                                    className={`h-2.5 rounded-full transition-all ${
                                        i === active ? "w-6 bg-gold-400" : "w-2.5 bg-white/30"
                                    }`}
                                />
                            </button>
                        ))}
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => select(active <= 0 ? maxIndex : active - 1)}
                            aria-label="Penghargaan sebelumnya"
                            className={CONTROL_CLASS}
                        >
                            <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4 fill-none stroke-current stroke-2">
                                <path d="M12.5 4 6.5 10l6 6" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                        </button>
                        <button
                            type="button"
                            onClick={() => setPaused((v) => !v)}
                            aria-label={paused ? "Jalankan slider otomatis" : "Jeda slider otomatis"}
                            className={`${CONTROL_CLASS} px-4 text-sm font-medium`}
                        >
                            {paused ? "Putar" : "Jeda"}
                        </button>
                        <button
                            type="button"
                            onClick={() => select(active >= maxIndex ? 0 : active + 1)}
                            aria-label="Penghargaan berikutnya"
                            className={CONTROL_CLASS}
                        >
                            <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4 fill-none stroke-current stroke-2">
                                <path d="m7.5 4 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                        </button>
                    </div>
                </div>
            ) : null}
        </div>
    );
}
