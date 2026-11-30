import { useAuthGateContext } from "@/features/auth/AuthGateContext";
import { SharedFolderScreen } from "@/features/shared-folder/SharedFolderScreen";

export default function Route() {
  const { status } = useAuthGateContext();
  return <SharedFolderScreen isSignedIn={status === "authenticated"} />;
}
