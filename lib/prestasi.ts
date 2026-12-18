import { getAllArticles, loadJSON } from "@/lib/content";

export interface PrestasiItem {
    year: string;
    title: string;
    desc: string;
    href: string;
    date: string;
    source: "berita" | "profil";
}

interface ProfileContent {
    prestasi?: string[];
}

/**
 * Satu sumber data untuk semua tampilan prestasi (beranda, /tentang, chatbot).
 *
 * Penghargaan terbaru diambil dari artikel berita yang sudah masuk lewat sync,
 * lalu digabung dengan riwayat di settings/profile.json. Dengan begitu section
 * prestasi ikut segar setiap ada artikel penghargaan baru, tanpa daftar
 * hardcoded yang harus diperbarui manual.
 */
const AWARD_RE = /\b(award|awards|penghargaan|juara|terbaik|adwi|anugerah|pesona)\b/i;

/**
 * Judul yang memuat kata penghargaan tetapi bukan pencapaian: kunjungan,
 * visitasi, undangan MC, profil tokoh, dan sejenisnya.
 */
const NON_AWARD_TITLE_RE =
    /(kunjungi|visitasi|sambut|tampilkan|kandidat|pejuang|tokoh|\bmc\b|sampurasun)/i;

/** Maksimal artikel penghargaan terbaru yang ditampilkan agar riwayat tetap terlihat. */
const MAX_ARTICLES = 6;

function yearOf(raw: string): string {
    return String(raw ?? "").match(/\b(19|20)\d{2}\b/)?.[0] ?? "";
}

function profileItems(): PrestasiItem[] {
    let prestasi: string[] = [];
    try {
        prestasi = loadJSON<ProfileContent>("settings/profile.json").prestasi ?? [];
    } catch {
        return [];
    }
    return prestasi
        .map((raw) => {
            const year = yearOf(raw);
            const [name, ...rest] = raw.split(/\s+kategori\s+/i);
            return {
                year,
                title: name
                    .replace(/\b(19|20)\d{2}\b/g, "")
                    .replace(/\s{2,}/g, " ")
                    .trim(),
                desc: rest.length ? `Kategori ${rest.join(" kategori ")}` : "",
                href: "/tentang",
                date: year ? `${year}-12-31` : "",
                source: "profil" as const,
            };
        })
        .filter((p) => p.year && p.title);
}

export function getPrestasiItems(limit?: number): PrestasiItem[] {
    const articles: PrestasiItem[] = getAllArticles()
        .filter(
            (a) =>
                a.origin === "berita" &&
                AWARD_RE.test(`${a.title} ${a.excerpt}`) &&
                !NON_AWARD_TITLE_RE.test(a.title)
        )
        .slice(0, MAX_ARTICLES)
        .map((a) => ({
            year: yearOf(a.date) || yearOf(a.title),
            title: a.title,
            desc: a.excerpt,
            href: `/bic/artikel/${a.slug}`,
            date: a.date,
            source: "berita" as const,
        }));

    const merged = [...articles, ...profileItems()].sort((a, b) =>
        (b.date || "").localeCompare(a.date || "")
    );
    return typeof limit === "number" ? merged.slice(0, limit) : merged;
}
