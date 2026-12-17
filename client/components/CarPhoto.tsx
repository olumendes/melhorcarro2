import React from "react";
import { CarFront } from "lucide-react";
import { cn } from "@/lib/utils";

export function CarPhoto({
  src,
  alt,
  className,
}: {
  src?: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        data-testid="photo-placeholder"
        className={cn(
          "flex items-center justify-center rounded-lg bg-muted text-muted-foreground",
          className,
        )}
      >
        <CarFront className="h-6 w-6" aria-hidden="true" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      data-testid="car-photo"
      className={cn("rounded-lg bg-muted object-cover", className)}
      onError={() => setFailed(true)}
    />
  );
}
