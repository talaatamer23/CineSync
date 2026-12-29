interface FeaturedSource {
  name: string;
  url: string;
  description: string;
  embedUrl?: string;
}

const featuredSources: Record<string, FeaturedSource> = {
  youtube: {
    name: "YouTube",
    url: "https://www.youtube.com/watch?v=4zYfO0Zlg_I",
    description: "Try the previously tested YouTube player example.",
  },
  shuttletv: {
    name: "ShuttleTV",
    url: "https://shuttletv.pk/watch/1003596",
    embedUrl: "https://cinesrc.st/embed/movie/1003596?back=close&subtitles=auto&subtitlelang=English&color=%23a78bfa",
    description: "A tested ShuttleTV watch page using its advertised CineSrc player.",
  },
} as const;

export function getFeaturedSource(id: string) {
  return Object.prototype.hasOwnProperty.call(featuredSources, id)
    ? featuredSources[id]
    : null;
}
