import Image from "next/image";

// Branded fallback artwork per category, used until a thumbnail is uploaded.
const FALLBACK: Record<string, { from: string; to: string; label: string }> = {
  education: { from: "#0f3b66", to: "#1aa3c9", label: "EDUCATION" },
  "wealth-management": { from: "#1a1408", to: "#7a5a1c", label: "WEALTH" },
  "community-development": { from: "#2b1a12", to: "#8a5a3b", label: "COMMUNITY" },
  "property-solutions": { from: "#0b1a33", to: "#3b5e8c", label: "PROPERTY" },
};

interface VideoThumbProps {
  src?: string;
  alt: string;
  category: string;
  sizes: string;
  priority?: boolean;
}

export function VideoThumb({ src, alt, category, sizes, priority }: VideoThumbProps) {
  if (src) {
    return (
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        priority={priority}
        // Thumbnails are served by the API server; skip Next's optimizer (it blocks localhost sources).
        unoptimized={src.startsWith("http")}
        className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
      />
    );
  }
  const f = FALLBACK[category] ?? {
    from: "#0b1a33",
    to: "#2c4673",
    label: category.split("-")[0]?.toUpperCase() ?? "",
  };
  return (
    <div
      role="img"
      aria-label={alt}
      className="absolute inset-0 overflow-hidden"
      style={{ backgroundImage: `linear-gradient(135deg, ${f.from}, ${f.to})` }}
    >
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_20%,rgba(255,255,255,0.18),transparent_55%)]" />
      <span className="absolute bottom-3 left-4 text-2xl font-bold tracking-tight text-white/15 sm:text-3xl">
        {f.label}
      </span>
    </div>
  );
}
