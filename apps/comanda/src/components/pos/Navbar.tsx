import { ClipboardList, Search, UtensilsCrossed } from "lucide-react";
import { SatelliteHeader } from "@wearemobi/satellite";
import { Button, Input, cn, type ThemeMode } from "@wearemobi/ui";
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
      title="MobiWare Comanda"
      tenantId={resolveTenantId()}
      icon={<UtensilsCrossed className="size-4" aria-hidden="true" />}
      businesses={businesses}
      activeBusinessId={activeBusinessId}
      onBusinessChange={onBusinessChange}
      metrics={[
        {
          label: "Mesa",
          value: table,
        },
        {
          label: "Carrito",
          value: cartCount,
          valueClassName: cartCount > 0 ? "text-emerald-600 dark:text-emerald-400" : undefined,
          className: "lg:hidden",
        },
      ]}
      operatorName={operatorName}
      actions={
        <Button variant="outline" size="xs" onClick={onOpenOrders} className="h-7 gap-1.5">
          <ClipboardList className="size-3.5" aria-hidden="true" />
          <span>Órdenes</span>
        </Button>
      }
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
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder="Buscar platillo…"
            className="pl-9 focus-visible:ring-accent-brand"
          />
        </div>
      }
    />
  );
}
