import { notFound } from "next/navigation";
import { LocationContentView, getLocationMetadata, getPublicLocation } from "../location-content";

type Props = { params: Promise<{ country: string }> };

export const revalidate = 300;
export function generateStaticParams() { return []; }

export async function generateMetadata({ params }: Props) {
  const { country } = await params;
  return getLocationMetadata(country);
}

export default async function CountryPage({ params }: Props) {
  const { country } = await params;
  const page = await getPublicLocation(country);
  if (!page) notFound();
  return <LocationContentView path={country} content={page.content} />;
}
