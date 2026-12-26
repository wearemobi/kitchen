import { createAuthStore } from "@wearemobi/satellite";
export type { OperatorSession } from "@wearemobi/satellite";

export const useAuthStore = createAuthStore("ware-comanda.auth");
