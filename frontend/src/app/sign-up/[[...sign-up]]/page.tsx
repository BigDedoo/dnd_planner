import { SignUp } from "@clerk/nextjs";
import { CenteredPage } from "@/components/CenteredPage";

export default function SignUpPage() {
  return <CenteredPage><SignUp /></CenteredPage>;
}
