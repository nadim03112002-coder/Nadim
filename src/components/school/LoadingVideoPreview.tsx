import React, { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { resolvePlayableLoadingVideoUrl } from "../../utils/loadingVideoCache";

interface LoadingVideoPreviewProps {
  videoUrl: string;
  schoolId?: string;
  className?: string;
}

export const LoadingVideoPreview: React.FC<LoadingVideoPreviewProps> = ({
  videoUrl,
  schoolId,
  className = "w-full max-h-40 rounded-lg bg-black object-cover",
}) => {
  const [resolvedSrc, setResolvedSrc] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [failed, setFailed] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    let ownedObjectUrl = "";

    setLoading(true);
    setFailed(false);
    setResolvedSrc("");

    (async () => {
      try {
        const res = await resolvePlayableLoadingVideoUrl(videoUrl, schoolId);
        if (cancelled) {
          if (res?.isObjectUrl && res.url) {
            try { URL.revokeObjectURL(res.url); } catch {}
          }
          return;
        }
        if (res?.url) {
          if (res.isObjectUrl) ownedObjectUrl = res.url;
          setResolvedSrc(res.url);
        } else {
          setFailed(true);
        }
      } catch {
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      if (ownedObjectUrl) {
        try { URL.revokeObjectURL(ownedObjectUrl); } catch {}
      }
    };
  }, [videoUrl, schoolId]);

  if (loading && !resolvedSrc) {
    return (
      <div className={`${className} min-h-[120px] flex items-center justify-center text-white/70 text-xs gap-2`}>
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Video load ho raha hai...</span>
      </div>
    );
  }

  if (failed || !resolvedSrc) {
    return (
      <div className={`${className} min-h-[96px] flex items-center justify-center text-amber-300 text-xs px-3 text-center`}>
        Video preview load nahi ho paya — par saved video boot screen par chalega.
      </div>
    );
  }

  return (
    <video
      key={resolvedSrc}
      src={resolvedSrc}
      controls
      muted
      playsInline
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

export default LoadingVideoPreview;
