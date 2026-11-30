import React, { useEffect, useRef } from "react";
import type { StoryFilteredImageProps } from "./StoryFilteredImage";

// CSS filters are visible in the editor but are not painted by DOM snapshot libraries.
// Draw at display density so the preview and snapshot contain the same graded pixels.
export default function StoryFilteredImage({uri,width,height,contentFit,matrix,onReady}: StoryFilteredImageProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let active = true;
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      const canvas = ref.current;
      if (!active || !canvas) return;
      const ctx = canvas.getContext("2d", {willReadFrequently:true});
      if (!ctx) return;
      const density = Math.min(window.devicePixelRatio || 1,3);
      const w = canvas.width = Math.max(1,Math.round(width*density));
      const h = canvas.height = Math.max(1,Math.round(height*density));
      const zoom = (contentFit === "cover" ? Math.max : Math.min)(w/image.width,h/image.height);
      const iw = image.width*zoom, ih = image.height*zoom;
      ctx.drawImage(image,(w-iw)/2,(h-ih)/2,iw,ih);
      if (matrix) {
        const pixels=ctx.getImageData(0,0,w,h), d=pixels.data;
        for (let i=0;i<d.length;i+=4) {
          const r=d[i],g=d[i+1],b=d[i+2],a=d[i+3];
          for (let channel=0;channel<4;channel++) {
            const j=channel*5;
            d[i+channel]=matrix[j]*r+matrix[j+1]*g+matrix[j+2]*b+matrix[j+3]*a+255*matrix[j+4];
          }
        }
        ctx.putImageData(pixels,0,0);
      }
      onReady?.(uri);
    };
    image.src=uri;
    return () => { active=false; };
  },[uri,width,height,contentFit,matrix,onReady]);
  return <canvas ref={ref} style={{width,height,display:"block"}} />;
}
