import { PinModal, type PinModalProps } from "@wearemobi/satellite";
import { loginWithPin, resolveTenantId } from "../../lib/api";
import { useAuthStore } from "../../store/auth";
import { KDS_ALLOWED_ROLES } from "../../lib/satelliteRoles";

export { PIN_MAX_LENGTH as PIN_LENGTH } from "@wearemobi/satellite";

export default function KdsPinModal(
  props: Omit<PinModalProps, "tenantId" | "onLoginSuccess" | "loginWithPin" | "accentColor">,
) {
  const login = useAuthStore((s) => s.login);
  return (
    <PinModal
      {...props}
      tenantId={resolveTenantId()}
      accentColor="amber"
      allowedRoles={props.allowedRoles ?? [...KDS_ALLOWED_ROLES]}
      loginWithPin={loginWithPin}
      onLoginSuccess={login}
    />
  );
}
