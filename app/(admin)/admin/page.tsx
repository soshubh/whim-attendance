import { Playground } from "@/app/(marketing)/playground";

import { AdminDashboardClient } from "./admin-dashboard-client";

export default function AdminPage() {
  return (
    <Playground workspace>
      <AdminDashboardClient />
    </Playground>
  );
}
