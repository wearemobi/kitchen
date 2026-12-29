import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { PaymentForm, PaymentReceipt } from "@wearemobi/pay/ui";
import {
  MONEY_SCALE,
  parseAmountToScaled,
  type CustomerOption,
  type PaymentSubmission,
  type ReceiptSummary,
} from "@wearemobi/pay";
import type { paths } from "@wearemobi/api";
import { API_BASE_URL, api, resolveTenantId } from "../../lib/api";
import { fetchAllowDeferredDte } from "../../lib/organization";
import { useAuthStore } from "../../store/auth";
import type { OpenOrder } from "./OpenOrdersDialog";

type CheckoutOrderResponse = NonNullable<
  paths["/v1/orders/{id}/checkout"]["post"]["responses"]["200"]["content"]["application/json"]
>;

interface OrderPaymentDialogProps {
  order: OpenOrder;
  onClose: () => void;
  /** Invoked after a successful fiscal checkout (order moved to PAID). */
  onCompleted?: (response: CheckoutOrderResponse) => void;
}

function scaledToMoney(scaled: number): string {
  const sign = scaled < 0 ? "-" : "";
  const abs = Math.abs(scaled);
  const whole = Math.floor(abs / MONEY_SCALE);
  const fraction = String(abs % MONEY_SCALE).padStart(4, "0");
  return `${sign}${whole}.${fraction}`;
}

/** Converts a serialized money string (`"10.0000"`) into scaled units (100000). */
function parseMoney(value: unknown): number | null {
  if (value == null) return null;
  return parseAmountToScaled(String(value));
}

/** Order totals arrive as scaled integers (`10^4` units); SDK totals are decimals. */
function orderTotalScaled(order: OpenOrder): number {
  const raw = (order as { total_amount?: number | string | null }).total_amount;
  if (raw == null) return 0;
  const scaled = typeof raw === "number" ? raw : parseMoney(raw);
  return scaled ?? 0;
}

function problemMessage(error: unknown): string {
  if (typeof error === "string") return error;
  const problem = error as { detail?: string; title?: string; message?: string } | null;
  if (!problem) return "No se pudo liquidar la orden.";
  return problem.detail || problem.message || problem.title || "No se pudo liquidar la orden.";
}

async function authHeaders(): Promise<Record<string, string>> {
  const token = useAuthStore.getState().token;
  const headers: Record<string, string> = { "X-Tenant-Id": resolveTenantId() };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

async function checkoutOrder(
  orderId: string,
  submission: PaymentSubmission,
): Promise<CheckoutOrderResponse> {
  const { data, error } = await api.POST("/v1/orders/{id}/checkout", {
    params: {
      header: { "X-Tenant-Id": resolveTenantId() },
      path: { id: orderId },
    },
    body: {
      document_type: submission.documentType,
      pricing_mode: "NET",
      payment_condition: "CASH",
      payments: submission.payments.map((payment) => ({
        payment_method: (payment.method === "CARD"
          ? "CREDIT_CARD"
          : payment.method) as "CASH" | "CREDIT_CARD" | "DEBIT_CARD" | "TRANSFER",
        amount: scaledToMoney(payment.amountScaled),
      })),
      ...(submission.tipScaled > 0 ? { tip_amount: scaledToMoney(submission.tipScaled) } : {}),
      ...(submission.customer
        ? {
            customer: {
              customer_id: submission.customer.id,
              name: submission.customer.name,
              tax_id: submission.customer.taxId,
            },
          }
        : {}),
    },
  });
  if (error || !data) throw new Error(problemMessage(error));
  return data;
}

function toReceipt(response: CheckoutOrderResponse, submission: PaymentSubmission): ReceiptSummary {
  const document = response.fiscal_document;
  const totalScaled =
    parseMoney(response.total_amount) ?? parseMoney(response.total_paid) ?? submission.requiredScaled;
  const changeDueScaled = parseMoney(response.change_amount) ?? submission.changeDueScaled;
  const issuedAt = new Date().toISOString();

  if (submission.documentType === "NONE" || !document) {
    return {
      status: "ticket",
      documentType: "NONE",
      totalScaled,
      changeDueScaled,
      issuedAt,
    };
  }

  return {
    status: document.mh_status === "STAMPED" ? "stamped" : "pending",
    documentType: document.document_type === "03" ? "03" : submission.documentType,
    totalScaled,
    controlNumber: document.control_number,
    tipScaled: parseMoney(response.tip_amount) ?? submission.tipScaled,
    changeDueScaled,
    customerName: submission.customer?.name,
    issuedAt,
  };
}

export default function OrderPaymentDialog({
  order,
  onClose,
  onCompleted,
}: OrderPaymentDialogProps) {
  const [checkoutResponse, setCheckoutResponse] = useState<CheckoutOrderResponse | null>(null);
  const [receipt, setReceipt] = useState<ReceiptSummary | null>(null);
  const [allowDeferredDte, setAllowDeferredDte] = useState(false);

  const controlNumber = checkoutResponse?.fiscal_document?.control_number;

  useEffect(() => {
    let cancelled = false;
    fetchAllowDeferredDte()
      .then((allowed) => {
        if (!cancelled) setAllowDeferredDte(allowed);
      })
      .catch(() => {
        if (!cancelled) setAllowDeferredDte(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleConfirm(submission: PaymentSubmission) {
    if (!order.id) throw new Error("La orden no tiene identificador.");
    const response = await checkoutOrder(order.id, submission);
    setCheckoutResponse(response);
    setReceipt(toReceipt(response, submission));
    onCompleted?.(response);
  }

  async function handleDownloadPdf(): Promise<void> {
    const docId = checkoutResponse?.fiscal_document?.id;
    if (!docId) throw new Error("El documento fiscal aún no está disponible.");
    const response = await fetch(
      `${API_BASE_URL}/v1/fiscal/documents/${encodeURIComponent(docId)}/pdf`,
      { method: "GET", headers: await authHeaders() },
    );
    if (!response.ok) {
      throw new Error(`No se pudo descargar el comprobante (HTTP ${response.status}).`);
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${controlNumber ?? docId}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  async function handleSendEmail(): Promise<void> {
    const docId = checkoutResponse?.fiscal_document?.id;
    if (!docId) throw new Error("El documento fiscal aún no está disponible.");
    const response = await fetch(
      `${API_BASE_URL}/v1/fiscal/documents/${encodeURIComponent(docId)}/send-email`,
      {
        method: "POST",
        headers: { ...(await authHeaders()), "Content-Type": "application/json" },
        body: JSON.stringify({}),
      },
    );
    if (!response.ok) {
      throw new Error(`No se pudo enviar el comprobante por correo (HTTP ${response.status}).`);
    }
  }

  async function handleSearchCustomers(term: string): Promise<CustomerOption[]> {
    const { data, error } = await api.GET("/v1/customers", {
      params: {
        header: { "X-Tenant-Id": resolveTenantId() },
        query: { search: term, size: 20 },
      },
    });
    if (error || !data) throw new Error("No se pudo buscar clientes.");
    const items = data.items ?? data.customers ?? [];
    return items.map((customer) => ({
      id: String(customer.id ?? ""),
      name: customer.legal_name ?? customer.commercial_name ?? customer.tax_id ?? "Cliente",
      taxId: customer.tax_id ?? undefined,
    }));
  }

  if (receipt) {
    const showFiscalActions =
      Boolean(checkoutResponse?.fiscal_document?.id) &&
      receipt.documentType !== "NONE" &&
      receipt.status !== "ticket";
    return (
      <div
        data-accent="kitchen"
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
        onClick={onClose}
      >
        <div
          className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-2xl border border-border bg-card p-5 text-foreground shadow-xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-base font-bold">Comprobante de cobro</h2>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              aria-label="Cerrar"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
          <PaymentReceipt
            summary={receipt}
            onDownloadPdf={showFiscalActions ? handleDownloadPdf : undefined}
            onSendEmail={showFiscalActions ? handleSendEmail : undefined}
            onClose={onClose}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      data-accent="kitchen"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-2xl border border-border bg-card p-5 text-foreground shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-base font-bold">
            Cobro · {order.display_id?.trim() || `#${(order.id ?? "").slice(0, 8)}`}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            aria-label="Cerrar"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
        <PaymentForm
          totalScaled={orderTotalScaled(order)}
          showDocumentType
          showSkipDte={allowDeferredDte}
          showTip
          showMixedPayments
          onSearchCustomers={handleSearchCustomers}
          onConfirm={handleConfirm}
          onCancel={onClose}
        />
      </div>
    </div>
  );
}
