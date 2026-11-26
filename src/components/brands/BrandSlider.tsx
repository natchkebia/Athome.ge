"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Swiper, SwiperSlide } from "swiper/react";
import { Autoplay } from "swiper/modules";
import type { Swiper as SwiperInstance } from "swiper";
import "swiper/css";
import styles from "./BrandSlider.module.scss";
import BrandCard from "./BrandCard";
import {
  getStorefrontBrands,
  StorefrontBrand,
} from "@/lib/api/storefront";
import { useStorefrontLocale } from "@/lib/i18n/useStorefrontLocale";
import { normalizeMediaUrl } from "@/lib/storefront/products";
import { img } from "@/lib/media/img";

// მთავარ გვერდზე ყველა (180+) ლოგო ერთბაშად ტრაფიკს ართმევს პროდუქტის სურათებს.
// სრული სია /brands გვერდზეა (სათაური იქ მიდის).
const HOME_BRAND_LIMIT = 24;

type BrandSliderProps = {
  initialBrands?: StorefrontBrand[];
};

export default function BrandSlider({ initialBrands }: BrandSliderProps) {
  const locale = useStorefrontLocale();
  const [brands, setBrands] = useState<StorefrontBrand[]>(
    initialBrands
      ? [...initialBrands].sort((a, b) => a.displayOrder - b.displayOrder)
      : []
  );
  const swiperRef = useRef<SwiperInstance | null>(null);
  const dragGestureRef = useRef<{ pointerId: number; x: number; y: number; moved: boolean } | null>(null);
  const autoplayRestartRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (initialBrands && initialBrands.length > 0) return;

    let isMounted = true;

    getStorefrontBrands({ featured: true, pageSize: HOME_BRAND_LIMIT })
      .then((res) => {
        if (!isMounted) return;

        setBrands(
          [...res.items].sort((a, b) => a.displayOrder - b.displayOrder)
        );
      })
      .catch(() => {
        if (isMounted) setBrands([]);
      });

    return () => {
      isMounted = false;
      if (autoplayRestartRef.current) {
        clearTimeout(autoplayRestartRef.current);
      }
    };
  }, [initialBrands]);


  useEffect(() => () => {
    if (autoplayRestartRef.current) clearTimeout(autoplayRestartRef.current);
  }, []);

  const slides = useMemo(
    () =>
      brands.slice(0, HOME_BRAND_LIMIT).map((brand) => ({
        slug: brand.slug,
        name: brand.name,
        // 72px ლოგოს retina-ზე ~150px სჭირდება → ?w=200.
        logoUrl: img(normalizeMediaUrl(brand.logoUrl), 200),
      })),
    [brands]
  );
  if (slides.length === 0) return null;

  const stopAtCurrentPosition = (swiper: SwiperInstance) => {
    if (autoplayRestartRef.current) clearTimeout(autoplayRestartRef.current);
    const currentTranslate = swiper.getTranslate();
    swiper.autoplay.stop();
    swiper.wrapperEl.style.transitionDuration = "0ms";
    swiper.setTranslate(currentTranslate);
    swiper.updateProgress();
    swiper.animating = false;
  };

  const restartAutoplay = (swiper: SwiperInstance, delay = 500) => {
    if (autoplayRestartRef.current) clearTimeout(autoplayRestartRef.current);
    autoplayRestartRef.current = setTimeout(() => {
      if (swiper.destroyed) return;
      swiper.params.speed = 7000;
      swiper.autoplay.start();
    }, delay);
  };

  const changeDirection = (reverse: boolean) => {
    const swiper = swiperRef.current;
    if (!swiper?.autoplay) return;
    stopAtCurrentPosition(swiper);
    swiper.params.autoplay = {
      ...(typeof swiper.params.autoplay === "object" ? swiper.params.autoplay : {}),
      reverseDirection: reverse,
    };
    if (reverse) swiper.slidePrev(450);
    else swiper.slideNext(450);
    restartAutoplay(swiper);
  };

  return (
    <div className={styles.sliderWrapper}>
      <Link href="/brands" className={styles.title}>{locale === "en" ? "Brands" : "ბრენდები"}</Link>

      <div
        className={styles.sliderShell}
        onPointerDownCapture={(event) => {
          dragGestureRef.current = event.button === 0
            ? { pointerId: event.pointerId, x: event.clientX, y: event.clientY, moved: false }
            : null;
        }}
        onPointerMoveCapture={(event) => {
          const gesture = dragGestureRef.current;
          if (gesture?.pointerId === event.pointerId &&
              Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) >= 6) {
            gesture.moved = true;
          }
        }}
        onPointerUpCapture={(event) => {
          const gesture = dragGestureRef.current;
          if (gesture?.pointerId === event.pointerId &&
              Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) >= 6) {
            gesture.moved = true;
          }
        }}
        onClickCapture={(event) => {
          // Keep this until the next pointer down: Swiper may reset allowClick
          // before the browser dispatches the link's click after a drag.
          if (dragGestureRef.current?.moved && event.detail !== 0) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
      >
        <button
          className={`${styles.navigationButton} ${styles.previous}`}
          type="button"
          onClick={() => changeDirection(true)}
          aria-label={locale === "en" ? "Previous brands" : "წინა ბრენდები"}
        >
          <img src="/icons/DiscountArrow.svg" alt="" />
        </button>

        <Swiper
          className={styles.slider}
          aria-label="Featured brands"
          modules={[Autoplay]}
          onSwiper={(swiper) => { swiperRef.current = swiper; }}
          loop={slides.length > 6}
          speed={7000}
          grabCursor
          simulateTouch
          threshold={6}
          preventClicks
          preventClicksPropagation
          onTouchStart={(swiper) => {
            stopAtCurrentPosition(swiper);
            swiper.params.speed = 450;
          }}
          onTouchEnd={(swiper) => restartAutoplay(swiper, 650)}
          autoplay={{
            delay: 0,
            disableOnInteraction: true,
            pauseOnMouseEnter: false,
            reverseDirection: false,
          }}
          slidesPerView={6}
          spaceBetween={24}
          breakpoints={{
            0: { slidesPerView: 1.35, spaceBetween: 12 },
            480: { slidesPerView: 2, spaceBetween: 12 },
            769: { slidesPerView: 4, spaceBetween: 16 },
            1181: { slidesPerView: 6, spaceBetween: 24 },
          }}
        >
          {slides.map((brand) => (
            <SwiperSlide className={styles.slide} key={brand.slug}>
              <Link
                href={`/products/brand/${brand.slug}`}
                className={styles.slideLink}
                draggable={false}
              >
                <BrandCard image={brand.logoUrl} alt={brand.name} />
              </Link>
            </SwiperSlide>
          ))}
        </Swiper>

        <button
          className={`${styles.navigationButton} ${styles.next}`}
          type="button"
          onClick={() => changeDirection(false)}
          aria-label={locale === "en" ? "Next brands" : "შემდეგი ბრენდები"}
        >
          <img src="/icons/DiscountArrowLeft.svg" alt="" />
        </button>
      </div>
    </div>
  );
}
