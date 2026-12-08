import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { getLiveLocations, locationLanguages } from "@/lib/locations/read";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { breadcrumbJsonLd, webPageJsonLd } from "@/lib/seo/jsonLd";
import { StructuredData } from "@/lib/seo/StructuredData";

const title = "Locations | Kampala Studio & Remote Digital Product Delivery";
const description =
  "Meet VeilCode in Kampala or work with our digital product studio remotely from the United States, United Kingdom, Canada, and Australia. Explore delivery in your market.";
const baseMetadata = buildPageMetadata({
  title,
  description,
  path: "/locations",
  image: "/assets/og/uganda.jpg",
});

export const revalidate = 300;

export async function generateMetadata() {
  return {
    ...baseMetadata,
    alternates: {
      ...baseMetadata.alternates,
      languages: locationLanguages(await getLiveLocations()),
    },
  };
}

export default async function LocationsPage() {
  const locations = (await getLiveLocations()).filter(({ path }) => !path.includes("/"));
  return (
    <>
      <StructuredData
        data={webPageJsonLd({ name: title, description, path: "/locations" })}
      />
      <StructuredData
        data={breadcrumbJsonLd([
          { name: "Home", href: "/" },
          { name: "Locations", href: "/locations" },
        ])}
      />
      <section className="location-hub">
        <div className="location-container">
          <p className="location-eyebrow">One studio. A wider perspective.</p>
          <h1>
            Built in Kampala.
            <br />
            Working across borders.
          </h1>
          <p>
            Web platforms, mobile apps, and AI automation, with a delivery model
            that fits your market. Meet us in Uganda or work with the same
            studio remotely.
          </p>
          <div className="location-hub-grid">
            {locations.map(({ path, content: market }) => (
              <Link
                className="location-hub-card"
                key={path}
                href={`/locations/${path}`}
              >
                <p className="location-eyebrow">
                  {path === "uganda"
                    ? "Our home studio"
                    : "Remote delivery"}
                </p>
                <h2>
                  {market.countryName}
                  <ArrowUpRight size={24} aria-hidden="true" />
                </h2>
                <p>{market.heroCopy}</p>
                <span className="location-text-link">
                  Explore {market.shortName}
                  <ArrowUpRight size={16} aria-hidden="true" />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
