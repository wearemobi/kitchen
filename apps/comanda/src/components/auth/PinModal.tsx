import { PinModal, type PinModalProps } from "@kitchen/common";
import { loginWithPin, resolveTenantId } from "../../lib/api";
import { useAuthStore } from "../../store/auth";
import { COMANDA_ALLOWED_ROLES } from "../../lib/satelliteRoles";

export { PIN_LENGTH } from "@kitchen/common";

export default function ComandaPinModal(
  props: Omit<PinModalProps, "tenantId" | "onLoginSuccess" | "loginWithPin" | "accentColor">,
) {
  const login = useAuthStore((s) => s.login);
  return (
    <PinModal
      {...props}
      tenantId={resolveTenantId()}
      accentColor="emerald"
      allowedRoles={props.allowedRoles ?? [...COMANDA_ALLOWED_ROLES]}
      loginWithPin={loginWithPin}
      onLoginSuccess={login}
    />
  );
}
