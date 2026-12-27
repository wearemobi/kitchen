import { ChefHat } from "lucide-react";
import { LoginScreen } from "@wearemobi/satellite";
import { fetchCashiers, loginWithPin, resolveTenantId } from "../../lib/api";
import { useAuthStore } from "../../store/auth";
import { KDS_ALLOWED_ROLES } from "../../lib/satelliteRoles";

export default function KdsLoginScreen() {
  const login = useAuthStore((s) => s.login);
  return (
    <LoginScreen
      icon={<ChefHat className="size-10" strokeWidth={1.75} aria-hidden="true" />}
      title="KDS"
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
