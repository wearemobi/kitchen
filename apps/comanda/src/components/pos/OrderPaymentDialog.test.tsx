import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import OrderPaymentDialog from "./OrderPaymentDialog";
import type { OpenOrder } from "./OpenOrdersDialog";
import { api } from "../../lib/api";

vi.mock("../../lib/api", () => ({
  API_BASE_URL: "https://api.test",
  resolveTenantId: () => "tenant-1",
  api: { GET: vi.fn(), POST: vi.fn() },
}));

vi.mock("../../store/auth", () => ({
  useAuthStore: { getState: () => ({ token: "" }) },
}));

const checkoutResponse = {
  order_id: "order-unpaid",
  display_id: "#ORD-101",
  status: "COMPLETED",
  payment_status: "PAID",
  total_amount: "10.0000",
  total_paid: "10.0000",
  change_amount: "0.0000",
  tip_amount: "0.0000",
  retail_order_id: "",
  folio_number: 1052,
  fiscal_document: {
    id: "doc-1",
    document_type: "01",
    generation_code: "DTE-01-M001-000000000001052",
    control_number: "DTE-01-M001-000000000001052",
    mh_status: "PENDING",
    stamp: "",
  },
};

const ticketCheckoutResponse = {
  order_id: "order-unpaid",
  display_id: "#ORD-101",
  status: "COMPLETED",
  payment_status: "PAID",
  total_amount: "10.0000",
  total_paid: "10.0000",
  change_amount: "0.0000",
  tip_amount: "0.0000",
  retail_order_id: "",
  folio_number: 1052,
};

const unpaidOrder = {
  id: "order-unpaid",
  display_id: "#ORD-101",
  status: "PENDING",
  notes: "Mesa 5",
  payment_status: "UNPAID",
  total_amount: 100000, // $10.0000 a escala 10^-4
} as OpenOrder;

describe("OrderPaymentDialog — SPEC-KSAT5 cobro de órdenes UNPAID", () => {
  beforeEach(() => {
    vi.mocked(api.POST).mockReset();
    vi.mocked(api.GET).mockReset();
    vi.mocked(api.GET).mockResolvedValue({
      data: { fiscal_metadata: { allow_deferred_dte: false } },
      error: null,
      response: {} as never,
    } as never);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("renderiza el PaymentForm con el total de la orden y confirma el cobro", async () => {
    const onCompleted = vi.fn();
    vi.mocked(api.POST).mockResolvedValue({ data: checkoutResponse, error: null, response: {} as never });

    render(<OrderPaymentDialog order={unpaidOrder} onClose={() => {}} onCompleted={onCompleted} />);

    const confirmButton = await screen.findByRole("button", { name: "Confirmar y Emitir" });
    expect(confirmButton).toBeEnabled();
    expect(screen.getByTestId("pay-total")).toHaveTextContent("$10.00");

    fireEvent.click(confirmButton);

    await waitFor(() => expect(api.POST).toHaveBeenCalledTimes(1));
    expect(api.POST).toHaveBeenCalledWith(
      "/v1/orders/{id}/checkout",
      expect.objectContaining({
        params: expect.objectContaining({
          path: { id: "order-unpaid" },
        }),
        body: expect.objectContaining({
          document_type: "01",
          payments: [expect.objectContaining({ payment_method: "CASH", amount: "10.0000" })],
        }),
      }),
    );
    expect(onCompleted).toHaveBeenCalled();

    expect(await screen.findByTestId("receipt-status")).toHaveTextContent("Pendiente");
    expect(await screen.findByText("DTE-01-M001-000000000001052")).toBeTruthy();
    expect(screen.getByText("Listo / Cerrar")).toBeTruthy();
  });

  it("muestra el error cuando el checkout falla y no muestra el recibo", async () => {
    vi.mocked(api.POST).mockResolvedValue({
      data: null,
      error: { detail: "fiscal: emitter signing key not found", status: 409 },
      response: { ok: false, status: 409 } as never,
    });

    render(<OrderPaymentDialog order={unpaidOrder} onClose={() => {}} />);

    fireEvent.click(await screen.findByRole("button", { name: "Confirmar y Emitir" }));

    expect(await screen.findByText("fiscal: emitter signing key not found")).toBeTruthy();
    expect(screen.queryByTestId("receipt-status")).toBeNull();
  });

  it("busca clientes para el crédito fiscal a través de GET /v1/customers", async () => {
    vi.mocked(api.GET).mockResolvedValue({
      data: { items: [{ id: 5, legal_name: "Ana Perez", tax_id: "0614-010190-102-1" }] },
      error: null,
      response: { ok: true, status: 200 } as never,
    } as never);

    render(<OrderPaymentDialog order={unpaidOrder} onClose={() => {}} />);

    fireEvent.click(screen.getByText("03 · Crédito Fiscal"));
    const searchInput = screen.getByLabelText("Buscar cliente");
    fireEvent.change(searchInput, { target: { value: "Ana" } });
    fireEvent.click(screen.getByText("Buscar"));

    await waitFor(() => expect(api.GET).toHaveBeenCalledWith("/v1/customers", expect.anything()));
    const calls = vi.mocked(api.GET).mock.calls;
    const lastCall = calls[calls.length - 1];
    expect(lastCall[0]).toBe("/v1/customers");
    expect((lastCall[1] as { params: { query: { search: string } } }).params.query.search).toBe("Ana");
  });

  it("oculta Sin DTE por defecto cuando allow_deferred_dte es false", async () => {
    render(<OrderPaymentDialog order={unpaidOrder} onClose={() => {}} />);

    await screen.findByRole("button", { name: "Confirmar y Emitir" });
    await waitFor(() =>
      expect(api.GET).toHaveBeenCalledWith(
        "/v1/organization",
        expect.objectContaining({
          params: expect.objectContaining({ header: { "X-Tenant-Id": "tenant-1" } }),
        }),
      ),
    );
    expect(screen.queryByRole("button", { name: "Sin DTE · Ticket" })).toBeNull();
  });

  it("permite cobrar con document_type NONE y muestra recibo ticket sin PDF ni correo", async () => {
    vi.mocked(api.GET).mockResolvedValue({
      data: { fiscal_metadata: { allow_deferred_dte: true } },
      error: null,
      response: {} as never,
    } as never);
    vi.mocked(api.POST).mockResolvedValue({
      data: ticketCheckoutResponse,
      error: null,
      response: {} as never,
    });
    const onCompleted = vi.fn();

    render(
      <OrderPaymentDialog order={unpaidOrder} onClose={() => {}} onCompleted={onCompleted} />,
    );

    fireEvent.click(await screen.findByRole("button", { name: "Sin DTE · Ticket" }));
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar Cobro" }));

    await waitFor(() => expect(api.POST).toHaveBeenCalledTimes(1));
    expect(api.POST).toHaveBeenCalledWith(
      "/v1/orders/{id}/checkout",
      expect.objectContaining({
        body: expect.objectContaining({ document_type: "NONE" }),
      }),
    );
    expect(onCompleted).toHaveBeenCalled();

    expect(await screen.findByTestId("receipt-status")).toHaveTextContent("Ticket Interno");
    expect(screen.getByText("Ticket de Venta (Sin DTE)")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Descargar PDF" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Enviar por correo" })).toBeNull();
    expect(screen.getByRole("button", { name: "Listo / Cerrar" })).toBeTruthy();
  });
});
