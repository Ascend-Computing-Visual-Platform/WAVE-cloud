import { Toaster } from "sonner";
import { useTheme } from "@/components/useTheme";

export function ThemedToaster() {
  const { resolved } = useTheme();
  return <Toaster position="top-right" richColors closeButton theme={resolved} />;
}
