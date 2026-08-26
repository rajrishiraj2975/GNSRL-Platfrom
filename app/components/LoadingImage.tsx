import type { ImgHTMLAttributes } from "react";

type LoadingImageProps = ImgHTMLAttributes<HTMLImageElement> & {
  priority?: boolean;
};

export const LoadingImage = ({
  alt,
  className = "",
  priority = false,
  ...imageProps
}: LoadingImageProps) => (
  // Native images keep uploaded admin content compatible with any remote host.
  // eslint-disable-next-line @next/next/no-img-element
  <img
    {...imageProps}
    alt={alt}
    className={`loadingImage ${className}`.trim()}
    decoding="async"
    fetchPriority={priority ? "high" : "auto"}
    loading={priority ? "eager" : "lazy"}
  />
);
