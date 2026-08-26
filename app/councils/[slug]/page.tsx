import { redirect } from "next/navigation";

type CouncilRouteProps = {
  params: Promise<{ slug: string }>;
};

export default async function CouncilRoute({ params }: CouncilRouteProps) {
  const { slug } = await params;
  redirect(`/domains/${slug}`);
}
