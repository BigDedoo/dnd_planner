import { SignIn } from "@clerk/nextjs";
import { CenteredPage } from "@/components/CenteredPage";

export default function SignInPage() {
  return <CenteredPage><SignIn /></CenteredPage>;
}
