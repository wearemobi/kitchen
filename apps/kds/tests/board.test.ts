import { describe, expect, it } from "vitest";
import {
  consolidateItems,
  detectNewTicketIds,
  formatElapsed,
  isActiveTicket,
  isStationActiveEmpty,
  oldestActiveStationStart,
  processElapsedMinutes,
  processTimerLevel,
  resolveBoardRefreshSelection,
  stationElapsedMinutes,
  stationIdsWithTickets,
  stationTimerLevel,
  minutesElapsed,
  timerLevel,
} from "../src/lib/board";
import type { Ticket } from "../src/lib/api";

const NOW = Date.parse("2026-10-26T12:00:00Z");
const iso = (minutesAgo: number) => new Date(NOW - minutesAgo * 60_000).toISOString();

describe("timerLevel", () => {
  it("es verde bajo 15 minutos", () => {
    expect(timerLevel(iso(14.5), NOW)).toBe("green");
  });
  it("es ambar entre 15 y 25 minutos", () => {
    expect(timerLevel(iso(15), NOW)).toBe("amber");
    expect(timerLevel(iso(24), NOW)).toBe("amber");
  });
  it("es rojo sobre 25 minutos", () => {
    expect(timerLevel(iso(25.5), NOW)).toBe("red");
  });
  it("no rompe con fechas invalidas", () => {
    expect(timerLevel("no-es-fecha", NOW)).toBe("green");
    expect(minutesElapsed("no-es-fecha", NOW)).toBe(0);
  });
});

describe("formatElapsed", () => {
  it("formatea mm:ss", () => {
    expect(formatElapsed(iso(4.5), NOW)).toBe("04:30");
  });
  it("nunca devuelve negativos", () => {
    expect(formatElapsed(new Date(NOW + 60_000).toISOString(), NOW)).toBe("00:00");
  });
});

const ticket = (overrides: Partial<Ticket>): Ticket => ({
  id: overrides.id ?? crypto.randomUUID(),
  status: overrides.status ?? "PENDING",
  created_at: overrides.created_at ?? iso(1),
  ...overrides,
});

describe("consolidateItems", () => {
  it("suma cantidades por producto y ordena desc", () => {
    const tickets = [
      ticket({ items: [{ product_name: "Pupusa", quantity: 40000 }, { product_name: "Hamburguesa", quantity: 20000 }] }),
      ticket({ items: [{ product_name: "Pupusa", quantity: 80000 }, { product_name: "Refresco", quantity: 10000 }] }),
    ];
    expect(consolidateItems(tickets)).toEqual([
      { productName: "Pupusa", quantity: 12 },
      { productName: "Hamburguesa", quantity: 2 },
      { productName: "Refresco", quantity: 1 },
    ]);
  });

  it("excluye tickets terminales (READY, COMPLETED, CANCELLED)", () => {
    const tickets = [
      ticket({ status: "READY", items: [{ product_name: "Pupusa", quantity: 50000 }] }),
      ticket({ status: "COMPLETED", items: [{ product_name: "Taco", quantity: 90000 }] }),
      ticket({ status: "CANCELLED", items: [{ product_name: "Nachos", quantity: 30000 }] }),
      ticket({ status: "IN_PROGRESS", items: [{ product_name: "Baleada", quantity: 20000 }] }),
    ];
    expect(consolidateItems(tickets)).toEqual([{ productName: "Baleada", quantity: 2 }]);
  });

  it("ignora items sin nombre", () => {
    expect(consolidateItems([ticket({ items: [{ quantity: 20000 }, { product_name: "", quantity: 30000 }] })])).toEqual([]);
  });
});

describe("isActiveTicket", () => {
  it("PENDING e IN_PROGRESS son activos; terminales no", () => {
    expect(isActiveTicket(ticket({ status: "PENDING" }))).toBe(true);
    expect(isActiveTicket(ticket({ status: "IN_PROGRESS" }))).toBe(true);
    expect(isActiveTicket(ticket({ status: "READY" }))).toBe(false);
    expect(isActiveTicket(ticket({ status: "COMPLETED" }))).toBe(false);
    expect(isActiveTicket(ticket({ status: "CANCELLED" }))).toBe(false);
  });
});

describe("detectNewTicketIds", () => {
  it("solo devuelve ids nunca vistos", () => {
    const seen = new Set(["a"]);
    const stations = [{ tickets: [ticket({ id: "a" }), ticket({ id: "b" })] }, { tickets: [ticket({ id: "c" })] }];
    expect(detectNewTicketIds(seen, stations)).toEqual(["b", "c"]);
  });
});

describe("SPEC-WKDS2 timers", () => {
  it("calcula minutos y nivel por estación", () => {
    const now = NOW;
    const isoStarted = iso(10);
    expect(stationElapsedMinutes(isoStarted, now)).toBeCloseTo(10, 5);
    expect(stationTimerLevel(isoStarted, now)).toBe("green");
    expect(stationTimerLevel(iso(20), now)).toBe("amber");
    expect(stationTimerLevel(iso(30), now)).toBe("red");
  });

  it("calcula minutos y nivel del proceso total", () => {
    const now = NOW;
    expect(processElapsedMinutes(iso(5), now)).toBeCloseTo(5, 5);
    expect(processTimerLevel(iso(5), now)).toBe("green");
  });

  it("obtiene el inicio más antiguo de la estación", () => {
    const tickets = [
      ticket({ created_at: iso(2), started_at: iso(2) } as never),
      ticket({ created_at: iso(8), started_at: iso(8) } as never),
    ];
    expect(oldestActiveStationStart(tickets)).toBe(iso(8));
  });

  it("retorna undefined cuando no hay comandas activas (SPEC-KSAT6)", () => {
    const tickets = [
      ticket({ id: "r1", status: "READY", created_at: iso(30), started_at: iso(30) } as never),
      ticket({ id: "c1", status: "COMPLETED", created_at: iso(40), started_at: iso(40) } as never),
      ticket({ id: "x1", status: "CANCELLED", created_at: iso(50), started_at: iso(50) } as never),
    ];
    expect(oldestActiveStationStart(tickets)).toBeUndefined();
  });

  it("ignora tickets cerrados y usa la activa más antigua (SPEC-KSAT6)", () => {
    const tickets = [
      ticket({ id: "old-closed", status: "READY", created_at: iso(120), started_at: iso(120) } as never),
      ticket({ id: "active-newer", status: "IN_PROGRESS", created_at: iso(5), started_at: iso(5) } as never),
      ticket({ id: "active-older", status: "PENDING", created_at: iso(12), started_at: iso(12) } as never),
    ];
    expect(oldestActiveStationStart(tickets)).toBe(iso(12));
  });
});

describe("SPEC-KSAT8 stationIdsWithTickets", () => {
  it("devuelve las estaciones (en orden) que contienen tickets nuevos", () => {
    const stations = [
      { id: "st-1", tickets: [ticket({ id: "a" })] },
      { id: "st-2", tickets: [ticket({ id: "b" }), ticket({ id: "c" })] },
      { id: "st-3", tickets: [] },
    ];
    expect(stationIdsWithTickets(stations, ["c", "a"])).toEqual(["st-1", "st-2"]);
  });

  it("sin tickets nuevos devuelve []", () => {
    expect(stationIdsWithTickets([{ id: "st-1", tickets: [ticket({ id: "a" })] }], [])).toEqual([]);
  });

  it("ignora estaciones sin id y no duplica estaciones", () => {
    const stations = [
      { tickets: [ticket({ id: "a" })] },
      { id: "st-2", tickets: [ticket({ id: "a" }), ticket({ id: "b" })] },
    ];
    expect(stationIdsWithTickets(stations, ["a", "b"])).toEqual(["st-2"]);
  });
});

describe("SPEC-KSAT8 isStationActiveEmpty", () => {
  it("sin estación o sin tickets está vacía", () => {
    expect(isStationActiveEmpty(undefined)).toBe(true);
    expect(isStationActiveEmpty({})).toBe(true);
    expect(isStationActiveEmpty({ tickets: [] })).toBe(true);
  });

  it("solo tickets COMPLETED/CANCELLED cuentan como vacía", () => {
    expect(
      isStationActiveEmpty({
        tickets: [ticket({ id: "a", status: "COMPLETED" }), ticket({ id: "b", status: "CANCELLED" })],
      }),
    ).toBe(true);
    expect(isStationActiveEmpty({ tickets: [ticket({ id: "c", status: "PENDING" })] })).toBe(false);
    expect(isStationActiveEmpty({ tickets: [ticket({ id: "d", status: "IN_PROGRESS" })] })).toBe(false);
  });
});

describe("SPEC-KSAT8 resolveBoardRefreshSelection", () => {
  const occupiedStations = [
    { id: "st-1", tickets: [ticket({ id: "a", status: "IN_PROGRESS" })] },
    { id: "st-2", tickets: [ticket({ id: "x" })] },
    { id: "st-3", tickets: [ticket({ id: "y" })] },
  ];

  it("carga inicial: mantiene stations[0] sin resaltados", () => {
    expect(
      resolveBoardRefreshSelection({
        stations: occupiedStations,
        currentStationId: "",
        freshTicketIds: ["x", "y"],
        isFirstLoad: true,
      }),
    ).toEqual({ nextActiveStationId: "st-1", highlightStationIds: [] });
  });

  it("estación ocupada: conserva el foco y resalta las estaciones destino", () => {
    expect(
      resolveBoardRefreshSelection({
        stations: occupiedStations,
        currentStationId: "st-1",
        freshTicketIds: ["x", "y"],
        isFirstLoad: false,
      }),
    ).toEqual({ nextActiveStationId: "st-1", highlightStationIds: ["st-2", "st-3"] });
  });

  it("estación vacía: salta a la primera estación con ticket nuevo y resalta el resto", () => {
    const stations = [
      { id: "st-1", tickets: [] as Ticket[] },
      { id: "st-2", tickets: [ticket({ id: "x" })] },
      { id: "st-3", tickets: [ticket({ id: "y" })] },
    ];
    expect(
      resolveBoardRefreshSelection({
        stations,
        currentStationId: "st-1",
        freshTicketIds: ["x", "y"],
        isFirstLoad: false,
      }),
    ).toEqual({ nextActiveStationId: "st-2", highlightStationIds: ["st-3"] });
  });

  it('"Todas" se conserva y no resalta', () => {
    expect(
      resolveBoardRefreshSelection({
        stations: occupiedStations,
        currentStationId: "__all__",
        freshTicketIds: ["x"],
        isFirstLoad: false,
      }),
    ).toEqual({ nextActiveStationId: "__all__", highlightStationIds: [] });
  });

  it("sin tickets nuevos no cambia la selección manual", () => {
    expect(
      resolveBoardRefreshSelection({
        stations: occupiedStations,
        currentStationId: "st-3",
        freshTicketIds: [],
        isFirstLoad: false,
      }),
    ).toEqual({ nextActiveStationId: "st-3", highlightStationIds: [] });
  });

  it("si la estación actual ya no existe cae a stations[0]", () => {
    expect(
      resolveBoardRefreshSelection({
        stations: occupiedStations,
        currentStationId: "gone",
        freshTicketIds: [],
        isFirstLoad: false,
      }),
    ).toEqual({ nextActiveStationId: "st-1", highlightStationIds: [] });
  });
});
