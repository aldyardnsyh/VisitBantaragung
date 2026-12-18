"use client";

import { useCallback, useState, type CSSProperties } from "react";

interface ImageWithSkeletonProps {
    src: string;
    alt: string;
    className?: string;
    imgClassName?: string;
    imgStyle?: CSSProperties;
    aspectRatio?: "square" | "video" | "portrait" | "poster" | "auto";
    priority?: boolean;
}

const ASPECT_CLASSES = {
    square: "aspect-square",
    video: "aspect-video",
    portrait: "aspect-[3/4]",
    poster: "aspect-[4/5]",
    auto: "",
};

export default function ImageWithSkeleton({
    src,
    alt,
    className = "",
    imgClassName = "",
    imgStyle,
    aspectRatio = "auto",
    priority = false,
}: ImageWithSkeletonProps) {
    const [hasError, setHasError] = useState(false);
    const handleError = useCallback(() => setHasError(true), []);

    const positioned = /(^|\s)(absolute|fixed|sticky)(\s|$)/.test(className);
    const aspectClass = ASPECT_CLASSES[aspectRatio];

    return (
        <div
            className={`${positioned ? "" : "relative"} isolate overflow-hidden ${aspectClass} ${className}`}
        >
            {!hasError ? (
                <>
                    <div
                        aria-hidden
                        className="pointer-events-none absolute inset-0 animate-shimmer bg-gradient-to-r from-slate-200 via-slate-100 to-slate-200"
                        style={{ backgroundSize: "200% 100%" }}
                    />
                    <img
                        src={src}
                        alt={alt}
                        loading={priority ? "eager" : "lazy"}
                        fetchPriority={priority ? "high" : "auto"}
                        decoding="async"
                        onError={handleError}
                        style={imgStyle}
                        className={`relative z-10 h-full w-full object-cover ${imgClassName}`}
                    />
                </>
            ) : (
                <div className="absolute inset-0 flex items-center justify-center bg-slate-100" role="img" aria-label={alt}>
                    <div className="text-center text-slate-400">
                        <svg
                            className="w-12 h-12 mx-auto mb-2"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                            aria-hidden
                        >
                            <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                            />
                        </svg>
                        <p className="text-sm">Gambar tidak dapat dimuat</p>
                    </div>
                </div>
            )}
        </div>
    );
}
