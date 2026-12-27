import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, ChefHat, History, LayoutGrid, RefreshCw } from "lucide-react";
import { SatelliteHeader } from "@wearemobi/satellite";
import { Badge, cn, type ThemeMode } from "@wearemobi/ui";
import { fetchBoard, fetchBusinesses, fireTransition, resolveTenantId, storeBusinessId, storedBusinessId, urlBusinessId, type BoardResponse, type Business, type Station, type Ticket, type TicketTransition } from "../../lib/api";
import { useAuthStore } from "../../store/auth";
import { consolidateItems, detectNewTicketIds, resolveBoardRefreshSelection, stationStartTime } from "../../lib/board";
import { playNewTicketChime, playTransitionSound } from "../../lib/sounds";
import TicketCard from "./TicketCard";
import StationTimer from "./StationTimer";
import ConsolidatedBar from "./ConsolidatedBar";

const POLL_INTERVAL_MS = 5000;

type ColumnCount = 2 | 3 | 4 | 6;
type FontScale = "sm" | "base" | "lg";

const COLUMN_CLASSES: Record<ColumnCount, string> = {
  2: "sm:grid-cols-2",
  3: "sm:grid-cols-2 xl:grid-cols-3",
  4: "sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4",
  6: "sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6",
};

const FONT_ZOOM: Record<FontScale, number> = { sm: 0.9, base: 1, lg: 1.15 };

interface KdsScreenProps {
  pollIntervalMs?: number;
  theme?: ThemeMode;
  onToggleTheme?: () => void;
}

export default function KdsScreen({
  pollIntervalMs = POLL_INTERVAL_MS,
  theme,
  onToggleTheme,
}: KdsScreenProps) {
  const token = useAuthStore((s) => s.token);
  const operatorName = useAuthStore((s) => s.operatorName);
  const operatorId = useAuthStore((s) => s.operatorId);
  const logout = useAuthStore((s) => s.logout);

  const [board, setBoard] = useState<BoardResponse | null>(null);
  const [error, setError] = useState("");
  const [activeStationId, setActiveStationId] = useState("");
  const [busyTicketId, setBusyTicketId] = useState("");
  const seenTicketIds = useRef<Set<string>>(new Set());
  const hasLoadedBoard = useRef(false);
  const activeStationIdRef = useRef(activeStationId);
  activeStationIdRef.current = activeStationId;
  const [highlightedStationIds, setHighlightedStationIds] = useState<Set<string>>(() => new Set());
  const [columns, setColumns] = useState<ColumnCount>(() => {
    const saved = Number(window.localStorage.getItem("ware-kds.columns"));
    return ([2, 3, 4, 6] as number[]).includes(saved) ? (saved as ColumnCount) : 3;
  });
  const [fontScale, setFontScale] = useState<FontScale>(() => {
    const saved = window.localStorage.getItem("ware-kds.fontScale");
    return saved === "sm" || saved === "lg" ? saved : "base";
  });
  const [showCompleted, setShowCompleted] = useState(false);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [businessId, setBusinessId] = useState(urlBusinessId);

  useEffect(() => {
    let cancelled = false;
    fetchBusinesses()
      .then((list) => {
        if (cancelled) return;
        setBusinesses(list);
        const chosen =
          list.find((business) => business.id === businessId)?.id ??
          list.find((business) => business.id === storedBusinessId())?.id ??
          list[0]?.id ??
          "";
        if (chosen) {
          setBusinessId(chosen);
          storeBusinessId(chosen);
        }
      })
      .catch(() => {
        // The board stays on its error/retry path if the list cannot load.
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleBusinessChange(nextBusinessId: string) {
    setBusinessId(nextBusinessId);
    storeBusinessId(nextBusinessId);
  }

  const refresh = useCallback(async () => {
    // kitchen#1: after a 401 the shared interceptor clears the session; never
    // fire another polling request with the dead token.
    if (!useAuthStore.getState().token) return;
    if (!businessId) return;
    try {
      const next = await fetchBoard(businessId);
      const stations = next.stations ?? [];
      const isFirstLoad = !hasLoadedBoard.current;
      hasLoadedBoard.current = true;
      const fresh = detectNewTicketIds(seenTicketIds.current, stations);
      for (const station of stations) {
        for (const ticket of station.tickets ?? []) {
          if (ticket.id) seenTicketIds.current.add(ticket.id);
        }
      }
      if (fresh.length > 0 && seenTicketIds.current.size > fresh.length) {
        playNewTicketChime();
      }
      setBoard(next);

      // SPEC-KSAT8: no interrumpir una estación ocupada; solo saltar si está vacía.
      const { nextActiveStationId, highlightStationIds } = resolveBoardRefreshSelection({
        stations,
        currentStationId: activeStationIdRef.current,
        freshTicketIds: fresh,
        isFirstLoad,
      });
      setActiveStationId(nextActiveStationId);
      if (highlightStationIds.length > 0) {
        setHighlightedStationIds((prev) => new Set([...prev, ...highlightStationIds]));
      }
      setError("");
    } catch (err) {
      // The 401 interceptor already logged the operator out; surfacing
      // "reintentando automáticamente" here would trap them in a dead board.
      if (!useAuthStore.getState().token) return;
      setError(err instanceof Error ? err.message : "Error de conexión con wared.");
    }
  }, [businessId]);

  useEffect(() => {
    if (!token) return;
    void refresh();
    const interval = window.setInterval(() => void refresh(), pollIntervalMs);
    return () => window.clearInterval(interval);
  }, [refresh, pollIntervalMs, token]);

  useEffect(() => {
    window.localStorage.setItem("ware-kds.columns", String(columns));
  }, [columns]);

  useEffect(() => {
    window.localStorage.setItem("ware-kds.fontScale", fontScale);
  }, [fontScale]);

  const stations: Station[] = board?.stations ?? [];
  const allStation: Station = {
    id: "__all__",
    name: "Todas",
    icon: "",
    view_type: "queue",
    tickets: stations.flatMap((s) => s.tickets ?? []),
  } as Station;
  const navStations: Station[] = stations.length > 0 ? [allStation, ...stations] : stations;
  const activeStation = navStations.find((s) => s.id === activeStationId);
  const tickets = activeStation?.tickets ?? [];
  const completedCount = tickets.filter(
    (t) => t.status === "COMPLETED" || t.status === "CANCELLED",
  ).length;
  const visibleTickets = showCompleted
    ? tickets
    : tickets.filter((t) => t.status !== "COMPLETED" && t.status !== "CANCELLED");

  const consolidated = useMemo(() => consolidateItems(tickets), [tickets]);

  function handleStationSelect(stationId: string) {
    setActiveStationId(stationId);
    setHighlightedStationIds((prev) => {
      if (stationId === "__all__") return new Set();
      if (!prev.has(stationId)) return prev;
      const next = new Set(prev);
      next.delete(stationId);
      return next;
    });
  }

  async function handleTransition(ticket: Ticket, transition: TicketTransition) {
    if (!ticket.id || !transition.action_key) return;
    setBusyTicketId(ticket.id);
    try {
      await fireTransition(ticket.id, transition.action_key, operatorId, operatorName);
      playTransitionSound();
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No fue posible ejecutar la transición.");
    } finally {
      setBusyTicketId("");
    }
  }

  return (
    <div className="flex h-full flex-col bg-background text-foreground">
      <SatelliteHeader
        title="Cocina"
        tenantId={resolveTenantId()}
        icon={<ChefHat className="size-4" aria-hidden="true" />}
        businesses={businesses}
        activeBusinessId={businessId}
        onBusinessChange={handleBusinessChange}
        operatorName={operatorName}
        bottomSlot={
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <div className="flex flex-col gap-0.5">
                <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                  Pendientes
                </span>
                <strong className="text-lg font-bold leading-none tabular-nums text-amber-600 dark:text-amber-400">
                  {board?.stats?.pending_tickets ?? 0}
                </strong>
              </div>
              <span aria-hidden="true" className="h-7 w-px shrink-0 bg-border" />
              <div className="flex flex-col gap-0.5">
                <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                  En prep
                </span>
                <strong className="text-lg font-bold leading-none tabular-nums text-emerald-600 dark:text-emerald-400">
                  {board?.stats?.in_progress_tickets ?? 0}
                </strong>
              </div>
              <span aria-hidden="true" className="h-7 w-px shrink-0 bg-border" />
              <div className="flex flex-col gap-0.5">
                <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                  Prom
                </span>
                <strong className="text-lg font-bold leading-none tabular-nums text-foreground">
                  {(board?.stats?.avg_prep_time_minutes ?? 0).toFixed(1)}m
                </strong>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:shrink-0">
              {completedCount > 0 && (
                <button
                  type="button"
                  aria-pressed={showCompleted}
                  title={showCompleted ? "Ocultar órdenes completadas" : "Ver órdenes completadas"}
                  onClick={() => setShowCompleted((v) => !v)}
                  className={cn(
                    "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-app-tint/40",
                    showCompleted
                      ? "border-transparent bg-app-tint text-app-tint-foreground"
                      : "border-border/70 bg-background text-foreground/85 hover:bg-muted/70 hover:text-foreground",
                  )}
                >
                  <History className="size-4" aria-hidden="true" />
                  <span>{showCompleted ? "Ocultar" : `Historial (${completedCount})`}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void refresh()}
                aria-label="Actualizar tablero"
                title="Actualizar tablero"
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-border/70 bg-background px-3 text-xs font-medium text-foreground/85 transition-colors hover:bg-muted/70 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-app-tint/40"
              >
                <RefreshCw className="size-4" aria-hidden="true" />
                <span>Actualizar</span>
              </button>
            </div>
          </div>
        }
        viewOptions={
          <>
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-medium text-muted-foreground">
                Columnas del tablero
              </span>
              <div className="grid grid-cols-4 gap-1 rounded-lg border border-border bg-muted/60 p-0.5 text-xs">
                {([2, 3, 4, 6] as ColumnCount[]).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setColumns(n)}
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
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-medium text-muted-foreground">
                Escala de texto
              </span>
              <div className="grid grid-cols-3 gap-1 rounded-lg border border-border bg-muted/60 p-0.5 text-xs">
                {(["sm", "base", "lg"] as FontScale[]).map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => setFontScale(size)}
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
          </>
        }
        theme={theme}
        onToggleTheme={onToggleTheme}
        onLogout={logout}
      />

      {stations.length > 0 && (
        <nav
          aria-label="Estaciones de cocina"
          className="flex h-[52px] shrink-0 items-center gap-5 overflow-x-auto border-b border-border px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {navStations.map((station) => {
            const count = (station.tickets ?? []).filter((t) => t.status === "PENDING").length;
            const active = station.id === activeStationId;
            const hasNew = !active && highlightedStationIds.has(station.id ?? "");
            return (
              <div key={station.id} className="flex h-full shrink-0 items-center gap-5">
                <button
                  type="button"
                  onClick={() => handleStationSelect(station.id ?? "")}
                  aria-pressed={active}
                  data-has-new={hasNew ? "true" : undefined}
                  className={cn(
                    "flex h-full shrink-0 items-center gap-2 whitespace-nowrap border-b-2 text-sm font-medium transition-colors",
                    active
                      ? "border-app-tint text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground",
                    hasNew && "animate-pulse border-amber-500 text-amber-700 dark:text-amber-300",
                  )}
                >
                  {station.id === "__all__" ? (
                    <LayoutGrid className="size-3.5" aria-hidden="true" />
                  ) : (
                    station.icon && <span aria-hidden="true">{station.icon}</span>
                  )}
                  {station.name}
                  {stationStartTime(station) && (
                    <StationTimer startedAt={stationStartTime(station)} active={active} />
                  )}
                  {count > 0 && (
                    <Badge
                      variant={active ? "secondary" : "amber"}
                      className="rounded-full px-2 py-0 text-[11px] font-bold"
                    >
                      {count}
                    </Badge>
                  )}
                </button>
                {station.id === "__all__" && stations.length > 0 && (
                  <span aria-hidden="true" className="h-4 w-px shrink-0 bg-border" />
                )}
              </div>
            );
          })}
        </nav>
      )}

      {error && (
        <p role="alert" className="border-b border-destructive/30 bg-destructive/15 px-4 py-2 text-sm text-destructive">
          {error} — reintentando automáticamente
        </p>
      )}

      <div className="border-b border-border/60 px-4 py-2">
        <ConsolidatedBar entries={consolidated} />
      </div>

      <main
        className={`grid flex-1 grid-cols-1 content-start gap-4 overflow-y-auto p-4 ${COLUMN_CLASSES[columns]}`}
        style={{ zoom: FONT_ZOOM[fontScale] }}
      >
        {board === null && !error && <p className="animate-pulse text-sm text-muted-foreground">Cargando tablero…</p>}
        {board !== null && !error && stations.length === 0 && (
          <div role="status" className="col-span-full flex flex-col items-center justify-center gap-2 py-16 text-center text-sm text-muted-foreground">
            <ChefHat className="h-8 w-8 text-accent-brand/70" aria-hidden="true" />
            <p className="text-base font-semibold text-foreground">Sin estaciones asignadas</p>
            <p>Contacta a un administrador para que te asigne al menos una estación.</p>
          </div>
        )}
        {board !== null && stations.length > 0 && visibleTickets.length === 0 && (
          <div className="col-span-full flex flex-col items-center justify-center gap-2 py-16 text-center text-sm text-muted-foreground">
            <CheckCircle2 className="h-8 w-8 text-accent-brand/70" aria-hidden="true" />
            <p>Sin comandas en esta estación</p>
          </div>
        )}
        {visibleTickets.map((ticket) => (
          <TicketCard
            key={ticket.id}
            ticket={ticket}
            onTransition={handleTransition}
            busy={busyTicketId === ticket.id}
          />
        ))}
      </main>
    </div>
  );
}
