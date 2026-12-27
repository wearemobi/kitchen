import { UtensilsCrossed } from "lucide-react";
import { LoginScreen } from "@wearemobi/satellite";
import { fetchCashiers, loginWithPin, resolveTenantId } from "../../lib/api";
import { useAuthStore } from "../../store/auth";
import { COMANDA_ALLOWED_ROLES } from "../../lib/satelliteRoles";

export default function ComandaLoginScreen() {
  const login = useAuthStore((s) => s.login);
  return (
    <LoginScreen
      icon={<UtensilsCrossed className="size-10" strokeWidth={1.75} aria-hidden="true" />}
      title="Comanda"
      subtitle="Mesero"
      operatorsAriaLabel="Operadores de sala"
      allowedRoles={[...COMANDA_ALLOWED_ROLES]}
      accentColor="emerald"
      tenantId={resolveTenantId()}
      fetchCashiers={fetchCashiers}
      loginWithPin={loginWithPin}
      onLoginSuccess={login}
    />
  );
}
