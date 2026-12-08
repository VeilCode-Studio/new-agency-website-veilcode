import { LocationContentView, getLocationMetadata, getPublicLocation } from "../../location-content";
import { notFound } from "next/navigation";

type Props = { params: Promise<{ country: string; city: string }> };

export const revalidate = 300;
export function generateStaticParams() { return []; }

export async function generateMetadata({ params }: Props) {
  const { country, city } = await params;
  return getLocationMetadata(`${country}/${city}`);
}

export default async function CityPage({ params }: Props) {
  const { country, city } = await params;
  const path = `${country}/${city}`;
  const page = await getPublicLocation(path);
  if (!page) notFound();
  return <LocationContentView path={path} content={page.content} />;
}
