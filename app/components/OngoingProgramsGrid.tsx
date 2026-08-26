"use client";

import { useEffect, useState } from "react";
import { apiRoot } from "../config/api";
import { programImages } from "../data/imageAssets";
import { defaultPrograms } from "../data/programContent";
import type { PublicContentEntry } from "../types/managedContent";
import { LoadingImage } from "./LoadingImage";
import { ResponsiveImage } from "./ResponsiveImage";
import { managedPlainText } from "../data/richText";

const fallbackAssets = [
  programImages.cardNeurodata,
  programImages.cardBiosensing,
  programImages.cardDigitalPsychology,
  programImages.cardMultiomics,
  programImages.cardNeuroRights,
  programImages.cardRobotics,
  programImages.cardWellbeing,
  programImages.cardPolicy,
];
const fallbackImages = fallbackAssets.map(({ fallback }) => fallback);
const cardSizes = "(max-width: 767px) calc(100vw - 32px), (max-width: 1023px) calc((100vw - 68px) / 2), 277px";

export const OngoingProgramsGrid = () => {
  const [entries, setEntries] = useState<PublicContentEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [apiUnavailable, setApiUnavailable] = useState(false);

  useEffect(() => {
    fetch(`${apiRoot}/public/content?kind=program&limit=8`)
      .then((response) => response.json())
      .then((content: PublicContentEntry[]) => setEntries(content))
      .catch(() => { setEntries([]); setApiUnavailable(true); })
      .finally(() => setIsLoading(false));
  }, []);

  if (isLoading) {
    return (
      <div className="ongoingProgramsGrid ongoingProgramsLoading plaGrid plaGridFour" aria-label="Loading ongoing programs">
        {fallbackImages.map((image) => <div key={image} className="ongoingProgramSkeleton" />)}
      </div>
    );
  }

  const visibleEntries = apiUnavailable ? defaultPrograms : entries;

  if (!visibleEntries.length) {
    return <p className="managedEmpty">No programs are currently selected for OnScreen display.</p>;
  }

  return (
    <div className="ongoingProgramsGrid plaGrid plaGridFour">
      {visibleEntries.slice(0, 8).map((entry, index) => {
        const fallbackAsset = fallbackAssets[index % fallbackAssets.length];
        const managedImage = entry.id >= 0 && entry.image_url;
        return (
        <article className="ongoingProgramCard plaCard plaHoverStandard" key={entry.id}>
          {managedImage ? (
            <LoadingImage className="plaCardImage" src={entry.image_url} alt={entry.header} />
          ) : (
            <ResponsiveImage asset={fallbackAsset} className="plaCardImage" sizes={cardSizes} alt={entry.header} />
          )}
          <div className="ongoingProgramBody plaCardBody">
            <h3 className="plaCardTitle">{entry.header}</h3>
            <p className="plaCardDescription">{managedPlainText(entry.description)}</p>
            <a className="plaCardAction" href={`/programs/${entry.slug}`} target="_blank" rel="noopener noreferrer">Read More</a>
          </div>
        </article>
        );
      })}
    </div>
  );
};
