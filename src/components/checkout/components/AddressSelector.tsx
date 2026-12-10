"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { IoChevronDown } from "react-icons/io5";
import styles from "./AddressSelector.module.scss";
import { useStorefrontLocale } from "@/lib/i18n/useStorefrontLocale";
import { getStoredAuthTokens } from "@/lib/auth/tokens";
import { ApiError } from "@/lib/api/client";
import {
  createProfileAddress,
  getProfileAddresses,
  updateProfileAddress,
  type CustomerAddress,
  type CustomerAddressInput,
} from "@/lib/api/addresses";
import {
  geocodeAddress,
  getSettlementPostalCodes,
  reverseGeocode as reverseGeocodeAddress,
  searchSettlements,
  type PostalCode,
  type Settlement,
} from "@/lib/api/locations";

const MapBox = dynamic(() => import("./MapBox"), { ssr: false });

const cityCoords: Record<string, { lat: number; lng: number }> = {
  თბილისი: { lat: 41.7151, lng: 44.8271 }, ქუთაისი: { lat: 42.2662, lng: 42.718 },
  ბათუმი: { lat: 41.639, lng: 41.637 }, რუსთავი: { lat: 41.5495, lng: 45.0192 },
  ზუგდიდი: { lat: 42.5088, lng: 41.87 }, ფოთი: { lat: 42.1462, lng: 41.676 },
  გორი: { lat: 41.9816, lng: 44.1122 },
};

export type CheckoutAddress = {
  id?: string | number;
  savedAddressId?: number;
  city: string;
  region?: string;
  line1: string;
  line2?: string;
  postalCode?: string;
  coords?: { lat: number; lng: number };
};

type AddressSelectorProps = {
  onSelect: (address: CheckoutAddress | null) => void;
  onCityChange?: (city: string) => void;
  customerName?: string;
  customerPhone?: string;
};

function toCheckoutAddress(address: CustomerAddress): CheckoutAddress {
  const hasPin = typeof address.latitude === "number" && typeof address.longitude === "number";
  return {
    id: address.id,
    savedAddressId: address.id,
    city: address.city ?? "",
    region: address.region ?? undefined,
    line1: address.line1 ?? "",
    line2: address.line2 ?? "",
    postalCode: address.postalCode ?? "",
    coords: hasPin ? { lat: address.latitude as number, lng: address.longitude as number } : undefined,
  };
}

export default function AddressSelector({ onSelect, onCityChange, customerName, customerPhone }: AddressSelectorProps) {
  const en = useStorefrontLocale() === "en";
  const [cityOpen, setCityOpen] = useState(false);
  const [cityQuery, setCityQuery] = useState("");
  const [cityResults, setCityResults] = useState<Settlement[]>([]);
  const [citySearching, setCitySearching] = useState(false);
  const [citySearchFailed, setCitySearchFailed] = useState(false);
  const [addressOpen, setAddressOpen] = useState(false);
  const [selectedCity, setSelectedCity] = useState("");
  const [addresses, setAddresses] = useState<CheckoutAddress[]>([]);
  const [selectedAddress, setSelectedAddress] = useState<CheckoutAddress | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | number | null>(null);
  const [line1, setLine1] = useState("");
  const [line2, setLine2] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [settlementQuery, setSettlementQuery] = useState("");
  const [settlementResults, setSettlementResults] = useState<Settlement[]>([]);
  const [postalOptions, setPostalOptions] = useState<PostalCode[]>([]);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // #3: false | "unavailable" (503/network/not found → manual entry) | "outside" (400 OUTSIDE_GEORGIA).
  const [geoError, setGeoError] = useState<false | "unavailable" | "outside">(false);
  const lastGeocodedRef = useRef("");
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const citySearchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const citySearchIdRef = useRef(0);
  const authenticated = Boolean(getStoredAuthTokens()?.accessToken);

  useEffect(() => {
    if (!authenticated) return;
    getProfileAddresses()
      .then((items) => setAddresses(items.filter((item) => item.type !== "billing").map(toCheckoutAddress)))
      .catch(() => setError(en ? "Saved addresses could not be loaded." : "შენახული მისამართები ვერ ჩაიტვირთა."));
  }, [authenticated, en]);

  useEffect(() => () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    if (citySearchTimeoutRef.current) clearTimeout(citySearchTimeoutRef.current);
  }, []);

  function findCities(query: string) {
    setCityQuery(query);
    setCityOpen(true);
    setCitySearchFailed(false);
    if (citySearchTimeoutRef.current) clearTimeout(citySearchTimeoutRef.current);

    const normalizedQuery = query.trim();
    if (normalizedQuery.length < 2) {
      citySearchIdRef.current += 1;
      setCityResults([]);
      setCitySearching(false);
      return;
    }

    setCitySearching(true);
    const searchId = ++citySearchIdRef.current;
    citySearchTimeoutRef.current = setTimeout(async () => {
      try {
        const results = await searchSettlements(normalizedQuery);
        if (searchId === citySearchIdRef.current) setCityResults(results);
      } catch {
        if (searchId === citySearchIdRef.current) {
          setCityResults([]);
          setCitySearchFailed(true);
        }
      } finally {
        if (searchId === citySearchIdRef.current) setCitySearching(false);
      }
    }, 250);
  }

  function chooseCity(settlement: Settlement) {
    const city = settlement.nameKa;
    setSelectedCity(city);
    setCityQuery(en ? settlement.nameEn : city);
    setCityResults([]);
    setCityOpen(false);
    setSelectedAddress(null);
    setCoords(null);
    onSelect(null);
    onCityChange?.(city);
  }

  /**
   * F9: picking a saved address fills every visible field, the city included.
   * The order itself still uses savedAddressId; this is for the shopper to see.
   */
  async function selectSavedAddress(address: CheckoutAddress) {
    setSelectedAddress(address);
    setSelectedCity(address.city);
    setCityQuery(address.city);
    setCityResults([]);
    setCityOpen(false);
    setAddressOpen(false);
    onSelect(address);
    onCityChange?.(address.city);

    const city = address.city.trim();
    if (city.length < 2) return;
    const searchId = ++citySearchIdRef.current;
    try {
      const results = await searchSettlements(city);
      if (searchId !== citySearchIdRef.current) return;
      const wanted = city.toLocaleLowerCase();
      const match = results.find((item) =>
        item.nameKa?.toLocaleLowerCase() === wanted || item.nameEn?.toLocaleLowerCase() === wanted);
      // Not found → keep the saved text as-is; never clear it.
      if (match) setCityQuery(en ? match.nameEn || match.nameKa : match.nameKa);
    } catch { /* The saved city text stays visible. */ }
  }

  /**
   * #3: geocoding goes through our backend (`/api/storefront/geo/*`), never straight to Nominatim.
   * Search runs on blur or after an 800 ms pause, not on every keystroke. A failure is shown;
   * the pin and the typed address always stay.
   */
  async function geocode(search: string, city: string) {
    const text = search.trim();
    if (text.length < 3 || !city) return;
    const key = `${text}|${city}`;
    if (key === lastGeocodedRef.current) return;
    lastGeocodedRef.current = key;
    try {
      const result = await geocodeAddress(text, city);
      const found = result && result.found !== false && result.lat != null && result.lng != null
        && Number.isFinite(Number(result.lat)) && Number.isFinite(Number(result.lng));
      if (found) {
        setCoords({ lat: Number(result.lat), lng: Number(result.lng) });
        setGeoError(false);
      } else {
        // Not found: the pin stays where it is; the shopper places it or types the address.
        setGeoError("unavailable");
      }
    } catch (geocodeError) {
      setGeoError(geocodeError instanceof ApiError && geocodeError.code === "OUTSIDE_GEORGIA" ? "outside" : "unavailable");
    }
  }

  function scheduleGeocode(search: string) {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => { void geocode(search, selectedCity); }, 800);
  }

  async function reverseGeocode(lat: number, lng: number) {
    try {
      const data = await reverseGeocodeAddress(lat, lng);
      const street = [data?.street, data?.houseNumber].filter(Boolean).join(" ");
      const text = street || data?.displayName || "";
      // The map owns line1 only. Entrance/apartment details in line2 must survive pin changes.
      if (text) {
        setLine1(text);
        lastGeocodedRef.current = `${text}|${selectedCity}`;
      }
      if (data?.postcode) setPostalCode((current) => current || String(data.postcode));
      setGeoError(false);
    } catch (reverseError) {
      setGeoError(reverseError instanceof ApiError && reverseError.code === "OUTSIDE_GEORGIA" ? "outside" : "unavailable");
    }
  }

  function openAddModal() {
    // The city center is only the map viewport, never an implicit delivery pin.
    setLine1(""); setLine2(""); setPostalCode(""); setPostalOptions([]);
    setSettlementQuery(selectedCity); setSettlementResults([]); setEditingId(null); setCoords(null);
    setError(null); setGeoError(false); lastGeocodedRef.current = ""; setModalOpen(true);
  }

  function openEditModal(address: CheckoutAddress) {
    setEditingId(address.id ?? null); setSelectedCity(address.city); setLine1(address.line1);
    setLine2(address.line2 ?? ""); setPostalCode(address.postalCode ?? "");
    setSettlementQuery(address.city); setSettlementResults([]); setPostalOptions([]);
    setCoords(address.coords ?? null); setError(null); setGeoError(false);
    lastGeocodedRef.current = `${address.line1.trim()}|${address.city}`; setModalOpen(true);
  }

  async function findSettlements(query: string) {
    setSettlementQuery(query);
    if (query.trim().length < 2) {
      setSettlementResults([]);
      return;
    }
    try {
      setSettlementResults(await searchSettlements(query.trim()));
    } catch {
      setSettlementResults([]);
    }
  }

  async function selectSettlement(settlement: Settlement) {
    setSelectedCity(settlement.nameKa);
    setSelectedAddress(null);
    onSelect(null);
    onCityChange?.(settlement.nameKa);
    setSettlementQuery(en ? settlement.nameEn : settlement.nameKa);
    setSettlementResults([]);
    setPostalCode("");
    try {
      const response = await getSettlementPostalCodes(settlement.id);
      const options = response.postalCodes ?? [];
      setPostalOptions(options);
      if (options.length === 1) setPostalCode(options[0].code);
    } catch {
      setPostalOptions([]);
    }
  }

  function addressInput(): CustomerAddressInput {
    return {
      fullName: customerName || "Athome customer", line1: line1.trim(), line2: line2.trim() || null,
      city: selectedCity, region: null, postalCode: postalCode || null, country: "GE", phone: customerPhone || null,
      latitude: coords?.lat ?? null, longitude: coords?.lng ?? null, type: "shipping", isDefault: false,
    };
  }

  async function handleSave() {
    if (!selectedCity || !line1.trim()) {
      setError(en ? "Select a city and enter an address." : "აირჩიეთ ქალაქი და შეავსეთ მისამართი.");
      return;
    }
    setSaving(true); setError(null);
    try {
      let entry: CheckoutAddress;
      if (authenticated) {
        const saved = typeof editingId === "number"
          ? await updateProfileAddress(editingId, addressInput())
          : await createProfileAddress(addressInput());
        entry = toCheckoutAddress(saved);
      } else {
        entry = { id: typeof editingId === "string" ? editingId : crypto.randomUUID(), city: selectedCity, line1: line1.trim(), line2: line2.trim(), postalCode, coords: coords ?? undefined };
      }
      setAddresses((current) => editingId ? current.map((item) => item.id === editingId ? entry : item) : [...current, entry]);
      setModalOpen(false);
      void selectSavedAddress(entry);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : (en ? "Address could not be saved." : "მისამართი ვერ შეინახა."));
    } finally { setSaving(false); }
  }

  return (
    <div className={styles.container}>
      <div className={styles.dropdown}>
        <label className={styles.label}>{en ? "Address" : "მისამართი"}</label>
        <div className={`${styles.inputRow} ${styles.cityCombobox}`}>
          <input
            value={cityQuery}
            placeholder={en ? "Enter at least 2 characters" : "ჩაწერეთ ქალაქი"}
            aria-label={en ? "Search city or settlement" : "ქალაქის ან დასახლების ძებნა"}
            role="combobox"
            aria-controls="settlement-options"
            aria-autocomplete="list"
            aria-expanded={cityOpen}
            onFocus={() => setCityOpen(true)}
            onChange={(event) => {
              setSelectedCity("");
              setSelectedAddress(null);
              onSelect(null);
              findCities(event.target.value);
            }}
          />
          <button type="button" aria-label={en ? "Toggle settlements" : "ჩამონათვალის გახსნა"} onClick={() => setCityOpen((open) => !open)}><IoChevronDown /></button>
        </div>
        {cityOpen && cityQuery.trim().length >= 2 && <div id="settlement-options" className={styles.dropdownList} role="listbox">
          {citySearching && <div className={styles.lookupStatus}>{en ? "Searching..." : "იძებნება..."}</div>}
          {!citySearching && citySearchFailed && <div className={styles.lookupStatus}>{en ? "Search is temporarily unavailable" : "ძებნა დროებით მიუწვდომელია"}</div>}
          {!citySearching && !citySearchFailed && cityQuery.trim().length >= 2 && cityResults.length === 0 && <div className={styles.lookupStatus}>{en ? "No settlement found" : "დასახლება ვერ მოიძებნა"}</div>}
          {!citySearching && cityResults.map((settlement) => (
            <button type="button" role="option" aria-selected={selectedCity === settlement.nameKa} key={settlement.id} className={styles.option} onClick={() => chooseCity(settlement)}>
              <span>{en ? settlement.nameEn || settlement.nameKa : settlement.nameKa}</span>
              <small>{en ? settlement.type : settlement.type === "City" ? "ქალაქი" : settlement.type === "Village" ? "სოფელი" : settlement.type}</small>
            </button>
          ))}
        </div>}
      </div>

      <div className={styles.dropdown}>
        <div className={styles.inputRow} onClick={() => setAddressOpen(!addressOpen)}>
          <span>{selectedAddress ? [selectedAddress.line1, selectedAddress.line2].filter(Boolean).join(", ") : (en ? "Address" : "მისამართი")}</span><IoChevronDown />
        </div>
        {addressOpen && <div className={styles.dropdownList}>
          {addresses.filter((address) => !selectedCity || address.city === selectedCity).map((address) => (
            <div key={address.id} className={`${styles.addressRow} ${selectedAddress?.id === address.id ? styles.active : ""}`}>
              <div className={styles.addressText} onClick={() => { void selectSavedAddress(address); }}>
                {[address.line1, address.line2].filter(Boolean).join(", ")}
              </div>
              <div className={styles.editIcon} onClick={(event) => { event.stopPropagation(); openEditModal(address); }}><img src="/icons/edit.svg" alt="edit" /></div>
            </div>
          ))}
          <div className={styles.addNew} onClick={openAddModal}><img src="/icons/plus.svg" alt="plus" /><span>{en ? "Add address" : "მისამართის დამატება"}</span></div>
        </div>}
      </div>

      {modalOpen && <div className={styles.modalOverlay}><div className={styles.modal}>
        <div className={styles.modalHeader}><h3>{editingId ? (en ? "Edit address" : "მისამართის ჩასწორება") : (en ? "Add a new address" : "ახალი მისამართის დამატება")}</h3><button className={styles.closeBtn} onClick={() => setModalOpen(false)}>×</button></div>
        <div className={styles.lookupWrap}>
          <input className={styles.input} placeholder={en ? "City or settlement" : "ქალაქი ან დასახლება"} value={settlementQuery} onChange={(event) => findSettlements(event.target.value)} />
          {settlementResults.length > 0 && <div className={styles.lookupResults}>
            {settlementResults.map((settlement) => <button key={settlement.id} onClick={() => selectSettlement(settlement)}>
              {en ? settlement.nameEn : settlement.nameKa}
            </button>)}
          </div>}
        </div>
        <input className={styles.input} placeholder={en ? "Street address" : "ქუჩა და მისამართი"} value={line1} onChange={(event) => { setLine1(event.target.value); scheduleGeocode(event.target.value); }} onBlur={() => { if (timeoutRef.current) clearTimeout(timeoutRef.current); void geocode(line1, selectedCity); }} />
        <input className={styles.input} placeholder={en ? "Entrance, floor, apartment, door code" : "სადარბაზო, სართული, ბინა, დომოფონის კოდი"} value={line2} onChange={(event) => setLine2(event.target.value)} />
        {postalOptions.length > 1 ? (
          <select className={styles.input} value={postalCode} onChange={(event) => setPostalCode(event.target.value)}>
            <option value="">{en ? "I don't know the postal code" : "საფოსტო ინდექსი არ ვიცი"}</option>
            {postalOptions.map((option) => <option key={option.id} value={option.code}>
              {option.code}{option.streetNameKa ? ` — ${option.streetNameKa}` : ""}
            </option>)}
          </select>
        ) : (
          <input className={styles.input} placeholder={en ? "Postal code (optional)" : "საფოსტო ინდექსი (არასავალდებულო)"} value={postalCode} onChange={(event) => setPostalCode(event.target.value)} />
        )}
        <p className={styles.mapHint}>{en ? "Place the pin on the building. You can still correct the street address above." : "დასვით პინი შენობაზე. ქუჩის მისამართის შესწორება ზემოთ კვლავ შეგიძლიათ."}</p>
        <div className={styles.mapBox}><MapBox coords={coords ?? cityCoords[selectedCity] ?? cityCoords.თბილისი} onMapClick={(position) => { setCoords(position); void reverseGeocode(position.lat, position.lng); }} /></div>
        {geoError && <p className={styles.mapHint} role="status">{geoError === "outside"
          ? (en ? "The selected point is outside Georgia. Please place the pin within Georgia." : "არჩეული წერტილი საქართველოს ფარგლებს გარეთაა. დასვით პინი საქართველოში.")
          : (en ? "The address could not be found automatically — please enter it manually." : "მისამართი ავტომატურად ვერ მოიძებნა — შეიყვანეთ ხელით.")}</p>}
        {error && <p className={styles.formError}>{error}</p>}
        <button className={styles.saveBtn} onClick={handleSave} disabled={saving}>{saving ? (en ? "Saving..." : "ინახება...") : (en ? "Save" : "შენახვა")}</button>
      </div></div>}
    </div>
  );
}
