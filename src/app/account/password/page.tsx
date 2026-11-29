import { redirect } from "next/navigation";
import { getProfile } from "@/lib/auth";
import { PasswordForm } from "./form";

export default async function PasswordPage() {
  const me = await getProfile();
  if (!me) redirect("/login?next=/account/password");
  return <PasswordForm />;
}
