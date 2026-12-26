import { useEffect } from "react";
import { hasAllowedRole } from "@wearemobi/satellite";
import { useTheme } from "@wearemobi/ui";
import { useAuthStore } from "./store/auth";
import { COMANDA_ALLOWED_ROLES } from "./lib/satelliteRoles";
import LoginScreen from "./components/auth/LoginScreen";
import PosScreen from "./components/pos/PosScreen";

export default function App() {
  const token = useAuthStore((s) => s.token);
  const roles = useAuthStore((s) => s.roles);
  const logout = useAuthStore((s) => s.logout);
  const hasValidSession = Boolean(token) && hasAllowedRole(roles, COMANDA_ALLOWED_ROLES);

  useEffect(() => {
    if (token && !hasValidSession) {
      logout();
    }
  }, [token, hasValidSession, logout]);
  const { theme, toggleTheme } = useTheme("ware-comanda.theme");

  if (!hasValidSession) {
    return <LoginScreen />;
  }
  return <PosScreen theme={theme} onToggleTheme={toggleTheme} />;
}
