import { authorizedRequest as authorizedProfileRequest } from "./authorized";

export type ProfileCartItem = {
  id: number;
  productId: number;
  productName: string;
  productSku?: string;
  imageUrl?: string;
  slug?: string;
  sellingPrice: number;
  oldPrice?: number;
  unitPrice?: number;
  compareAtPrice?: number | null;
  promotionLabel?: string | null;
  quantity: number;
  lineTotal: number;
  isInStock: boolean;
  availableQuantity?: number;
  isConfigured?: boolean;
  /** #24: per-part photo and page (backend `imageUrl`; `thumbnailUrl` kept for older payloads); null → placeholder. */
  configuredParts?: { productId: number; name: string; quantity: number; imageUrl?: string | null; thumbnailUrl?: string | null; slug?: string | null }[];
  configurationJson?: string;
  /** #23: swapped parts; `add: true` + `quantity` (1–8) marks a part added on top of the build. */
  swaps?: { componentProductId: number; add?: boolean; quantity?: number }[];
  /** #16: `GET /api/profile/cart` → items[].stockLocations (empty for configured PCs); guest carts fill it during hydration. */
  stockLocations?: { code: string; name?: string | null; label?: string | null; address?: string | null; quantity: number; note?: string | null }[];
};

export type ProfileCart = {
  items: ProfileCartItem[];
  totalItems: number;
  totalPrice: number;
  currency: string;
};

export type ProfileWishlistItem = {
  id: number;
  productId: number;
  productName: string;
  productSku?: string;
  imageUrl?: string;
  slug?: string;
  sellingPrice: number;
  /** #19: what the shopper pays (wishlist now returns it like the cart). */
  unitPrice?: number;
  oldPrice?: number;
  compareAtPrice?: number | null;
  promotionLabel?: string | null;
  isInCart: boolean;
  isInStock: boolean;
  addedAt?: string;
};

export type ProfileWishlist = {
  items: ProfileWishlistItem[];
  totalItems: number;
};


/**
 * #19: the struck-through price comes only from `compareAtPrice` (and only when it is above the price).
 * The backend's own `oldPrice` is never shown — here it is rebuilt from compareAtPrice, so every
 * consumer of `oldPrice` below the API layer gets the compareAtPrice-derived value.
 */
export function strikePrice(compareAtPrice: number | null | undefined, price: number | null | undefined) {
  return typeof compareAtPrice === "number" && typeof price === "number" && compareAtPrice > price
    ? compareAtPrice
    : undefined;
}

function normalizeCart(cart: ProfileCart): ProfileCart {
  if (!cart || !Array.isArray(cart.items)) return cart;
  return {
    ...cart,
    items: cart.items.map((item) => {
      const reference = strikePrice(item.compareAtPrice, item.unitPrice ?? item.sellingPrice);
      return { ...item, oldPrice: reference, compareAtPrice: reference ?? null };
    }),
  };
}

function normalizeWishlist(wishlist: ProfileWishlist): ProfileWishlist {
  if (!wishlist || !Array.isArray(wishlist.items)) return wishlist;
  return {
    ...wishlist,
    items: wishlist.items.map((item) => {
      const price = item.unitPrice ?? item.sellingPrice;
      const reference = strikePrice(item.compareAtPrice, price);
      return { ...item, sellingPrice: price, oldPrice: reference, compareAtPrice: reference ?? null };
    }),
  };
}

export function getProfileCart() {
  return authorizedProfileRequest<ProfileCart>("/api/profile/cart").then(normalizeCart);
}

export function clearProfileCart() {
  return authorizedProfileRequest<void>("/api/profile/cart", {
    method: "DELETE",
  });
}

export function addProfileCartItem(
  productId: number,
  quantity = 1,
  swaps?: { componentProductId: number; add?: boolean; quantity?: number }[],
) {
  return authorizedProfileRequest<ProfileCart>("/api/profile/cart/items", {
    method: "POST",
    body: JSON.stringify({
      productId,
      quantity,
      ...(swaps?.length ? { swaps } : {}),
    }),
  }).then(normalizeCart);
}

export function updateProfileCartItem(productId: number, quantity: number) {
  return authorizedProfileRequest<ProfileCart>(
    `/api/profile/cart/items/${encodeURIComponent(productId)}`,
    {
      method: "PUT",
      body: JSON.stringify({ quantity }),
    }
  ).then(normalizeCart);
}

export function removeProfileCartItem(productId: number) {
  return authorizedProfileRequest<ProfileCart>(
    `/api/profile/cart/items/${encodeURIComponent(productId)}`,
    {
      method: "DELETE",
    }
  ).then(normalizeCart);
}

export function getProfileWishlist() {
  return authorizedProfileRequest<ProfileWishlist>("/api/profile/wishlist").then(normalizeWishlist);
}

export function addProfileWishlistItem(productId: number) {
  return authorizedProfileRequest<ProfileWishlist>(
    `/api/profile/wishlist/${encodeURIComponent(productId)}`,
    {
      method: "POST",
    }
  ).then(normalizeWishlist);
}

export function removeProfileWishlistItem(productId: number) {
  return authorizedProfileRequest<ProfileWishlist>(
    `/api/profile/wishlist/${encodeURIComponent(productId)}`,
    {
      method: "DELETE",
    }
  ).then(normalizeWishlist);
}

export function checkProfileWishlistItem(productId: number) {
  return authorizedProfileRequest<boolean | string>(
    `/api/profile/wishlist/${encodeURIComponent(productId)}/check`,
  );
}
