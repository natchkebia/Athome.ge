"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  addProfileCartItem,
  addProfileWishlistItem,
  clearProfileCart,
  getProfileCart,
  getProfileWishlist,
  ProfileCart,
  ProfileWishlist,
  removeProfileCartItem,
  removeProfileWishlistItem,
  updateProfileCartItem,
} from "@/lib/api/profileCommerce";
import { getStoredAuthTokens } from "@/lib/auth/tokens";
import {
  getConfiguratorSlotProducts,
  type ConfiguratorSlot,
} from "@/lib/api/configurator";
import {
  addGuestCartItem,
  cacheProductInfo,
  clearGuestCart,
  clearGuestWishlist,
  getCachedInfo,
  getGuestCart,
  getGuestWishlist,
  patchGuestCartItemInfo,
  replaceGuestCartConfiguration,
  removeGuestCartItem,
  toggleGuestWishlistItem,
  updateGuestCartItem,
} from "@/lib/commerce/guestStore";
import { getStorefrontProduct } from "@/lib/api/storefront";
import { getPrebuiltConfiguration, quotePrebuiltConfiguration } from "@/lib/api/prebuilt";
import {
  clearCartReplacement,
  readCartReplacement,
} from "@/lib/commerce/cartReplacement";

type CommerceContextValue = {
  cart: ProfileCart;
  wishlist: ProfileWishlist;
  loading: boolean;
  cartProductIds: Set<number>;
  wishlistProductIds: Set<number>;
  refreshCommerce: () => Promise<void>;
  refreshCart: () => Promise<void>;
  refreshWishlist: () => Promise<void>;
  addToCart: (
    productId: number,
    quantity?: number,
    swaps?: { componentProductId: number; add?: boolean; quantity?: number }[],
  ) => Promise<void>;
  updateCartQuantity: (productId: number, quantity: number) => Promise<void>;
  replaceCartConfiguration: (
    productId: number,
    swaps: { componentProductId: number; add?: boolean; quantity?: number }[],
    configuration: {
      price: number;
      parts: { productId: number; name: string; quantity: number; thumbnailUrl?: string | null; slug?: string | null }[];
      /** The quote's machine name/slug/image (a swapped case changes the image). */
      name?: string | null;
      imageUrl?: string | null;
      slug?: string | null;
    },
  ) => Promise<void>;
  /** Guest only: keeps a configured line's name/slug/image in step with the latest quote (no-op when signed in or unchanged). */
  syncConfiguredLineInfo: (productId: number, info: { name?: string | null; imageUrl?: string | null; slug?: string | null }) => void;
  removeFromCart: (productId: number) => Promise<void>;
  clearCart: () => Promise<void>;
  toggleWishlist: (productId: number) => Promise<void>;
  clearWishlist: () => Promise<void>;
  addWishlistToCart: () => Promise<void>;
};

const emptyCart: ProfileCart = {
  items: [],
  totalItems: 0,
  totalPrice: 0,
  currency: "₾",
};

const emptyWishlist: ProfileWishlist = {
  items: [],
  totalItems: 0,
};

const CommerceContext = createContext<CommerceContextValue | null>(null);

function hasAccessToken() {
  return Boolean(getStoredAuthTokens()?.accessToken);
}

// backend ზოგ mutation-ზე (POST/DELETE) ცარიელ პასუხს აბრუნებს — 204 ან ცარიელი
// body. ასეთ დროს პასუხი undefined-ია და მისით state-ის ჩანაცვლება კალათას/სურვილებს
// წაშლიდა. ჯერ ვამოწმებთ ნამდვილ ობიექტს; თუ ცარიელია — თავიდან ჩამოვტვირთავთ.
function isProfileCart(value: unknown): value is ProfileCart {
  return Boolean(
    value &&
      typeof value === "object" &&
      Array.isArray((value as ProfileCart).items)
  );
}

function isProfileWishlist(value: unknown): value is ProfileWishlist {
  return Boolean(
    value &&
      typeof value === "object" &&
      Array.isArray((value as ProfileWishlist).items)
  );
}

// Configurator/cart mutations can briefly return cart rows without presentation
// fields. Keep the backend quantities authoritative, but fill the visible data
// from the product cache so the badge and the rendered list never disagree.
function hydrateCart(cart: ProfileCart): ProfileCart {
  return {
    ...cart,
    items: cart.items.map((item) => {
      const cached = getCachedInfo(item.productId);
      if (!cached) return item;

      const sellingPrice = item.unitPrice ?? item.sellingPrice ?? cached.sellingPrice;
      return {
        ...item,
        productName: item.productName || cached.productName,
        imageUrl: item.imageUrl || cached.imageUrl,
        slug: item.slug || cached.slug,
        sellingPrice,
        unitPrice: sellingPrice,
        oldPrice: item.compareAtPrice ?? item.oldPrice ?? cached.oldPrice,
        compareAtPrice: item.compareAtPrice ?? item.oldPrice ?? cached.oldPrice,
        lineTotal: item.lineTotal || sellingPrice * item.quantity,
        isInStock: item.isInStock ?? cached.isInStock ?? true,
        availableQuantity: item.availableQuantity ?? cached.availableQuantity,
      };
    }),
  };
}

// 2026-12-08: configured guest lines saved before the backend returned the machine's image were
// stored with the parts list as their name and no image. Fetch the prebuilt once per such line and
// write name/image/slug back to localStorage, so the next load needs no request. A line with swaps is
// quoted instead: a swapped case changes the image; GET prebuilt is the fallback.
async function fillConfiguredGuestLines(cart: ProfileCart): Promise<ProfileCart> {
  const stale = cart.items.filter((item) => item.isConfigured && !item.imageUrl);
  if (stale.length === 0) return cart;
  let next = cart;
  const results = await Promise.allSettled(stale.map(async (item) => {
    if (item.swaps?.length) {
      try {
        const quote = await quotePrebuiltConfiguration(item.productId, item.swaps);
        if (quote.imageUrl) return quote;
      } catch { /* fall back to the machine itself */ }
    }
    return getPrebuiltConfiguration(item.productId);
  }));
  results.forEach((result, index) => {
    if (result.status !== "fulfilled" || !result.value.imageUrl) return;
    const machine = result.value;
    const line = stale[index];
    cacheProductInfo({
      ...(getCachedInfo(line.productId) ?? { productId: line.productId, sellingPrice: line.sellingPrice }),
      productId: line.productId,
      productName: machine.name || line.productName,
      imageUrl: machine.imageUrl ?? undefined,
      slug: machine.slug ?? undefined,
    });
    next = patchGuestCartItemInfo(line.productId, {
      productName: machine.name ?? undefined,
      imageUrl: machine.imageUrl ?? undefined,
      slug: machine.slug ?? undefined,
    });
  });
  return next;
}

async function loadGuestCart(): Promise<ProfileCart> {
  return hydrateConfiguratorCart(await fillConfiguredGuestLines(getGuestCart()));
}

const CONFIGURATOR_SLOTS: ConfiguratorSlot[] = [
  "cpu",
  "motherboard",
  "ram",
  "gpu",
  "psu",
  "case",
  "cpuCooler",
  "liquidCooler",
  "storageDrive",
  "storageSsd",
  "storageHdd",
  "caseFan",
];

async function hydrateConfiguratorCart(cart: ProfileCart): Promise<ProfileCart> {
  let hydrated = hydrateCart(cart);
  const missingIds = new Set(
    hydrated.items
      .filter((item) => !item.productName || !item.imageUrl || !item.sellingPrice)
      .map((item) => item.productId)
  );

  if (missingIds.size > 0) {
    const results = await Promise.allSettled(
      CONFIGURATOR_SLOTS.map((slot) =>
        getConfiguratorSlotProducts(slot, { pageSize: 1000 })
      )
    );

    for (const result of results) {
      if (result.status !== "fulfilled") continue;
      for (const product of result.value.items) {
        if (!missingIds.has(product.id)) continue;
        cacheProductInfo({
          productId: product.id,
          productName: product.name || `პროდუქტი #${product.id}`,
          imageUrl: product.thumbnailUrl || "",
          slug: product.slug || "",
          sellingPrice: product.effectivePrice,
          oldPrice: product.compareAtPrice ?? undefined,
          isInStock: !String(product.stockStatus ?? "").toLowerCase().includes("out"),
        });
        missingIds.delete(product.id);
      }
    }

    hydrated = hydrateCart(hydrated);
  }

  const availability = await Promise.allSettled(
    hydrated.items.map(async (item) => {
      if (item.isConfigured || !item.slug) return item;
      const product = await getStorefrontProduct(item.slug);
      const availableQuantity = Math.max(0, product.totalEffectiveQuantity ?? 0);
      cacheProductInfo({
        productId: item.productId,
        productName: item.productName,
        imageUrl: item.imageUrl,
        slug: item.slug,
        sellingPrice: item.sellingPrice,
        oldPrice: item.oldPrice,
        isInStock: product.isAvailable && availableQuantity > 0,
        availableQuantity,
      });
      return {
        ...item,
        isInStock: product.isAvailable && availableQuantity > 0,
        availableQuantity,
        // #16: the cart response carries stockLocations now; the product page data is only the fallback.
        stockLocations: item.stockLocations?.length ? item.stockLocations : product.stockLocations ?? undefined,
      };
    })
  );

  return {
    ...hydrated,
    items: availability.map((result, index) =>
      result.status === "fulfilled" ? result.value : hydrated.items[index]
    ),
  };
}

async function resolveAvailableQuantity(productId: number, slug?: string) {
  const cached = getCachedInfo(productId);
  if (cached?.availableQuantity != null) return cached.availableQuantity;
  const productSlug = slug || cached?.slug;
  if (!productSlug) return cached?.isInStock === false ? 0 : null;

  try {
    const product = await getStorefrontProduct(productSlug);
    const availableQuantity = Math.max(0, product.totalEffectiveQuantity ?? 0);
    cacheProductInfo({
      productId,
      productName: cached?.productName ?? product.name,
      imageUrl: cached?.imageUrl,
      slug: productSlug,
      sellingPrice: cached?.sellingPrice ?? product.pricing.effectivePrice,
      oldPrice: cached?.oldPrice,
      isInStock: product.isAvailable && availableQuantity > 0,
      availableQuantity,
    });
    return availableQuantity;
  } catch {
    return cached?.isInStock === false ? 0 : null;
  }
}

// optimistic item — ბარათი add-ისას პროდუქტის ინფოს ქეშავს (getCachedInfo),
// ასე რომ სახელი/ფასი/ფოტო მაშინვე გვაქვს და dropdown-ში ცარიელი რიგი აღარ ჩანს.
function optimisticCartItem(productId: number, quantity: number) {
  const info = getCachedInfo(productId);
  const price = info?.sellingPrice ?? 0;
  return {
    id: productId,
    productId,
    productName: info?.productName ?? "",
    productSku: "",
    imageUrl: info?.imageUrl ?? "",
    slug: info?.slug ?? "",
    sellingPrice: price,
    oldPrice: info?.oldPrice,
    quantity,
    lineTotal: price * quantity,
    isInStock: info?.isInStock ?? true,
    availableQuantity: info?.availableQuantity,
  };
}

function optimisticWishlistItem(productId: number) {
  const info = getCachedInfo(productId);
  return {
    id: productId,
    productId,
    productName: info?.productName ?? "",
    productSku: "",
    imageUrl: info?.imageUrl ?? "",
    slug: info?.slug ?? "",
    sellingPrice: info?.sellingPrice ?? 0,
    oldPrice: info?.oldPrice,
    isInCart: false,
    isInStock: info?.isInStock ?? true,
  };
}

export function CommerceProvider({ children }: { children: React.ReactNode }) {
  const [cart, setCart] = useState<ProfileCart>(emptyCart);
  const cartRef = useRef<ProfileCart>(emptyCart);
  const cartMutationQueueRef = useRef(new Map<number, Promise<void>>());
  const [wishlist, setWishlist] = useState<ProfileWishlist>(emptyWishlist);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    cartRef.current = cart;
  }, [cart]);

  const refreshCommerce = useCallback(async () => {
    const tokens = getStoredAuthTokens();

    if (!tokens?.accessToken) {
      // სტუმარი — კალათა/სურვილები localStorage-დან.
      setCart(await loadGuestCart());
      setWishlist(getGuestWishlist());
      return;
    }

    setLoading(true);

    try {
      const [cartResponse, wishlistResponse] = await Promise.all([
        getProfileCart(),
        getProfileWishlist(),
      ]);

      setCart(cartResponse ? await hydrateConfiguratorCart(cartResponse) : emptyCart);
      setWishlist(wishlistResponse ?? emptyWishlist);
    } catch {
      setCart(emptyCart);
      setWishlist(emptyWishlist);
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshCart = useCallback(async () => {
    if (!hasAccessToken()) {
      setCart(await loadGuestCart());
      return;
    }

    try {
      const cartResponse = await getProfileCart();
      setCart(cartResponse ? await hydrateConfiguratorCart(cartResponse) : emptyCart);
    } catch {
      setCart(emptyCart);
    }
  }, []);

  const refreshWishlist = useCallback(async () => {
    if (!hasAccessToken()) {
      setWishlist(getGuestWishlist());
      return;
    }

    try {
      const wishlistResponse = await getProfileWishlist();
      setWishlist(wishlistResponse ?? emptyWishlist);
    } catch {
      setWishlist(emptyWishlist);
    }
  }, []);

  // ავტორიზაციისას სტუმრის localStorage კალათა/სურვილები ანგარიშში ჩაიერთვება.
  const syncOnAuthChange = useCallback(async () => {
    if (hasAccessToken()) {
      const guestCart = getGuestCart();
      const guestWishlist = getGuestWishlist();

      if (guestCart.items.length > 0 || guestWishlist.items.length > 0) {
        try {
          for (const item of guestCart.items) {
            await addProfileCartItem(item.productId, item.quantity, item.swaps);
          }
          for (const item of guestWishlist.items) {
            await addProfileWishlistItem(item.productId);
          }
        } catch {
          // merge ვერ მოხერხდა — ანგარიშის მონაცემებს მაინც ჩავტვირთავთ.
        }
        clearGuestCart();
        clearGuestWishlist();
      }
    }

    await refreshCommerce();
  }, [refreshCommerce]);

  useEffect(() => {
    syncOnAuthChange();

    window.addEventListener("athome-auth-changed", syncOnAuthChange);

    return () => {
      window.removeEventListener("athome-auth-changed", syncOnAuthChange);
    };
  }, [syncOnAuthChange]);

  const addToCart = useCallback(
    async (productId: number, quantity = 1, swaps?: { componentProductId: number; add?: boolean; quantity?: number }[]) => {
      const configured = Boolean(swaps?.length);
      const cachedProduct = getCachedInfo(productId);
      const currentItem = cartRef.current.items.find(
        (item) => item.productId === productId
      );
      const availableQuantity = configured
        ? null
        : await resolveAvailableQuantity(productId, currentItem?.slug);
      const requestedQuantity = (currentItem?.quantity ?? 0) + quantity;

      // An unavailable product must not enter the cart (or have its existing
      // quantity increased), regardless of which card triggered the action.
      if (
        cachedProduct?.isInStock === false ||
        currentItem?.isInStock === false ||
        (availableQuantity != null && requestedQuantity > availableQuantity)
      ) {
        return;
      }

      const replacement = readCartReplacement();
      if (replacement) {
        if (replacement.productId === productId) {
          clearCartReplacement();
          return;
        }

        if (!hasAccessToken()) {
          const beforeCart = getGuestCart();
          const beforeQuantity = beforeCart.items.find((item) => item.productId === productId)?.quantity ?? 0;
          const withReplacement = addGuestCartItem(productId, quantity, swaps);
          const afterQuantity = withReplacement.items.find((item) => item.productId === productId)?.quantity ?? 0;
          if (afterQuantity <= beforeQuantity) return;
          const nextCart = removeGuestCartItem(replacement.productId);
          cartRef.current = nextCart;
          setCart(nextCart);
          clearCartReplacement();
          window.location.assign("/basket");
          return;
        }

        try {
          await addProfileCartItem(productId, quantity, swaps);
          await removeProfileCartItem(replacement.productId);
          clearCartReplacement();
          await refreshCart();
          window.location.assign("/basket");
        } catch {
          await refreshCart();
        }
        return;
      }

      // სტუმარი — localStorage კალათა (დარეგისტრირება არ სჭირდება).
      if (!hasAccessToken()) {
        const nextCart = addGuestCartItem(productId, quantity, swaps);
        cartRef.current = nextCart;
        setCart(nextCart);
        return;
      }

      const currentCart = cartRef.current;
      const existingItem = currentCart.items.find(
        (item) => item.productId === productId
      );
      const targetQuantity = (existingItem?.quantity ?? 0) + quantity;

      const items = existingItem
        ? currentCart.items.map((item) =>
            item.productId === productId
              ? {
                  ...item,
                  quantity: targetQuantity,
                  lineTotal: item.sellingPrice * targetQuantity,
                }
              : item
          )
        : [optimisticCartItem(productId, quantity), ...currentCart.items];

      const optimisticCart = {
        ...currentCart,
        items,
        totalItems: items.reduce((sum, item) => sum + item.quantity, 0),
        totalPrice: items.reduce((sum, item) => sum + item.lineTotal, 0),
      };
      cartRef.current = optimisticCart;
      setCart(optimisticCart);

      const previousMutation =
        cartMutationQueueRef.current.get(productId) ?? Promise.resolve();
      const mutation = previousMutation
        .catch(() => undefined)
        .then(async () => {
          // POST creates a row; PUT changes the absolute quantity of an
          // existing row. Serializing per product also prevents rapid clicks
          // from letting an older response overwrite a newer quantity.
          const updatedCart = configured
            ? await addProfileCartItem(productId, quantity, swaps)
            : existingItem
              ? await updateProfileCartItem(productId, targetQuantity)
              : await addProfileCartItem(productId, quantity);
          if (isProfileCart(updatedCart)) {
            const hydratedCart = await hydrateConfiguratorCart(updatedCart);
            cartRef.current = hydratedCart;
            setCart(hydratedCart);
          } else {
            await refreshCart();
          }
        });

      cartMutationQueueRef.current.set(productId, mutation);
      try {
        await mutation;
      } catch {
        await refreshCart();
      } finally {
        if (cartMutationQueueRef.current.get(productId) === mutation) {
          cartMutationQueueRef.current.delete(productId);
        }
      }
    },
    [refreshCart]
  );

  const updateCartQuantity = useCallback(
    async (productId: number, quantity: number) => {
      const currentItem = cartRef.current.items.find(
        (item) => item.productId === productId
      );
      const availableQuantity = currentItem?.isConfigured
        ? null
        : await resolveAvailableQuantity(productId, currentItem?.slug);
      if (
        (availableQuantity != null && quantity > availableQuantity) ||
        (currentItem?.isInStock === false && quantity > currentItem.quantity)
      ) {
        return;
      }

      if (!hasAccessToken()) {
        const nextCart = updateGuestCartItem(productId, quantity);
        cartRef.current = nextCart;
        setCart(nextCart);
        return;
      }

      try {
        const updatedCart =
          quantity <= 0
            ? await removeProfileCartItem(productId)
            : await updateProfileCartItem(productId, quantity);
        if (isProfileCart(updatedCart)) {
          const hydratedCart = hydrateCart(updatedCart);
          cartRef.current = hydratedCart;
          setCart(hydratedCart);
        }
        else await refreshCart();
      } catch {
        await refreshCart();
      }
    },
    [refreshCart]
  );

  const removeFromCart = useCallback(async (productId: number) => {
    if (!hasAccessToken()) {
      setCart(removeGuestCartItem(productId));
      return;
    }

    try {
      const updatedCart = await removeProfileCartItem(productId);
      if (isProfileCart(updatedCart)) setCart(updatedCart);
      else await refreshCart();
    } catch {
      await refreshCart();
    }
  }, [refreshCart]);

  const replaceCartConfiguration = useCallback(async (
    productId: number,
    swaps: { componentProductId: number; add?: boolean; quantity?: number }[],
    configuration: {
      price: number;
      parts: { productId: number; name: string; quantity: number; thumbnailUrl?: string | null; slug?: string | null }[];
      name?: string | null;
      imageUrl?: string | null;
      slug?: string | null;
    },
  ) => {
    const existing = cartRef.current.items.find((item) => item.productId === productId);
    if (!existing) return;

    cacheProductInfo({
      productId,
      productName: configuration.name || existing.productName,
      imageUrl: configuration.imageUrl || existing.imageUrl,
      slug: configuration.slug || existing.slug,
      sellingPrice: configuration.price,
      oldPrice: existing.oldPrice,
      isInStock: true,
    });

    if (!hasAccessToken()) {
      const nextCart = replaceGuestCartConfiguration(
        productId,
        swaps,
        configuration.price,
        configuration.parts,
        { productName: configuration.name, imageUrl: configuration.imageUrl, slug: configuration.slug },
      );
      cartRef.current = nextCart;
      setCart(nextCart);
      return;
    }

    try {
      await addProfileCartItem(productId, existing.quantity, swaps);
      // #24: part photos come from the cart response — read the cart again after the change.
      await refreshCart();
    } catch {
      await refreshCart();
      throw new Error("კონფიგურაციის განახლება ვერ მოხერხდა.");
    }
  }, [refreshCart]);

  const syncConfiguredLineInfo = useCallback((
    productId: number,
    info: { name?: string | null; imageUrl?: string | null; slug?: string | null },
  ) => {
    if (hasAccessToken()) return;
    const line = cartRef.current.items.find((item) => item.productId === productId && item.isConfigured);
    if (!line || !info.imageUrl) return;
    const changed = info.imageUrl !== line.imageUrl
      || Boolean(info.name && info.name !== line.productName)
      || Boolean(info.slug && info.slug !== line.slug);
    if (!changed) return;
    const cached = getCachedInfo(productId);
    cacheProductInfo({
      ...(cached ?? { productId, sellingPrice: line.sellingPrice }),
      productId,
      productName: info.name || line.productName,
      imageUrl: info.imageUrl,
      slug: info.slug || line.slug,
    });
    const nextCart = patchGuestCartItemInfo(productId, {
      productName: info.name ?? undefined,
      imageUrl: info.imageUrl,
      slug: info.slug ?? undefined,
    });
    cartRef.current = nextCart;
    setCart(nextCart);
  }, []);

  const clearCart = useCallback(async () => {
    if (!hasAccessToken()) {
      setCart(clearGuestCart());
      return;
    }

    try {
      await clearProfileCart();
      setCart(emptyCart);
    } catch {
      await refreshCart();
    }
  }, [refreshCart]);

  const toggleWishlist = useCallback(
    async (productId: number) => {
      // სტუმარი — localStorage სურვილების სია.
      if (!hasAccessToken()) {
        setWishlist(toggleGuestWishlistItem(productId));
        return;
      }

      const isWishlisted = wishlist.items.some(
        (item) => item.productId === productId
      );

      setWishlist((currentWishlist) => ({
        ...currentWishlist,
        items: isWishlisted
          ? currentWishlist.items.filter((item) => item.productId !== productId)
          : [optimisticWishlistItem(productId), ...currentWishlist.items],
        totalItems: Math.max(
          currentWishlist.totalItems + (isWishlisted ? -1 : 1),
          0
        ),
      }));

      try {
        const updatedWishlist = isWishlisted
          ? await removeProfileWishlistItem(productId)
          : await addProfileWishlistItem(productId);

        if (isProfileWishlist(updatedWishlist)) setWishlist(updatedWishlist);
        else await refreshWishlist();
      } catch {
        await refreshWishlist();
      }
    },
    [refreshWishlist, wishlist.items]
  );

  const clearWishlist = useCallback(async () => {
    if (!hasAccessToken()) {
      setWishlist(clearGuestWishlist());
      return;
    }

    try {
      await Promise.all(
        wishlist.items.map((item) => removeProfileWishlistItem(item.productId))
      );
    } finally {
      await refreshWishlist();
    }
  }, [refreshWishlist, wishlist.items]);

  const addWishlistToCart = useCallback(async () => {
    // სტუმარი — ხელმისაწვდომი ნივთები კალათაში გადადის და wishlist-იდან ქრება.
    if (!hasAccessToken()) {
      let nextCart = getGuestCart();
      const movedProductIds: number[] = [];
      wishlist.items.forEach((item) => {
        if (!item.isInStock) return;
        const beforeQuantity = nextCart.items.find((cartItem) => cartItem.productId === item.productId)?.quantity ?? 0;
        nextCart = addGuestCartItem(item.productId, 1);
        const afterQuantity = nextCart.items.find((cartItem) => cartItem.productId === item.productId)?.quantity ?? 0;
        if (afterQuantity > beforeQuantity) movedProductIds.push(item.productId);
      });
      setCart(nextCart);
      let nextWishlist = getGuestWishlist();
      movedProductIds.forEach((productId) => {
        nextWishlist = toggleGuestWishlistItem(productId);
      });
      setWishlist(nextWishlist);
      return;
    }

    const movedProductIds: number[] = [];
    try {
      for (const item of wishlist.items) {
        if (!item.isInStock) continue;
        try {
          await addProfileCartItem(item.productId, 1);
          movedProductIds.push(item.productId);
        } catch {
          // Failed rows stay in the wishlist so the user does not lose them.
        }
      }
      await Promise.allSettled(
        movedProductIds.map((productId) => removeProfileWishlistItem(productId))
      );
    } finally {
      await Promise.all([refreshCart(), refreshWishlist()]);
    }
  }, [refreshCart, refreshWishlist, wishlist.items]);

  const cartProductIds = useMemo(
    () => new Set(cart.items.map((item) => item.productId)),
    [cart.items]
  );
  const wishlistProductIds = useMemo(
    () => new Set(wishlist.items.map((item) => item.productId)),
    [wishlist.items]
  );

  const value = useMemo(
    () => ({
      cart,
      wishlist,
      loading,
      cartProductIds,
      wishlistProductIds,
      refreshCommerce,
      refreshCart,
      refreshWishlist,
      addToCart,
      updateCartQuantity,
      replaceCartConfiguration,
      syncConfiguredLineInfo,
      removeFromCart,
      clearCart,
      toggleWishlist,
      clearWishlist,
      addWishlistToCart,
    }),
    [
      addToCart,
      addWishlistToCart,
      cart,
      cartProductIds,
      clearCart,
      clearWishlist,
      loading,
      refreshCart,
      refreshCommerce,
      refreshWishlist,
      replaceCartConfiguration,
      removeFromCart,
      syncConfiguredLineInfo,
      toggleWishlist,
      updateCartQuantity,
      wishlist,
      wishlistProductIds,
    ]
  );

  return (
    <CommerceContext.Provider value={value}>
      {children}
    </CommerceContext.Provider>
  );
}

export function useCommerce() {
  const context = useContext(CommerceContext);

  if (!context) {
    throw new Error("useCommerce must be used inside CommerceProvider");
  }

  return context;
}
