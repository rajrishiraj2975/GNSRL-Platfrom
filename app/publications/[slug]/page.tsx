import { PublicationDetailPage } from "../../components/PublicationDetailPage";

type PublicationDetailProps = {
  params: Promise<{ slug: string }>;
};

export default async function PublicationDetail({ params }: PublicationDetailProps) {
  const { slug } = await params;
  return <PublicationDetailPage slug={slug} />;
}
