import { hasAnyUser } from "@/lib/auth";
import LoginForm from "./login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const has = await hasAnyUser();
  return <LoginForm initialHasUser={has} />;
}
