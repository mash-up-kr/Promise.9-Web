import { useAuthGateContext } from "@/features/auth/AuthGateContext";
import { WithdrawScreen } from "@/features/settings/WithdrawScreen";

export default function Route() {
  const { status } = useAuthGateContext();
  return <WithdrawScreen isSignedIn={status === "authenticated"} />;
}
