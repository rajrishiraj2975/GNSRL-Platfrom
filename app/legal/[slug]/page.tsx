import { LegalPage } from "../../components/LegalPage";

type LegalDetailProps = {
  params: Promise<{ slug: string }>;
};

export default async function LegalDetail({ params }: LegalDetailProps) {
  const { slug } = await params;
  return <LegalPage slug={slug} />;
}
