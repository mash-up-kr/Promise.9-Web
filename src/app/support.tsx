import { useAuthGateContext } from "@/features/auth/AuthGateContext";
import { SupportScreen } from "@/features/settings/SupportScreen";

export default function Route() {
  const { status } = useAuthGateContext();
  return <SupportScreen isSignedIn={status === "authenticated"} />;
}
