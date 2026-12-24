import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("../src/lib/api", () => ({
  fetchCashiers: vi.fn(),
  loginWithPin: vi.fn(),
  resolveTenantId: vi.fn(() => "tenant_demo_sv"),
}));

import { fetchCashiers, loginWithPin } from "../src/lib/api";
import LoginScreen from "../src/components/auth/LoginScreen";
import PinModal from "../src/components/auth/PinModal";
import { useAuthStore } from "../src/store/auth";

const roster = [
  { id: "op-1", username: "mesero01", display_name: "Mario Mesero", roles: ["COMANDERO"] },
  { id: "op-2", username: "cocinero01", display_name: "Carlos Cocinero", roles: ["KDS"] },
  { id: "op-3", username: "admin01", display_name: "Admin General", roles: ["MANAGER"] },
];

beforeEach(() => {
  cleanup();
  vi.mocked(fetchCashiers).mockReset();
  vi.mocked(loginWithPin).mockReset();
  useAuthStore.getState().logout();
});

function typePin(pin = "123456") {
  for (const digit of pin) {
    fireEvent.click(screen.getByRole("button", { name: digit }));
  }
}

describe("Comanda — gate de roles por satélite (kitchen#27)", () => {
  it("filtra la lista PIN y oculta operadores solo KDS", async () => {
    // Regression: kitchen#27
    vi.mocked(fetchCashiers).mockResolvedValue(roster as never);
    render(<LoginScreen />);

    expect(await screen.findByText("Mario Mesero")).toBeInTheDocument();
    expect(screen.getByText("Admin General")).toBeInTheDocument();
    expect(screen.queryByText("Carlos Cocinero")).toBeNull();
  });

  it("rechaza un operador solo KDS aunque el PIN sea valido", async () => {
    // Regression: kitchen#27
    vi.mocked(loginWithPin).mockResolvedValue({
      token: "sst.kds",
      tenant_id: "tenant_demo_sv",
      operator_id: "op-2",
      display_name: "Carlos Cocinero",
      roles: ["KDS"],
      expires_at_unix: 1_800_000_000,
    });
    const onClose = vi.fn();
    render(
      <PinModal
        cashier={roster[1] as never}
        onClose={onClose}
      />,
    );

    typePin();
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Tu usuario no tiene permisos para acceder a esta aplicación.",
      ),
    );
    expect(useAuthStore.getState().token).toBe("");
    expect(onClose).not.toHaveBeenCalled();
  });
});
