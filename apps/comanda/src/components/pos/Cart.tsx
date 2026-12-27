import { useState } from "react";
import { ArrowRight, Minus, Plus, ShoppingCart, Trash2, X } from "lucide-react";
import { Badge, Button, cn } from "@wearemobi/ui";
import { useCartStore } from "../../store/cart.store";
import { playRemove } from "../../lib/sounds";

export interface SettledOrder {
  payment_status?: string | null;
  retail_folio?: string;
  document_type?: string;
}

interface CartProps {
  onClose: () => void;
  onSend: () => void;
  sending: boolean;
  sendError: string;
  /** Operative order currently loaded into the cart (SPEC-KSAT4). */
  loadedOrder?: SettledOrder | null;
  variant?: "panel" | "drawer";
}

function money(value: number): string {
  return (value / 10000).toFixed(2);
}

export default function Cart({
  onClose,
  onSend,
  sending,
  sendError,
  loadedOrder,
  variant = "drawer",
}: CartProps) {
  const items = useCartStore((s) => s.items);
  const table = useCartStore((s) => s.table);
  const channel = useCartStore((s) => s.channel);
  const globalNotes = useCartStore((s) => s.globalNotes);
  const setTable = useCartStore((s) => s.setTable);
  const setChannel = useCartStore((s) => s.setChannel);
  const setGlobalNotes = useCartStore((s) => s.setGlobalNotes);
  const increment = useCartStore((s) => s.increment);
  const decrement = useCartStore((s) => s.decrement);
  const removeItem = useCartStore((s) => s.removeItem);
  const setNotes = useCartStore((s) => s.setNotes);

  const [noteDraft, setNoteDraft] = useState<Record<string, string>>({});

  const total = items.reduce((acc, i) => acc + Math.round((i.quantity * i.unitPrice) / 10000), 0);
  const itemCount = items.reduce((acc, i) => acc + i.quantity / 10000, 0);
  const isSettled = loadedOrder?.payment_status === "PAID";

  const content = (
    <div
      data-accent="kitchen"
      data-testid="comanda-cart"
      data-variant={variant}
      className={cn(
        variant === "panel"
          ? "flex h-full min-h-0 flex-col border-l border-border bg-card/40"
          : "flex max-h-[85vh] w-full flex-col rounded-t-3xl border-t border-border bg-card",
      )}
      onClick={variant === "drawer" ? (e) => e.stopPropagation() : undefined}
    >
      <div
        className={cn(
          "flex h-[52px] shrink-0 items-center justify-between border-b border-border px-4",
          variant === "panel" && "bg-card/80",
        )}
      >
        <div className="flex items-center gap-2">
          <ShoppingCart className="size-4 text-app-tint" aria-hidden="true" />
          <h2 className="text-sm font-bold tracking-tight text-foreground">Carrito</h2>
          {itemCount > 0 && (
            <Badge
              variant="secondary"
              className="px-2 py-0.5 text-[11px] font-semibold tabular-nums"
            >
              {itemCount}
            </Badge>
          )}
        </div>
        {variant === "drawer" ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar carrito"
            className="rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        <div className="mb-3 grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-medium text-muted-foreground">Mesa</span>
            <input
              value={table}
              onChange={(e) => setTable(e.target.value)}
              disabled={isSettled}
              aria-label="Mesa"
              className="h-9 rounded-lg border border-border bg-background px-2.5 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-app-tint/40 disabled:opacity-50"
              placeholder="Ej. 4"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-medium text-muted-foreground">Tipo</span>
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value as "DINE_IN" | "TAKEAWAY" | "DELIVERY")}
              disabled={isSettled}
              aria-label="Canal"
              className="h-9 rounded-lg border border-border bg-background px-2.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-app-tint/40 disabled:opacity-50"
            >
              <option value="DINE_IN">En mesa</option>
              <option value="TAKEAWAY">Para llevar</option>
              <option value="DELIVERY">Delivery</option>
            </select>
          </label>
        </div>

        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border py-10 text-center text-muted-foreground">
            <ShoppingCart className="size-6 opacity-40" aria-hidden="true" />
            <p className="text-xs">Agrega platillos para comenzar.</p>
          </div>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {items.map((item) => {
              const lineTotal = Math.round((item.quantity * item.unitPrice) / 10000);
              return (
                <li
                  key={item.sku}
                  className="rounded-xl border border-border bg-background p-3 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold leading-tight text-foreground">
                        {item.name}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                        <span className="font-mono">{item.sku}</span> · ${money(item.unitPrice)} c/u
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeItem(item.sku)}
                      disabled={isSettled}
                      aria-label={`Quitar ${item.name}`}
                      title="Quitar"
                      className="rounded-lg p-1 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <div className="inline-flex items-center rounded-lg border border-border bg-card p-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          decrement(item.sku);
                          playRemove();
                        }}
                        disabled={isSettled}
                        aria-label={`Disminuir ${item.name}`}
                        className="flex size-7 items-center justify-center rounded-md text-foreground transition-colors hover:bg-muted disabled:opacity-50"
                      >
                        <Minus className="size-3.5" aria-hidden="true" />
                      </button>
                      <span className="w-7 text-center text-sm font-medium tabular-nums text-foreground">
                        {item.quantity / 10000}
                      </span>
                      <button
                        type="button"
                        onClick={() => increment(item.sku)}
                        disabled={isSettled}
                        aria-label={`Aumentar ${item.name}`}
                        className="flex size-7 items-center justify-center rounded-md text-foreground transition-colors hover:bg-muted disabled:opacity-50"
                      >
                        <Plus className="size-3.5" aria-hidden="true" />
                      </button>
                    </div>
                    <span className="text-sm font-bold tabular-nums text-foreground">
                      ${money(lineTotal)}
                    </span>
                  </div>

                  <input
                    value={noteDraft[item.sku] ?? item.notes}
                    onChange={(e) => setNoteDraft((d) => ({ ...d, [item.sku]: e.target.value }))}
                    onBlur={() => setNotes(item.sku, noteDraft[item.sku] ?? item.notes)}
                    disabled={isSettled}
                    placeholder="Nota del ítem…"
                    aria-label={`Nota de ${item.name}`}
                    className="mt-2 h-8 w-full rounded-lg border border-border/70 bg-card px-2.5 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-app-tint/40 disabled:opacity-50"
                  />
                </li>
              );
            })}
          </ul>
        )}

        <textarea
          value={globalNotes}
          onChange={(e) => setGlobalNotes(e.target.value)}
          disabled={isSettled}
          placeholder="Notas generales de la comanda…"
          aria-label="Notas generales"
          className="mt-3 w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-app-tint/40 disabled:opacity-50"
          rows={2}
        />
      </div>

      <div className="border-t border-border bg-card p-4">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-muted-foreground">Total</span>
          <span className="text-lg font-bold tabular-nums text-app-tint">${money(total)}</span>
        </div>

        {isSettled ? (
          <div
            role="status"
            className="mt-3 flex flex-col gap-1 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3"
          >
            <Badge variant="emerald">Orden Liquidada en Caja</Badge>
            {loadedOrder?.retail_folio ? (
              <p className="text-xs text-muted-foreground">Folio: {loadedOrder.retail_folio}</p>
            ) : null}
            {loadedOrder?.document_type ? (
              <p className="text-xs text-muted-foreground">Documento: {loadedOrder.document_type}</p>
            ) : null}
          </div>
        ) : null}

        {sendError && (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {sendError}
          </p>
        )}

        <Button
          type="button"
          variant="accent"
          size="lg"
          onClick={onSend}
          disabled={sending || items.length === 0 || isSettled}
          className="mt-3 h-11 w-full rounded-xl font-semibold"
        >
          <span>{sending ? "Enviando…" : "Enviar a Cocina"}</span>
          {!sending && <ArrowRight className="size-4" aria-hidden="true" />}
        </Button>
      </div>
    </div>
  );

  if (variant === "panel") {
    return content;
  }

  return (
    <div
      data-accent="kitchen"
      className="fixed inset-0 z-40 flex items-end bg-black/60 lg:hidden"
      onClick={onClose}
    >
      {content}
    </div>
  );
}
