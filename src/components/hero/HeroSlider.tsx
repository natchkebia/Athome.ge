"use client";

import { useEffect, useState } from "react";
import { getStorefrontBanners, getStorefrontHome, type StorefrontBanner, type StorefrontHome, type StorefrontPromotionBanner } from "@/lib/api/storefront";
import Slider from "../slider/Slider";
import DiscountSlider from "../discountSlider/DiscountSlider";
import styles from "./HeroSlider.module.scss";

type HeroSliderProps = {
  initialHome?: StorefrontHome;
  // This list must come from the explicit hero endpoint.
  initialBanners?: StorefrontBanner[];
  initialPromotionBanners?: StorefrontPromotionBanner[];
};

export default function HeroSlider({ initialHome, initialBanners, initialPromotionBanners }: HeroSliderProps) {
  const [heroBanners, setHeroBanners] = useState<StorefrontBanner[]>(initialHome?.heroBanners?.length ? initialHome.heroBanners : initialBanners ?? []);
  const [promotionBanners, setPromotionBanners] = useState<StorefrontPromotionBanner[]>(initialHome?.promotionBanners?.length ? initialHome.promotionBanners : initialPromotionBanners ?? []);
  useEffect(() => {
    if (initialHome && initialBanners && initialPromotionBanners) return;
    let active = true;
    async function load() {
      const home = initialHome ?? await getStorefrontHome().catch(() => undefined);
      const [hero, promo] = await Promise.all([
        home?.heroBanners?.length ? home.heroBanners : initialBanners ?? getStorefrontBanners("hero").catch(() => []),
        home?.promotionBanners?.length ? home.promotionBanners : initialPromotionBanners ?? getStorefrontBanners("promotional").catch(() => []),
      ]);
      if (active) { setHeroBanners(hero); setPromotionBanners(promo); }
    }
    void load();
    return () => { active = false; };
  }, [initialHome, initialBanners, initialPromotionBanners]);
  if (!heroBanners.length && !promotionBanners.length) return null;
  return <div className={styles.hero}><Slider banners={heroBanners} /><DiscountSlider banners={promotionBanners} /></div>;
}
