import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import Cart from "./Cart";
import { useCartStore } from "../../store/cart.store";

vi.mock("../../lib/sounds", () => ({
  playRemove: vi.fn(),
}));

describe("Cart (SPEC-KSAT7)", () => {
  beforeEach(() => {
    useCartStore.getState().clear();
    useCartStore.setState({
      items: [
        { sku: "SKU-1", name: "Pupusa", quantity: 10000, unitPrice: 15000, notes: "" },
      ],
      table: "Mesa 1",
      channel: "DINE_IN",
      globalNotes: "",
    });
  });

  afterEach(() => {
    cleanup();
    useCartStore.getState().clear();
  });

  it("renders panel variant embedded with semantic tokens", () => {
    const { container } = render(
      <Cart
        variant="panel"
        onClose={() => {}}
        onSend={() => {}}
        sending={false}
        sendError=""
      />,
    );

    expect(screen.getByTestId("comanda-cart").getAttribute("data-variant")).toBe("panel");
    expect(screen.getByText("Carrito")).toBeInTheDocument();
    expect(screen.getByText("Pupusa")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Enviar a Cocina" })).toBeInTheDocument();

    // No hardcoded dark classes (light/dark must use semantic tokens)
    expect(container.innerHTML).not.toContain("bg-zinc-900");
    expect(container.innerHTML).not.toContain("bg-zinc-950");
    expect(container.innerHTML).not.toContain("border-zinc-800");

    // Semantic tokens present
    expect(container.innerHTML).toContain("bg-card");
    expect(container.innerHTML).toContain("bg-background");
    expect(container.innerHTML).toContain("border-border");
    expect(container.innerHTML).toContain("text-muted-foreground");
  });

  it("renders drawer variant as overlay", () => {
    const { container } = render(
      <Cart
        variant="drawer"
        onClose={() => {}}
        onSend={() => {}}
        sending={false}
        sendError=""
      />,
    );

    expect(screen.getByTestId("comanda-cart").getAttribute("data-variant")).toBe("drawer");
    expect(screen.getByRole("button", { name: "Cerrar carrito" })).toBeInTheDocument();
    expect(screen.getByText("Enviar a Cocina")).toBeInTheDocument();

    expect(container.innerHTML).not.toContain("bg-zinc-900");
    expect(container.innerHTML).not.toContain("bg-zinc-950");
    expect(container.innerHTML).not.toContain("border-zinc-800");
  });
});
