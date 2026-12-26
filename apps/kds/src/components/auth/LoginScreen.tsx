import { LoginScreen } from "@wearemobi/satellite";
import { fetchCashiers, loginWithPin, resolveTenantId } from "../../lib/api";
import { useAuthStore } from "../../store/auth";
import { KDS_ALLOWED_ROLES } from "../../lib/satelliteRoles";

export default function KdsLoginScreen() {
  const login = useAuthStore((s) => s.login);
  return (
    <LoginScreen
      title="MobiWare KDS"
      subtitle="Estación de cocina"
      operatorsAriaLabel="Operadores de cocina"
      allowedRoles={[...KDS_ALLOWED_ROLES]}
      accentColor="amber"
      tenantId={resolveTenantId()}
      fetchCashiers={fetchCashiers}
      loginWithPin={loginWithPin}
      onLoginSuccess={login}
    />
  );
}
