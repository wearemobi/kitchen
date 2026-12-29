import { useEffect, useMemo, useState } from "react";
import { Receipt, RefreshCw, Search, UtensilsCrossed, X } from "lucide-react";
import { formatScaledMoney } from "@wearemobi/money";
import { formatFullDateTime, formatRelativeTime } from "@wearemobi/satellite";
import { Button, Input, cn } from "@wearemobi/ui";
import { listOpenOrders } from "../../lib/api";
import OrderPaymentDialog from "./OrderPaymentDialog";

type ListedOrder = NonNullable<
  Awaited<ReturnType<typeof listOpenOrders>>["items"]
>[number];

/**
 * `document_type` is returned by the fiscal checkout link (SPEC-W80f) and may
 * be present on hydrated order payloads even though the generated OpenAPI
 * Order schema does not expose it yet.
 */
export type OpenOrder = ListedOrder & {
  document_type?: string;
  dte_status?: string;
  control_number?: string | null;
};

interface OpenOrdersDialogProps {
  onClose: () => void;
  onLoadOrder?: (order: OpenOrder) => void;
}

function orderFolio(order: OpenOrder): string {
  const display = order.display_id?.trim();
  if (display) return display.startsWith("#") ? display : `#${display}`;
  return `#${(order.id ?? "").slice(0, 8)}`;
}

function formatTableLabel(notes?: string | null): string {
  const raw = (notes ?? "").trim();
  if (!raw) return "";
  return raw.replace(/^Mesa:\s*/i, "").replace(/\.$/, "").trim();
}

function paymentStatusLabel(status?: string | null): string {
  const normalized = (status ?? "").trim().toUpperCase();
  if (normalized === "PAID") return "Pagada";
  if (normalized === "UNPAID") return "Pendiente";
  return status?.trim() || "Sin estado";
}

export default function OpenOrdersDialog({
  onClose,
  onLoadOrder,
}: OpenOrdersDialogProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [orders, setOrders] = useState<OpenOrder[]>([]);
  const [search, setSearch] = useState("");
  const [payingOrder, setPayingOrder] = useState<OpenOrder | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    listOpenOrders()
      .then((page) => {
        if (!cancelled) setOrders((page.items ?? []) as OpenOrder[]);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const filteredOrders = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return orders;
    return orders.filter((order) => {
      const folio = orderFolio(order).toLowerCase();
      const note = formatTableLabel(order.notes).toLowerCase();
      return folio.includes(query) || note.includes(query);
    });
  }, [orders, search]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Órdenes abiertas"
      data-accent="kitchen"
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[2px]"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex h-dvh w-full max-w-full flex-col overflow-hidden border-l border-border bg-card text-foreground shadow-xl sm:max-w-lg">
        <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <Receipt className="size-4 shrink-0 text-app-tint" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="truncate text-base font-bold leading-tight">
                Órdenes abiertas
              </h2>
              <p className="text-xs text-muted-foreground">
                {orders.length === 1
                  ? "1 comanda pendiente de cobro"
                  : `${orders.length} comandas abiertas`}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => setRefreshKey((key) => key + 1)}
              disabled={loading}
              aria-label="Actualizar órdenes"
              className="size-8 px-0"
            >
              <RefreshCw
                className={cn("size-4", loading && "animate-spin")}
                aria-hidden="true"
              />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={onClose}
              aria-label="Cerrar órdenes"
              className="size-8 px-0"
            >
              <X className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </div>

        <div className="border-b border-border px-4 py-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por folio o mesa…"
              aria-label="Buscar orden abierta"
              className="pl-9"
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
          {loading && (
            <p className="animate-pulse text-sm text-muted-foreground">
              Cargando órdenes…
            </p>
          )}
          {error && !loading && (
            <div className="flex flex-col items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-6 text-center text-sm text-destructive">
              <span>{error}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setRefreshKey((key) => key + 1)}
              >
                Reintentar
              </Button>
            </div>
          )}
          {!loading && !error && filteredOrders.length === 0 && (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-border bg-muted/30 p-8 text-center">
              <Receipt className="size-6 text-muted-foreground" aria-hidden="true" />
              <p className="text-sm font-medium">
                {orders.length === 0
                  ? "No hay órdenes abiertas."
                  : "Sin resultados para tu búsqueda."}
              </p>
            </div>
          )}

          {!loading && !error && filteredOrders.length > 0 && (
            <ul className="flex flex-col gap-2.5">
              {filteredOrders.map((order) => {
                const isPaid = order.payment_status === "PAID";
                const tableLabel = formatTableLabel(order.notes);
                const relativeTime = order.created_at
                  ? formatRelativeTime(order.created_at)
                  : "";
                const fullDateTime = order.created_at
                  ? formatFullDateTime(order.created_at)
                  : "";
                return (
                  <li
                    key={order.id}
                    className="flex flex-col gap-2.5 rounded-xl border border-border bg-background p-3.5 text-sm transition-colors"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="font-mono text-sm font-semibold text-foreground">
                        {orderFolio(order)}
                      </span>
                      <span className="shrink-0 font-mono text-sm font-bold tabular-nums text-foreground">
                        {formatScaledMoney(order.total_amount ?? 0)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                      <span className="inline-flex min-w-0 items-center gap-1.5">
                        <UtensilsCrossed className="size-3 shrink-0" aria-hidden="true" />
                        {tableLabel && (
                          <>
                            <span className="truncate font-medium text-foreground/75">
                              {tableLabel}
                            </span>
                            <span aria-hidden="true" className="text-muted-foreground/50">
                              ·
                            </span>
                          </>
                        )}
                        <span
                          className={cn(
                            "font-medium",
                            isPaid
                              ? "text-emerald-700 dark:text-emerald-400"
                              : "text-amber-700 dark:text-amber-400"
                          )}
                        >
                          {paymentStatusLabel(order.payment_status)}
                        </span>
                      </span>
                      {relativeTime && (
                        <span
                          className="shrink-0"
                          title={fullDateTime || undefined}
                        >
                          {relativeTime}
                        </span>
                      )}
                    </div>

                    {isPaid ? (
                      <div
                        role="status"
                        className="flex flex-col items-start gap-0.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-2 text-xs"
                      >
                        <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                          Liquidada en Caja
                        </span>
                        {order.document_type === "NONE" ||
                        (order.dte_status ?? "").toUpperCase() === "PENDING" ? (
                          <span className="inline-flex w-fit items-center rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                            Ticket · Pendiente DTE
                          </span>
                        ) : null}
                        {order.retail_folio ? (
                          <span className="text-muted-foreground">
                            Folio: {order.retail_folio}
                          </span>
                        ) : null}
                        {order.document_type && order.document_type !== "NONE" ? (
                          <span className="text-muted-foreground">
                            Documento: {order.document_type}
                          </span>
                        ) : null}
                      </div>
                    ) : null}

                    <div className="flex justify-end pt-0.5">
                      <Button
                        type="button"
                        variant={isPaid ? "secondary" : "default"}
                        size="sm"
                        disabled={isPaid}
                        className={cn(
                          !isPaid &&
                            "bg-app-tint text-app-tint-foreground hover:opacity-95"
                        )}
                        onClick={() => {
                          onLoadOrder?.(order);
                          if (!isPaid) setPayingOrder(order);
                        }}
                      >
                        Cobrar
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {payingOrder ? (
          <OrderPaymentDialog
            order={payingOrder}
            onClose={() => setPayingOrder(null)}
            onCompleted={() => setRefreshKey((key) => key + 1)}
          />
        ) : null}
      </div>
    </div>
  );
}
