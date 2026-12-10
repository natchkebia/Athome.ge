import { apiRequest } from "./client";

export type Settlement = {
  id: number;
  municipalityId: number;
  nameKa: string;
  nameEn: string;
  type: string;
};

export type PostalCode = {
  id: number;
  settlementId: number;
  code: string;
  streetNameKa?: string | null;
  coverageLevel: string;
};

type PostalCodesResponse = {
  settlementId: number;
  settlementName: string;
  settlementType: string;
  postalCodes: PostalCode[];
};

export function searchSettlements(query: string) {
  return apiRequest<Settlement[]>("/api/open/locations/settlements/search", {
    query: { q: query },
    useProxy: true,
  });
}

export function getSettlementPostalCodes(settlementId: number) {
  return apiRequest<PostalCodesResponse>("/api/open/locations/postal-codes", {
    query: { settlementId },
    useProxy: true,
  });
}

export type ReverseGeocodeResult = {
  displayName?: string | null;
  city?: string | null;
  region?: string | null;
  street?: string | null;
  houseNumber?: string | null;
  postcode?: string | null;
};

export type GeocodeResult = {
  found?: boolean;
  lat?: number | null;
  lng?: number | null;
  displayName?: string | null;
};

/** #3: backend geocoder (replaces direct nominatim.openstreetmap.org/reverse from the browser). */
export function reverseGeocode(lat: number, lon: number) {
  return apiRequest<ReverseGeocodeResult>("/api/storefront/geo/reverse", {
    query: { lat, lon },
    useProxy: true,
  });
}

/** #3: backend geocoder (replaces direct nominatim.openstreetmap.org/search from the browser). */
export function geocodeAddress(q: string, city?: string) {
  // `lang` is added by apiRequest for /api/storefront/* paths.
  return apiRequest<GeocodeResult | null>("/api/storefront/geo/search", {
    query: { q, ...(city ? { city } : {}) },
    useProxy: true,
  });
}
