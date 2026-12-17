"use client";

import NextLink from "next/link";
import { useState, type ComponentProps } from "react";

/** next/link that fetches the next page only once a visitor is about to open it (hover, touch or keyboard focus). */
export default function Link({ onPointerEnter, onTouchStart, onFocus, prefetch, ...props }: ComponentProps<typeof NextLink>) {
  const [about, setAbout] = useState(false);
  return (
    <NextLink
      {...props}
      prefetch={prefetch ?? (about ? "auto" : false)}
      onPointerEnter={(e) => (setAbout(true), onPointerEnter?.(e))}
      onTouchStart={(e) => (setAbout(true), onTouchStart?.(e))}
      onFocus={(e) => (setAbout(true), onFocus?.(e))}
    />
  );
}
