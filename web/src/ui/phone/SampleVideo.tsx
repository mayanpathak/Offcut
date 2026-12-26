// App (docs/app §8.1, AP-25): the finished short a new person sees: the site's own clip of the caption styles, of which
// `home.module.css` shows only the short itself. Silent, playing only while it is on the screen, and let go of with Home, because a phone has no memory for it beside a video that is worked on.

import { useEffect, useRef } from "react";

import { assetUrl, LANDING_CLIPS } from "../../net/asset-fetch";
import still from "../assets/landing/captionStyles.webp";

export function SampleVideo({ className }: { className: string | undefined }) {
  const video = useRef<HTMLVideoElement>(null);
  const clip = LANDING_CLIPS.captionStyles;
  useEffect(() => {
    const el = video.current;
    if (el === null || clip === undefined || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return undefined;
    }
    // React does not write `muted` to the element before the first play.
    el.muted = true;
    const seen = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        if (el.getAttribute("src") === null) el.src = assetUrl(clip.path);
        // Refused by the phone's data saver: the still stays.
        void el.play().catch(() => undefined);
      } else {
        el.pause();
      }
    });
    seen.observe(el);
    return () => {
      seen.disconnect();
      el.pause();
      el.removeAttribute("src");
      el.load();
    };
  }, [clip]);
  return <video ref={video} crossOrigin="anonymous" className={className} poster={still} muted loop playsInline preload="none" disablePictureInPicture aria-hidden="true" tabIndex={-1} data-testid="sample-video" />;
}
