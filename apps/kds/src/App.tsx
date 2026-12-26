import { useEffect } from "react";
import { hasAllowedRole } from "@wearemobi/satellite";
import { useTheme } from "@wearemobi/ui";
import { useAuthStore } from "./store/auth";
import { KDS_ALLOWED_ROLES } from "./lib/satelliteRoles";
import LoginScreen from "./components/auth/LoginScreen";
import KdsScreen from "./components/kds/KdsScreen";

export default function App() {
  const token = useAuthStore((s) => s.token);
  const roles = useAuthStore((s) => s.roles);
  const logout = useAuthStore((s) => s.logout);
  const hasValidSession = Boolean(token) && hasAllowedRole(roles, KDS_ALLOWED_ROLES);

  useEffect(() => {
    if (token && !hasValidSession) {
      logout();
    }
  }, [token, hasValidSession, logout]);
  const { theme, toggleTheme } = useTheme("ware-kds.theme");

  if (!hasValidSession) {
    return <LoginScreen />;
  }
  return <KdsScreen theme={theme} onToggleTheme={toggleTheme} />;
}
