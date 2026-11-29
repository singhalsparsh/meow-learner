import type { Metadata } from "next";
import { AdminPage } from "@/components/admin/AdminPage";

export const metadata: Metadata = { title: "Admin · Meow Learners" };

export default function AdminRoute() {
  return <AdminPage />;
}
