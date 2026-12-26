import { LoginScreen } from "@wearemobi/satellite";
import { fetchCashiers, loginWithPin, resolveTenantId } from "../../lib/api";
import { useAuthStore } from "../../store/auth";
import { COMANDA_ALLOWED_ROLES } from "../../lib/satelliteRoles";

export default function ComandaLoginScreen() {
  const login = useAuthStore((s) => s.login);
  return (
    <LoginScreen
      title="MobiWare Comanda"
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
