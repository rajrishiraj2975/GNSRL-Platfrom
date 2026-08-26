import type { ImgHTMLAttributes } from "react";

export type ResponsiveImageVariant = {
  src: string;
  width: number;
};

export type ResponsiveImageAsset = {
  avif?: ResponsiveImageVariant[];
  fallback: string;
  height: number;
  webp: ResponsiveImageVariant[];
  width: number;
};

type ResponsiveImageProps = Omit<ImgHTMLAttributes<HTMLImageElement>, "height" | "src" | "srcSet" | "width"> & {
  asset: ResponsiveImageAsset;
  eager?: boolean;
  priority?: boolean;
  sizes: string;
};

const variantSet = (variants: ResponsiveImageVariant[]) =>
  variants.map(({ src, width }) => `${src} ${width}w`).join(", ");

export const ResponsiveImage = ({
  alt,
  asset,
  className = "",
  eager = false,
  priority = false,
  sizes,
  ...imageProps
}: ResponsiveImageProps) => (
  <picture className="responsivePicture">
    {!!asset.avif?.length && <source type="image/avif" srcSet={variantSet(asset.avif)} sizes={sizes} />}
    <source type="image/webp" srcSet={variantSet(asset.webp)} sizes={sizes} />
    <img
      {...imageProps}
      alt={alt}
      className={`loadingImage ${className}`.trim()}
      decoding="async"
      fetchPriority={priority ? "high" : eager ? "low" : "auto"}
      height={asset.height}
      loading={priority || eager ? "eager" : "lazy"}
      sizes={sizes}
      src={asset.fallback}
      width={asset.width}
    />
  </picture>
);
