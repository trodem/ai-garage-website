import AdminShell from "@/components/admin/AdminShell";
import AdminUserDetailView from "@/components/admin/AdminUserDetailView";

export default async function AdminUserDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <AdminShell>
      <AdminUserDetailView userId={id} />
    </AdminShell>
  );
}
