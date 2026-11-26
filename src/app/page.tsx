import styles from "./page.module.css";
import HeroSlider from "@/components/hero/HeroSlider";
import MobileQuickLinks from "@/components/mobileNavigation/MobileQuickLinks";
import Categories from "@/components/categorSection/Categori";
import Discount from "@/components/discount/Discount";
import Service from "@/components/service/Service";
import ComputersSection from "@/components/computersSectio/ComputersSectio";
import ComputerPurposes from "@/components/computerPurposes/ComputerPurposes";
import MonitorsSection from "@/components/monitors/Monitors";
import PeripherySection from "@/components/periphery/Periphery";
import TablesAndChairs from "@/components/tablesAndChairs/TablesAndChairs";
import BrandSlider from "@/components/brands/BrandSlider";
import GamingSection from "@/components/gaming/GamingSection";
import ConfiguratorBanner from "@/components/configuratorBanner/ConfiguratorBanner";
import { headers } from "next/headers";
import { StorefrontLocale } from "@/lib/i18n/locale";
import {
  getDealStorefrontProductsServer,
  getStorefrontBannersServer,
  getStorefrontBrandsServer,
  getStorefrontCategoriesServer,
  getStorefrontHomeServer,
  getStorefrontProductsByCategoryServer,
  getStorefrontTablesAndChairsServer,
  getStorefrontTopCategoryProductsServer,
  getStorefrontSubcategoryCountsServer,
} from "@/lib/api/storefrontServer";

export const revalidate = 60;

export default async function Home() {
  const requestHeaders = await headers();
  const locale = (
    requestHeaders.get("x-lang") === "en" ? "en" : "ka"
  ) as StorefrontLocale;

  const [
    homeData,
    bannersData,
    categoriesData,
    dealsData,
    computersData,
    monitorsData,
    peripheryData,
    tablesData,
    brandsData,
  ] = await Promise.all([
    getStorefrontHomeServer(locale),
    getStorefrontBannersServer(locale),
    getStorefrontCategoriesServer(locale),
    getDealStorefrontProductsServer(48, locale),
    getStorefrontProductsByCategoryServer(
      "geimingsarendero-kompiuterebi",
      16,
      locale
    ),
    getStorefrontProductsByCategoryServer("monitor", 16, locale),
    getStorefrontProductsByCategoryServer("peripherials", 16, locale),
    getStorefrontTablesAndChairsServer(12, locale),
    getStorefrontBrandsServer({ featured: true, pageSize: 24 }, locale),
  ]);

  const promotionBanners = homeData.promotionBanners?.length
    ? homeData.promotionBanners
    : await getStorefrontBannersServer(locale, "promotional");
  const computerSubcategories = categoriesData.find(category => category.slug === "computers")?.subCategories ?? [];
  const [peripheryFallbackData, purposeCounts] = await Promise.all([
    peripheryData.length > 0 ? Promise.resolve(peripheryData)
      : getStorefrontTopCategoryProductsServer("peripherials", 16, locale),
    getStorefrontSubcategoryCountsServer(computerSubcategories.map(category => category.slug), locale),
  ]);
  const gamingImage = computerSubcategories.find(category => category.slug === "geimingsarendero-kompiuterebi")?.imageUrl;

  return (
    <div className={styles.page}>
      <main className={styles.main}>
        <HeroSlider initialHome={homeData} initialBanners={bannersData} initialPromotionBanners={promotionBanners} />
        <MobileQuickLinks />
        <Categories initialCategories={categoriesData} />
        <Discount initialProducts={dealsData} initialDailyOffers={homeData.dealsOfDay} />
        <ComputersSection initialProducts={computersData} />
        <ComputerPurposes categories={computerSubcategories} counts={purposeCounts} locale={locale} />
        <GamingSection placement="mobile" />
        <MonitorsSection initialProducts={monitorsData} />
        <PeripherySection initialProducts={peripheryData} fallbackProducts={peripheryFallbackData} />
        <TablesAndChairs initialProducts={tablesData} />
        <GamingSection placement="desktop" />
        <ConfiguratorBanner computerImage={gamingImage} />
        <Service />
        <BrandSlider initialBrands={brandsData} />
      </main>
    </div>
  );
}

