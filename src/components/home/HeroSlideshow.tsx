"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

const slides = [
  { src: "/media/hero/hero-01.webp", position: "center 52%" },
  { src: "/media/hero/hero-02.webp", position: "center 50%" },
  { src: "/media/hero/hero-03.webp", position: "center 52%" },
] as const;

const SLIDE_INTERVAL_MS = 8_000;

export function HeroSlideshow() {
  const [activeSlide, setActiveSlide] = useState(0);
  const [loadedSlides, setLoadedSlides] = useState<ReadonlySet<number>>(() => new Set([0]));
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotionPreference = () => setReducedMotion(motionPreference.matches);
    updateMotionPreference();
    motionPreference.addEventListener("change", updateMotionPreference);
    return () => motionPreference.removeEventListener("change", updateMotionPreference);
  }, []);

  useEffect(() => {
    if (reducedMotion || paused) return;

    let timer: number | undefined;
    const startTimer = () => {
      window.clearTimeout(timer);
      if (document.visibilityState === "visible") {
        const nextSlide = (activeSlide + 1) % slides.length;
        if (loadedSlides.has(nextSlide)) {
          timer = window.setTimeout(() => setActiveSlide(nextSlide), SLIDE_INTERVAL_MS);
        }
      }
    };

    startTimer();
    document.addEventListener("visibilitychange", startTimer);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", startTimer);
    };
  }, [activeSlide, loadedSlides, paused, reducedMotion]);

  useEffect(() => {
    if (reducedMotion) return;
    const nextSlide = (activeSlide + 1) % slides.length;
    if (loadedSlides.has(nextSlide)) return;
    const image = new window.Image();
    image.onload = () => setLoadedSlides((current) => new Set(current).add(nextSlide));
    image.src = slides[nextSlide].src;
    return () => { image.onload = null; };
  }, [activeSlide, loadedSlides, reducedMotion]);

  return (
    <>
      <div className="absolute inset-0" aria-hidden="true">
        {slides.map((slide, index) => loadedSlides.has(index) && (
          <Image
            key={slide.src}
            src={slide.src}
            alt=""
            fill
            unoptimized
            priority={index === 0}
            loading={index === 0 ? "eager" : "lazy"}
            sizes="100vw"
            style={{ objectPosition: slide.position }}
            className={`hero-slide object-cover${index === activeSlide ? " hero-slide-active" : ""}`}
          />
        ))}
        <div className="absolute inset-0 bg-gradient-to-r from-[var(--background-deep)]/80 via-[var(--background-deep)]/40 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-t from-[var(--background-deep)]/45 via-transparent to-[var(--background-deep)]/15" />
      </div>
      {!reducedMotion && (
        <button
          type="button"
          aria-label={paused ? "Resume hero slideshow" : "Pause hero slideshow"}
          aria-pressed={paused}
          onClick={() => setPaused((current) => !current)}
          className="absolute right-5 top-1/2 z-20 -translate-y-1/2 rounded border border-white/30 bg-[var(--background-deep)]/65 px-3 py-2 text-xs font-bold text-white/80 transition-colors hover:border-white/60 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
        >
          {paused ? "Resume photos" : "Pause photos"}
        </button>
      )}
    </>
  );
}
