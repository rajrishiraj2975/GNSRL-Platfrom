import { ManagedContentDetailPage } from "../../components/ManagedContentDetailPage";

type ProgramDetailProps = {
  params: Promise<{ slug: string }>;
};

export default async function ProgramDetail({ params }: ProgramDetailProps) {
  const { slug } = await params;
  return <ManagedContentDetailPage kind="program" slug={slug} />;
}
