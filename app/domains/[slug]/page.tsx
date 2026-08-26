import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CouncilDetailPage } from "../../components/CouncilDetailPage";
import { councilPages, getCouncilPage } from "../../data/councilPages";

type DomainRouteProps = {
  params: Promise<{ slug: string }>;
};

export const generateStaticParams = () =>
  councilPages.map(({ slug }) => ({ slug }));

export const generateMetadata = async ({ params }: DomainRouteProps): Promise<Metadata> => {
  const { slug } = await params;
  const domain = getCouncilPage(slug);

  if (!domain) return {};

  return {
    title: `${domain.shortName} | GNSRL`,
    description: domain.description,
  };
};

export default async function DomainRoute({ params }: DomainRouteProps) {
  const { slug } = await params;
  const domain = getCouncilPage(slug);

  if (!domain) {
    notFound();
  }

  return <CouncilDetailPage council={domain} />;
}
