import { ClipboardList, Search, UtensilsCrossed } from "lucide-react";
import { SatelliteHeader } from "@wearemobi/satellite";
import { Badge, Input, cn, type ThemeMode } from "@wearemobi/ui";
import { resolveTenantId, type Business } from "../../lib/api";
import { useAuthStore } from "../../store/auth";

export type ComandaColumnCount = 2 | 3 | 4 | 6;
export type ComandaFontScale = "sm" | "base" | "lg";

interface NavbarProps {
  search: string;
  onSearch: (value: string) => void;
  onOpenOrders: () => void;
  table: string;
  cartCount?: number;
  columns?: ComandaColumnCount;
  onColumnsChange?: (columns: ComandaColumnCount) => void;
  fontScale?: ComandaFontScale;
  onFontScaleChange?: (scale: ComandaFontScale) => void;
  theme?: ThemeMode;
  onToggleTheme?: () => void;
  businesses?: Business[];
  activeBusinessId?: string;
  onBusinessChange?: (businessId: string) => void;
}

export default function Navbar({
  search,
  onSearch,
  onOpenOrders,
  table,
  cartCount = 0,
  columns = 3,
  onColumnsChange,
  fontScale = "base",
  onFontScaleChange,
  theme,
  onToggleTheme,
  businesses = [],
  activeBusinessId = "",
  onBusinessChange = () => {},
}: NavbarProps) {
  const operatorName = useAuthStore((s) => s.operatorName) || "Mesero";
  const logout = useAuthStore((s) => s.logout);
  const hasViewOptions = Boolean(onColumnsChange || onFontScaleChange);

  return (
    <SatelliteHeader
      title="Comanda"
      tenantId={resolveTenantId()}
      icon={<UtensilsCrossed className="size-4" aria-hidden="true" />}
      businesses={businesses}
      activeBusinessId={activeBusinessId}
      onBusinessChange={onBusinessChange}
      operatorName={operatorName}
      viewOptions={
        hasViewOptions ? (
          <>
            {onColumnsChange && (
              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-medium text-muted-foreground">
                  Columnas del menú
                </span>
                <div className="grid grid-cols-4 gap-1 rounded-lg border border-border bg-muted/60 p-0.5 text-xs">
                  {([2, 3, 4, 6] as ComandaColumnCount[]).map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => onColumnsChange(n)}
                      aria-pressed={columns === n}
                      className={cn(
                        "rounded-md py-1 font-semibold transition-colors",
                        columns === n
                          ? "bg-accent-brand text-accent-brand-foreground"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {onFontScaleChange && (
              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-medium text-muted-foreground">
                  Escala de texto
                </span>
                <div className="grid grid-cols-3 gap-1 rounded-lg border border-border bg-muted/60 p-0.5 text-xs">
                  {(["sm", "base", "lg"] as ComandaFontScale[]).map((size) => (
                    <button
                      key={size}
                      type="button"
                      onClick={() => onFontScaleChange(size)}
                      aria-pressed={fontScale === size}
                      className={cn(
                        "rounded-md py-1 font-semibold transition-colors",
                        fontScale === size
                          ? "bg-accent-brand text-accent-brand-foreground"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                    >
                      {size === "sm" ? "A-" : size === "lg" ? "A+" : "A"}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : undefined
      }
      theme={theme}
      onToggleTheme={onToggleTheme}
      onLogout={logout}
      bottomSlot={
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={search}
              onChange={(e) => onSearch(e.target.value)}
              placeholder="Buscar platillo…"
              className="h-10 pl-9 focus-visible:ring-accent-brand"
            />
          </div>
          <div className="flex items-center justify-between gap-2 sm:shrink-0 sm:justify-end">
            <div className="flex items-center gap-1.5 text-xs">
              <Badge
                variant="secondary"
                className="gap-1 border-transparent bg-muted/60 px-2.5 py-1 font-normal text-muted-foreground tabular-nums"
              >
                <span>Mesa:</span>
                <strong className="font-semibold text-foreground">{table}</strong>
              </Badge>
              <Badge
                variant="secondary"
                className="gap-1 border-transparent bg-muted/60 px-2.5 py-1 font-normal text-muted-foreground tabular-nums lg:hidden"
              >
                <span>Carrito:</span>
                <strong
                  className={cn(
                    "font-semibold text-foreground",
                    cartCount > 0 && "text-emerald-600 dark:text-emerald-400",
                  )}
                >
                  {cartCount}
                </strong>
              </Badge>
            </div>
            <button
              type="button"
              onClick={onOpenOrders}
              aria-label="Órdenes"
              title="Órdenes abiertas"
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-border/70 bg-background px-3 text-xs font-medium text-foreground/85 transition-colors hover:bg-muted/70 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-app-tint/40"
            >
              <ClipboardList className="size-4" aria-hidden="true" />
              <span>Órdenes</span>
            </button>
          </div>
        </div>
      }
    />
  );
}
