import { api, resolveTenantId } from "./api";

/**
 * Reads the opt-in `allow_deferred_dte` policy from the tenant organization.
 * Fails closed (`false`) on network errors, missing data, or absent field.
 */
export async function fetchAllowDeferredDte(): Promise<boolean> {
  try {
    const { data, error } = await api.GET("/v1/organization", {
      params: { header: { "X-Tenant-Id": resolveTenantId() } },
    });
    if (error || !data) return false;
    const metadata = (
      data as unknown as { fiscal_metadata?: Record<string, unknown> }
    ).fiscal_metadata;
    return metadata?.allow_deferred_dte === true;
  } catch {
    return false;
  }
}
