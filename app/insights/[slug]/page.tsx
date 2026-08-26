import { InsightDetailPage } from "../../components/InsightDetailPage";

type InsightDetailRouteProps = {
  params: Promise<{ slug: string }>;
};

export default async function InsightDetailRoute({ params }: InsightDetailRouteProps) {
  const { slug } = await params;
  return <InsightDetailPage slug={slug} />;
}
