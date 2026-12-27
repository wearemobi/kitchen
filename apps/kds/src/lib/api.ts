import { createMobiApiClient, type paths } from "@wearemobi/api";
import type { Cashier, PinLoginResponse } from "@wearemobi/satellite";
import { useAuthStore } from "../store/auth";

export const TENANT_STORAGE_KEY = "ware-kds.tenant";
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
    // restricted storage: selection remains in component state
  }
}

export async function fetchBusinesses(): Promise<Business[]> {
  const { data, error } = await (
    api as unknown as {
      GET: (
        url: string,
        opts: { params: { header: { "X-Tenant-Id": string } } },
      ) => Promise<{ data?: Business[] | { items?: Business[] }; error?: unknown }>;
    }
  ).GET("/v1/orders/businesses", {
    params: { header: { "X-Tenant-Id": resolveTenantId() } },
  });
  if (error) {
    throw new Error("No se pudieron cargar los negocios del tenant.");
  }
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.items)) return data.items;
  return [];
}

/** `?b=` wins, then the persisted selection, then the first business. */
export async function resolveBusinessId(preferredId?: string): Promise<string> {
  const tenantId = resolveTenantId();
  const preferred = (preferredId ?? urlBusinessId()).trim();
  const businesses = await fetchBusinesses();
  const chosen =
    businesses.find((business) => business.id === preferred)?.id ??
    businesses.find((business) => business.id === storedBusinessId(tenantId))?.id ??
    businesses[0]?.id;
  if (!chosen) {
    throw new Error("No se encontró un negocio configurado para este tenant.");
  }
  storeBusinessId(chosen, tenantId);
  return chosen;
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

export type BoardResponse =
  paths["/v1/kitchen/board"]["get"]["responses"]["200"]["content"]["application/json"];

export type Station = NonNullable<BoardResponse["stations"]>[number];

export type Ticket = NonNullable<Station["tickets"]>[number];

export type TicketItem = NonNullable<Ticket["items"]>[number];

export type TicketTransition = NonNullable<Ticket["available_transitions"]>[number];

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

export async function fetchBoard(businessId?: string | null): Promise<BoardResponse> {
  const business = (businessId ?? "").trim();
  const { data, error } = await api.GET("/v1/kitchen/board", {
    params: {
      header: { "X-Tenant-Id": resolveTenantId() },
      query: business ? { business_id: business } : {},
    },
  });
  if (error || !data) {
    throw new Error("No fue posible cargar el tablero de cocina.");
  }
  return data;
}

export async function fireTransition(
  ticketId: string,
  actionKey: string,
  operatorId: string,
  operatorName: string,
): Promise<void> {
  const { error } = await api.POST("/v1/kitchen/tickets/{id}/transitions", {
    params: { path: { id: ticketId }, header: { "X-Tenant-Id": resolveTenantId() } },
    body: { action_key: actionKey, operator_id: operatorId, operator_name: operatorName },
  });
  if (error) {
    throw new Error("La transición fue rechazada por el servidor.");
  }
}
