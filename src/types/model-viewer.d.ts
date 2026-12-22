import type { ModelViewerElement } from "@google/model-viewer";
import type * as React from "react";

type ModelViewerJsxProps = React.HTMLAttributes<ModelViewerElement> & {
  key?: React.Key;
  src?: string;
  "ios-src"?: string;
  alt?: string;
  poster?: string;
  "camera-controls"?: boolean;
  "touch-action"?: string;
  ar?: boolean;
  "ar-modes"?: string;
  "ar-scale"?: "auto" | "fixed";
  "ar-placement"?: "floor" | "wall";
  "environment-image"?: string;
  "shadow-intensity"?: string | number;
  "shadow-softness"?: string | number;
  exposure?: string | number;
  "tone-mapping"?: string;
  "interaction-prompt"?: string;
  loading?: "auto" | "lazy" | "eager";
  reveal?: "auto" | "manual";
  scale?: string;
  "camera-orbit"?: string;
  "camera-target"?: string;
  "field-of-view"?: string;
  "min-field-of-view"?: string;
  "max-field-of-view"?: string;
  "min-camera-orbit"?: string;
  "max-camera-orbit"?: string;
  "auto-rotate"?: boolean;
  "auto-rotate-delay"?: string | number;
  "rotation-per-second"?: string;
  "disable-zoom"?: boolean;
  "disable-pan"?: boolean;
  "disable-tap"?: boolean;
  "interpolation-decay"?: string | number;
  "orbit-sensitivity"?: string | number;
  ref?: React.Ref<ModelViewerElement>;
  children?: React.ReactNode;
};

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "model-viewer": ModelViewerJsxProps;
    }
  }
}
