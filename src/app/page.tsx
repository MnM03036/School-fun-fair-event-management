import { redirect } from "next/navigation";
import { getEnv } from "@/lib/env";

export default function HomePage() {
  redirect(`/e/${getEnv().defaultEventSlug}`);
}
