import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import PosScreen from "../src/components/pos/PosScreen";
import {
  createOrder,
  dispatchOrderToKitchen,
  fetchBusinesses,
  fetchKitchenMenuItems,
  fetchKitchenMenus,
} from "../src/lib/api";
import { useCartStore } from "../src/store/cart.store";

vi.mock("../src/lib/api", () => ({
  fetchBusinesses: vi.fn(),
  fetchKitchenMenuItems: vi.fn(),
  fetchKitchenMenus: vi.fn(),
  resolveBusinessId: vi.fn().mockResolvedValue("business-1"),
  storeBusinessId: vi.fn(),
  storedBusinessId: vi.fn().mockReturnValue(""),
  urlBusinessId: vi.fn().mockReturnValue(""),
  createOrder: vi.fn(),
  dispatchOrderToKitchen: vi.fn(),
  fetchVaultDownloadUrl: vi.fn(),
}));

vi.mock("../src/lib/sounds", () => ({
  playSuccess: vi.fn(),
}));

vi.mock("../src/components/pos/Navbar", () => ({
  default: () => <div data-testid="navbar" />,
}));

vi.mock("../src/components/pos/ProductGrid", () => ({
  default: () => <div data-testid="product-grid" />,
}));

vi.mock("../src/components/pos/Cart", () => ({
  default: ({ onSend }: { onSend: () => void }) => (
    <button type="button" onClick={onSend}>
      Enviar a Cocina
    </button>
  ),
}));

vi.mock("../src/components/pos/OpenOrdersDialog", () => ({
  default: () => null,
}));

describe("Comanda — envía app_id en createOrder (Regression: #31)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useCartStore.getState().clear();
    vi.mocked(fetchBusinesses).mockResolvedValue([]);
    vi.mocked(fetchKitchenMenus).mockResolvedValue([]);
    vi.mocked(fetchKitchenMenuItems).mockResolvedValue([]);
    vi.mocked(createOrder).mockResolvedValue({ id: "order-1", display_id: "ORD-1" });
    vi.mocked(dispatchOrderToKitchen).mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
    useCartStore.getState().clear();
  });

  it("invoca createOrder con app_id: 'ware-kitchen' al enviar la comanda", async () => {
    useCartStore.getState().addItem({ sku: "P1", name: "Pupusa", unitPrice: 100000 });

    render(<PosScreen />);

    fireEvent.click(screen.getByRole("button", { name: "Enviar a Cocina" }));

    await waitFor(() =>
      expect(createOrder).toHaveBeenCalledWith(
        expect.objectContaining({ app_id: "ware-kitchen" }),
      ),
    );
  });
});
