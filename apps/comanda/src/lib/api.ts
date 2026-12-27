import { createMobiApiClient, type paths } from "@wearemobi/api";
import type { Cashier, PinLoginResponse } from "@wearemobi/satellite";
import { useAuthStore } from "../store/auth";

export const TENANT_STORAGE_KEY = "ware-comanda.tenant";
const DEFAULT_TENANT_ID = "tenant_demo_sv";
const LOGIN_PIN_PATH = "/v1/auth/login-pin";

/** True when the request targets the PIN login endpoint itself. */
function isPinLoginRequest(url: string): boolean {
  try {
    return new URL(url).pathname === LOGIN_PIN_PATH;
  } catch {
    return url.split("?")[0].endsWith(LOGIN_PIN_PATH);
  }
}

/** Resolves the active tenant from `?t`/`?tenant`/`?tenant_id`, storage, or default. */
export function resolveTenantId(storageKey = TENANT_STORAGE_KEY): string {
  if (typeof window === "undefined") {
    return DEFAULT_TENANT_ID;
  }
  const params = new URLSearchParams(window.location.search);
  const fromQuery = params.get("t") ?? params.get("tenant") ?? params.get("tenant_id");
  if (fromQuery && fromQuery.trim() !== "") {
    const clean = fromQuery.trim();
    window.localStorage.setItem(storageKey, clean);
    return clean;
  }
  const fromStorage = window.localStorage.getItem(storageKey);
  if (fromStorage && fromStorage.trim() !== "") {
    return fromStorage.trim();
  }
  return DEFAULT_TENANT_ID;
}

export function createApiClient(options: {
  resolveTenantId: () => string;
  getToken: () => string | null;
  onUnauthorized?: () => void;
  baseUrl?: string;
}) {
  const envBaseUrl = (
    import.meta as unknown as { env?: { VITE_API_BASE_URL?: string } }
  ).env?.VITE_API_BASE_URL;

  const baseUrl = options.baseUrl ?? envBaseUrl ?? "https://api.mobiware.app";

  const client = createMobiApiClient({
    baseUrl,
    getToken: options.getToken,
    getTenantId: options.resolveTenantId,
  });

  let lastRejectedToken: string | null = null;

  client.use({
    onResponse({ request, response }) {
      if (response.status !== 401) {
        return response;
      }
      // A rejected PIN must surface as "PIN incorrecto", not as a session
      // expiry: the login screen intentionally holds no token.
      if (isPinLoginRequest(request.url)) {
        return response;
      }
      const token = options.getToken();
      if (!token || token === lastRejectedToken) {
        return response;
      }
      // Several requests may be in flight when the session dies; notify once
      // per token so polling cannot trigger repeated logout cascades.
      lastRejectedToken = token;
      options.onUnauthorized?.();
      return response;
    },
  });

  return client;
}

export const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ??
  (import.meta.env.MODE === "development" ? "" : "https://api.mobiware.app");

export const api = createApiClient({
  resolveTenantId,
  getToken: () => useAuthStore.getState().token,
  onUnauthorized: () => useAuthStore.getState().logout(),
  baseUrl: API_BASE_URL,
});

export type { Cashier, PinLoginResponse };

export interface KitchenMenu {
  id?: string;
  business_id?: string;
  name?: string;
  description?: string;
  emoji?: string;
  start_time?: string | null;
  end_time?: string | null;
  status?: "ACTIVE" | "INACTIVE";
  sort_order?: number;
}

export interface KitchenMenuItem {
  id?: string;
  business_id?: string;
  sku?: string;
  name?: string;
  description?: string;
  category_id?: string | null;
  category_name?: string | null;
  emoji?: string;
  image_file_id?: string | null;
  prep_time_minutes?: number;
  effective_price?: number;
  effective_price_usd?: number;
  status?: "ACTIVE" | "INACTIVE" | "OUT_OF_STOCK";
  sort_order?: number;
  station_name?: string | null;
  menu_ids?: string[];
}

export type Order = paths["/v1/orders"]["post"]["responses"]["201"]["content"]["application/json"];

type LooseGetClient = {
  GET: (
    url: string,
    options: {
      params: {
        header: { "X-Tenant-Id": string };
        query: Record<string, string | number | boolean | undefined>;
      };
    },
  ) => Promise<{ data?: unknown; error?: unknown }>;
};

const looseGetApi = api as unknown as LooseGetClient;
const vaultImageCache = new Map<string, string>();

function normalizeList<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === "object") {
    const items = (data as { items?: unknown }).items;
    if (Array.isArray(items)) return items as T[];
  }
  return [];
}

export async function fetchCashiers(): Promise<Cashier[]> {
  const { data, error } = await api.GET("/v1/auth/cashiers", {
    params: { header: { "X-Tenant-Id": resolveTenantId() } },
  });
  if (error || !data) {
    throw new Error("No fue posible cargar los operadores de este tenant.");
  }
  return data.cashiers ?? [];
}

export async function loginWithPin(username: string, pin: string): Promise<PinLoginResponse> {
  const { data, error, response } = await api.POST("/v1/auth/login-pin", {
    params: { header: { "X-Tenant-Id": resolveTenantId() } },
    body: { username, pin },
  });
  if (error || !data) {
    const rawDetail =
      error && typeof error === "object" && "detail" in error && typeof error.detail === "string"
        ? error.detail
        : "";
    const detailLower = rawDetail.toLowerCase();
    const detail =
      response.status === 423 ||
      response.status === 429 ||
      detailLower.includes("locked")
        ? "Cuenta bloqueada temporalmente por intentos fallidos."
        : response.status === 403
          ? rawDetail || "Este operador no está activo o no tiene permiso."
          : response.status === 401
            ? "PIN incorrecto para este operador."
            : rawDetail || "No fue posible iniciar sesión.";
    throw new Error(detail);
  }
  return data;
}

export interface FetchKitchenMenuItemsOptions {
  activeNow?: boolean;
  menuId?: string;
  categoryId?: string;
  search?: string;
}

export async function fetchKitchenMenuItems(
  businessId: string,
  options: FetchKitchenMenuItemsOptions = {},
): Promise<KitchenMenuItem[]> {
  const query: Record<string, string | number | boolean | undefined> = {
    business_id: businessId,
    active_now: options.activeNow ?? true,
  };
  if (options.menuId) query.menu_id = options.menuId;
  if (options.categoryId) query.category_id = options.categoryId;
  if (options.search) query.search = options.search;

  const { data, error } = await looseGetApi.GET("/v1/kitchen/menu-items", {
    params: { header: { "X-Tenant-Id": resolveTenantId() }, query },
  });
  if (error || !data) {
    throw new Error("No fue posible cargar el menú de cocina.");
  }
  return normalizeList<KitchenMenuItem>(data);
}

export async function fetchKitchenMenus(businessId: string): Promise<KitchenMenu[]> {
  const { data, error } = await looseGetApi.GET("/v1/kitchen/menus", {
    params: {
      header: { "X-Tenant-Id": resolveTenantId() },
      query: { business_id: businessId },
    },
  });
  if (error || !data) {
    throw new Error("No fue posible cargar los menús de cocina.");
  }
  return normalizeList<KitchenMenu>(data);
}

export async function fetchVaultDownloadUrl(fileId: string): Promise<string> {
  const cached = vaultImageCache.get(fileId);
  if (cached) return cached;

  const { data, error } = await looseGetApi.GET(`/v1/vault/files/${encodeURIComponent(fileId)}`, {
    params: { header: { "X-Tenant-Id": resolveTenantId() }, query: {} },
  });
  const downloadUrl =
    data && typeof data === "object" ? (data as { download_url?: unknown }).download_url : undefined;
  if (error || typeof downloadUrl !== "string" || !downloadUrl) {
    throw new Error("No fue posible cargar la foto del platillo.");
  }
  vaultImageCache.set(fileId, downloadUrl);
  return downloadUrl;
}

const businessIdCache = new Map<string, string>();

export interface Business {
  id?: string;
  tenant_id?: string;
  name?: string;
  display_prefix?: string;
  status?: "ACTIVE" | "INACTIVE";
}

export const BUSINESS_STORAGE_PREFIX = "ware-kitchen.businessId.";

export function urlBusinessId(): string {
  if (typeof window === "undefined") return "";
  try {
    return (new URLSearchParams(window.location.search).get("b") ?? "").trim();
  } catch {
    return "";
  }
}

export function storedBusinessId(tenantId = resolveTenantId()): string {
  if (!tenantId) return "";
  try {
    return (window.localStorage.getItem(`${BUSINESS_STORAGE_PREFIX}${tenantId}`) ?? "").trim();
  } catch {
    return "";
  }
}

export function storeBusinessId(businessId: string, tenantId = resolveTenantId()): void {
  if (!tenantId) return;
  try {
    if (businessId) {
      window.localStorage.setItem(`${BUSINESS_STORAGE_PREFIX}${tenantId}`, businessId);
    } else {
      window.localStorage.removeItem(`${BUSINESS_STORAGE_PREFIX}${tenantId}`);
    }
  } catch {
    // restricted storage: in-memory cache still applies
  }
}

export async function fetchBusinesses(): Promise<Business[]> {
  const tenantId = resolveTenantId();
  const { data, error } = await (
    api as unknown as {
      GET: (
        url: string,
        opts: { params: { header: { "X-Tenant-Id": string } } },
      ) => Promise<{ data?: Business[] | { items?: Business[] }; error?: unknown }>;
    }
  ).GET("/v1/orders/businesses", {
    params: { header: { "X-Tenant-Id": tenantId } },
  });
  if (error) {
    throw new Error("No se pudieron cargar los negocios del tenant.");
  }
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.items)) return data.items;
  return [];
}

/**
 * Resolves the active business honouring `?b=<business_id>` (SPEC-KSAT3),
 * then the per-tenant persisted selection, then the first business.
 */
export async function resolveBusinessId(preferredId?: string): Promise<string> {
  const envBusinessId = (import.meta.env.VITE_BUSINESS_ID as string | undefined)?.trim();
  if (envBusinessId) {
    return envBusinessId;
  }

  const tenantId = resolveTenantId();
  const preferred = (preferredId ?? urlBusinessId()).trim();
  const businesses = await fetchBusinesses();
  const chosen =
    businesses.find((business) => business.id === preferred)?.id ??
    businesses.find((business) => business.id === businessIdCache.get(tenantId))?.id ??
    businesses.find((business) => business.id === storedBusinessId(tenantId))?.id ??
    businesses[0]?.id;

  if (!chosen) {
    throw new Error("No se encontró un negocio configurado para este tenant.");
  }
  businessIdCache.set(tenantId, chosen);
  storeBusinessId(chosen, tenantId);
  return chosen;
}

export async function createOrder(payload: {
  business_id: string;
  request_id: string;
  order_type: "DINE_IN" | "TAKEAWAY" | "DELIVERY" | "ECOMMERCE" | "CALL_CENTER";
  source_channel: "POS" | "WEB" | "KIOSK" | "PHONE" | "API";
  app_id?: string;
  notes?: string;
  items: { sku: string; name: string; quantity: number; unit_price: number; notes?: string }[];
}): Promise<Order> {
  const { data, error } = await api.POST("/v1/orders", {
    params: { header: { "X-Tenant-Id": resolveTenantId() } },
    body: payload,
  });
  if (error || !data) {
    throw new Error("No fue posible enviar la comanda a cocina.");
  }
  return data;
}

export async function listOpenOrders(): Promise<
  paths["/v1/orders"]["get"]["responses"]["200"]["content"]["application/json"]
> {
  const { data, error } = await api.GET("/v1/orders", {
    params: { header: { "X-Tenant-Id": resolveTenantId() }, query: { status: "PENDING", size: 50 } },
  });
  if (error || !data) {
    throw new Error("No fue posible cargar las órdenes abiertas.");
  }
  return data;
}

export async function dispatchOrderToKitchen(orderId: string, businessId: string): Promise<void> {
  const { error } = await api.POST("/v1/kitchen/tickets", {
    params: { header: { "X-Tenant-Id": resolveTenantId() } },
    body: { order_id: orderId, business_id: businessId },
  });
  if (error) {
    throw new Error("Orden creada, pero no fue posible despacharla a las estaciones de cocina.");
  }
}
