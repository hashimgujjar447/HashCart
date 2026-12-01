'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Star,
  Sparkles,
  Zap,
} from 'lucide-react';

interface Slide {
  id: number;
  badge: string;
  badgeIcon: 'sparkle' | 'zap' | 'star';
  titleLine1: string;
  titleLine2: string;
  description: string;
  pricePrefix: string;
  priceValue: string;
  priceSuffix: string;
  primaryButtonText: string;
  primaryButtonLink: string;
  secondaryButtonText: string;
  secondaryButtonLink: string;
  imageSrc: string;
  imageAlt: string;
  floatingBadgeText: string;
  floatingBadgeRating: string;
  bgGradient: string;
  accentTextColor: string;
  accentBadgeBg: string;
  accentBadgeBorder: string;
}

const slides: Slide[] = [
  {
    id: 1,
    badge: 'Curated 2025 Collection',
    badgeIcon: 'sparkle',
    titleLine1: 'Next-Generation',
    titleLine2: 'Smart Wearables',
    description:
      'Ultra-retina AMOLED display with all-day biometric health & sports tracking.',
    pricePrefix: 'Special launch pricing from ',
    priceValue: '$39.99',
    priceSuffix: ' · Verified merchant warranty',
    primaryButtonText: 'Shop Wearables',
    primaryButtonLink: '/products',
    secondaryButtonText: 'View Flash Deals',
    secondaryButtonLink: '/offers',
    imageSrc: '/hero/smartwatch.png',
    imageAlt: 'Premium Smartwatch 2025',
    floatingBadgeText: 'Top Selling Gadget',
    floatingBadgeRating: '4.9',
    bgGradient: 'from-[#0B132B] via-[#1C2541] to-[#0B132B]',
    accentTextColor: '#38BDF8',
    accentBadgeBg: 'bg-sky-400/10',
    accentBadgeBorder: 'border-sky-400/25 text-sky-300',
  },
  {
    id: 2,
    badge: 'Limited-Time Promotion',
    badgeIcon: 'zap',
    titleLine1: 'Dual Sport Pro',
    titleLine2: 'Connected Series',
    description:
      'Engineered for endurance with aerospace titanium frame and 14-day battery life.',
    pricePrefix: 'Save up to ',
    priceValue: '25% OFF',
    priceSuffix: ' on multi-item orders',
    primaryButtonText: 'Explore Collection',
    primaryButtonLink: '/products',
    secondaryButtonText: 'Browse Shops',
    secondaryButtonLink: '/shops',
    imageSrc: '/hero/watch-pair.png',
    imageAlt: 'Dual Series Smartwatches',
    floatingBadgeText: 'Verified Store Pick',
    floatingBadgeRating: '4.8',
    bgGradient: 'from-[#0F172A] via-[#1E293B] to-[#0F172A]',
    accentTextColor: '#34D399',
    accentBadgeBg: 'bg-emerald-400/10',
    accentBadgeBorder: 'border-emerald-400/25 text-emerald-300',
  },
];

const Hero = () => {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const trackRef = useRef<HTMLDivElement>(null);
  const currentSlideRef = useRef(0);
  const didDragRef = useRef(false);

  const scrollToSlide = useCallback((index: number) => {
    const safeIndex = ((index % slides.length) + slides.length) % slides.length;
    currentSlideRef.current = safeIndex;
    setCurrentSlide(safeIndex);

    const track = trackRef.current;
    if (track) {
      track.scrollTo({
        left: safeIndex * track.clientWidth,
        behavior: 'smooth',
      });
    }
  }, []);

  useEffect(() => {
    if (isHovered || isDragging) return;
    const timer = setInterval(() => {
      scrollToSlide((currentSlideRef.current + 1) % slides.length);
    }, 6500);
    return () => clearInterval(timer);
  }, [isHovered, isDragging, scrollToSlide]);

  const handleScroll = () => {
    const track = trackRef.current;
    if (!track || track.clientWidth === 0) return;
    const index = Math.min(
      slides.length - 1,
      Math.max(0, Math.round(track.scrollLeft / track.clientWidth)),
    );
    if (index !== currentSlideRef.current) {
      currentSlideRef.current = index;
      setCurrentSlide(index);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    const track = trackRef.current;
    if (!track) return;

    const startX = e.clientX;
    const startScrollLeft = track.scrollLeft;
    didDragRef.current = false;
    setIsDragging(true);

    const onPointerMove = (moveEvent: PointerEvent) => {
      const dx = moveEvent.clientX - startX;
      if (Math.abs(dx) > 6) {
        didDragRef.current = true;
        track.style.scrollBehavior = 'auto';
        track.style.scrollSnapType = 'none';
        track.scrollLeft = startScrollLeft - dx;
      }
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', cleanup);
      window.removeEventListener('pointercancel', cleanup);
      track.style.scrollBehavior = '';
      track.style.scrollSnapType = '';
      setIsDragging(false);

      if (didDragRef.current && track.clientWidth > 0) {
        const nearest = Math.min(
          slides.length - 1,
          Math.max(0, Math.round(track.scrollLeft / track.clientWidth)),
        );
        scrollToSlide(nearest);
        setTimeout(() => {
          didDragRef.current = false;
        }, 0);
      } else {
        didDragRef.current = false;
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', cleanup);
    window.addEventListener('pointercancel', cleanup);
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (didDragRef.current) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  return (
    <section className="w-full font-poppins pt-2 sm:pt-4 pb-4 sm:pb-8">
      <div className="w-[92%] sm:w-[88%] max-w-7xl mx-auto">
        <div
          className="relative w-full rounded-2xl sm:rounded-3xl overflow-hidden shadow-xl border border-white/10 group"
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
        >
          {/* Horizontally Scrollable / Swipeable Banner Track */}
          <div
            ref={trackRef}
            onScroll={handleScroll}
            onPointerDown={handlePointerDown}
            onClickCapture={handleClickCapture}
            className="flex w-full overflow-x-auto snap-x snap-mandatory scroll-smooth select-none cursor-grab active:cursor-grabbing [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
          >
            {slides.map((slide) => (
              <div
                key={slide.id}
                style={{ scrollSnapStop: 'always' }}
                className={`relative w-full shrink-0 snap-start overflow-hidden bg-gradient-to-br ${slide.bgGradient} min-h-[260px] sm:min-h-[420px] md:min-h-[480px] flex items-center`}
              >
                {/* Subtle Ambient Studio Lighting */}
                <div className="absolute right-0 top-1/2 -translate-y-1/2 w-[260px] sm:w-[480px] h-[260px] sm:h-[480px] bg-white/[0.04] rounded-full blur-3xl pointer-events-none" />
                <div className="absolute left-1/3 -bottom-16 w-80 h-80 bg-blue-500/[0.05] rounded-full blur-3xl pointer-events-none" />

                {/* Banner Inner Content */}
                <div className="relative z-10 w-full px-4 sm:px-10 md:px-14 lg:px-16 pt-5 pb-12 sm:py-12 flex flex-col md:flex-row items-center justify-between gap-4 sm:gap-8 md:gap-10">
                  {/* Left Content Column */}
                  <div className="w-full md:w-1/2 text-left space-y-2.5 sm:space-y-4">
                    {/* Pill Badge */}
                    <div
                      className={`inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full text-[11px] sm:text-xs font-semibold backdrop-blur-md border ${slide.accentBadgeBg} ${slide.accentBadgeBorder}`}
                    >
                      {slide.badgeIcon === 'sparkle' ? (
                        <Sparkles size={12} />
                      ) : (
                        <Zap size={12} />
                      )}
                      <span>{slide.badge}</span>
                    </div>

                    {/* Title */}
                    <h1 className="text-[20px] sm:text-3xl md:text-4xl lg:text-[46px] font-extrabold text-white tracking-tight leading-[1.15]">
                      <span className="block">{slide.titleLine1}</span>
                      <span className="block text-slate-200 mt-0.5 sm:mt-1">
                        {slide.titleLine2}
                      </span>
                    </h1>

                    {/* Compact Mobile Image Below Main Heading */}
                    <div className="md:hidden py-1 flex items-center justify-center">
                      <img
                        src={slide.imageSrc}
                        alt={slide.imageAlt}
                        className="h-32 w-32 sm:h-40  object-contain drop-shadow-[0_14px_24px_rgba(0,0,0,0.45)] select-none pointer-events-none"
                        draggable={false}
                      />
                    </div>

                    {/* Description */}
                    <p className="text-xs sm:text-sm text-slate-300 max-w-md line-clamp-2">
                      {slide.description}
                    </p>

                    {/* Price Callout */}
                    <div className="pt-0.5 text-xs sm:text-sm text-slate-300 flex items-center flex-wrap gap-1">
                      <span>{slide.pricePrefix}</span>
                      <span
                        style={{ color: slide.accentTextColor }}
                        className="font-extrabold text-sm sm:text-base"
                      >
                        {slide.priceValue}
                      </span>
                      <span className="text-slate-400">
                        {slide.priceSuffix}
                      </span>
                    </div>

                    {/* Actions */}
                    <div className="pt-1.5 sm:pt-4 flex items-center gap-2 sm:gap-3.5 w-full max-w-md">
                      <Link
                        href={slide.primaryButtonLink}
                        draggable={false}
                        className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-6 py-2 sm:py-3 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-bold text-[11px] sm:text-sm transition-all shadow-md hover:shadow-lg active:scale-[0.98] group/btn cursor-pointer whitespace-nowrap"
                      >
                        <span>{slide.primaryButtonText}</span>
                        <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-900 group-hover/btn:translate-x-1 transition-transform shrink-0" />
                      </Link>

                      <Link
                        href={slide.secondaryButtonLink}
                        draggable={false}
                        className="inline-flex items-center justify-center px-3 sm:px-5 py-2 sm:py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-white font-semibold text-[11px] sm:text-sm backdrop-blur-xs transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap"
                      >
                        <span>{slide.secondaryButtonText}</span>
                      </Link>
                    </div>

                    {/* Micro Trust Proof */}
                    <div className="pt-1 flex items-center gap-4 text-[11px] text-slate-400">
                      <span className="flex items-center gap-1">
                        <ShieldCheck size={14} className="text-emerald-400" />
                        <span>Buyer Protection</span>
                      </span>
                      <span className="flex items-center gap-1">
                        <Star
                          size={13}
                          className="text-amber-400 fill-amber-400"
                        />
                        <span>Top Rated Stores</span>
                      </span>
                    </div>
                  </div>

                  {/* Right Product Image Column (Desktop / Larger Screens Only) */}
                  <div className="hidden md:flex w-full md:w-1/2 items-center justify-end relative">
                    <div className="relative w-full max-w-[340px] lg:max-w-[400px] aspect-[4/3] flex items-center justify-center">
                      {/* Product Image */}
                      <img
                        src={slide.imageSrc}
                        alt={slide.imageAlt}
                        className="relative z-10 w-auto h-auto max-h-[280px] lg:max-h-[340px] object-contain drop-shadow-[0_25px_35px_rgba(0,0,0,0.45)] transition-all duration-500 hover:scale-105 select-none pointer-events-none"
                        draggable={false}
                      />

                      {/* Floating Rating Badge */}
                      <div className="flex absolute -bottom-2 left-4 z-20 items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900/80 backdrop-blur-md border border-white/15 text-white shadow-xl">
                        <div className="w-5 h-5 rounded-md bg-amber-400/20 text-amber-300 flex items-center justify-center">
                          <Star size={11} className="fill-amber-300" />
                        </div>
                        <div className="text-left">
                          <span className="text-[10px] text-slate-400 block leading-tight">
                            {slide.floatingBadgeText}
                          </span>
                          <span className="text-xs font-bold text-white">
                            {slide.floatingBadgeRating} / 5.0
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Side Arrows */}
          <button
            type="button"
            onClick={() => scrollToSlide(currentSlide - 1)}
            className="hidden md:flex absolute left-4 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-slate-900/60 hover:bg-slate-900/85 text-white items-center justify-center backdrop-blur-sm transition-all opacity-0 group-hover:opacity-100 cursor-pointer border border-white/15 shadow-sm"
            aria-label="Previous slide"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => scrollToSlide(currentSlide + 1)}
            className="hidden md:flex absolute right-4 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-slate-900/60 hover:bg-slate-900/85 text-white items-center justify-center backdrop-blur-sm transition-all opacity-0 group-hover:opacity-100 cursor-pointer border border-white/15 shadow-sm"
            aria-label="Next slide"
          >
            <ChevronRight className="w-5 h-5" />
          </button>

          {/* Bottom Controls: Compact Mobile Arrows + Pagination Dots */}
          <div className="absolute bottom-3 sm:bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-3 z-20">
            <button
              type="button"
              onClick={() => scrollToSlide(currentSlide - 1)}
              className="flex md:hidden w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 text-white items-center justify-center border border-white/15 cursor-pointer"
              aria-label="Previous slide"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            <div className="flex items-center gap-2">
              {slides.map((s, index) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => scrollToSlide(index)}
                  className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                    currentSlide === index
                      ? 'w-6 bg-white'
                      : 'w-2 bg-white/30 hover:bg-white/60'
                  }`}
                  aria-label={`Go to slide ${index + 1}`}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={() => scrollToSlide(currentSlide + 1)}
              className="flex md:hidden w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 text-white items-center justify-center border border-white/15 cursor-pointer"
              aria-label="Next slide"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Hero;
