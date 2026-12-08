"use client";

/**
 * AnimateBox.dev — Shoreline Button (React)
 * https://animatebox.dev
 *
 * Thin client wrapper around createShorelineButton. Mount on a sized
 * container; the factory builds the WebGL stage + hit target inside.
 * © AnimateBox.dev — free / licensed use per product terms.
 */

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";
import { createShorelineButton } from "./shoreline-button.js";
import "./ShorelineButton.css";

const DEFAULT_FONT = {
  fontFamily: "DM Sans",
  fontWeight: 500,
  letterSpacing: "0.01em",
};
const DEFAULT_FILL = {
  cyan: "#e8e8e8",
  coral: "#7a7a7a",
  crimson: "#141414",
  balance: 0,
};
const DEFAULT_PLACEMENT = { x: 0, y: 0, angle: 0, tilt: 0 };
const DEFAULT_RESPONSE = { pull: 5, ripple: 5, glint: 5 };
const DEFAULT_ADVANCED = {
  seamSoftness: 100,
  glowReach: 100,
  haze: 100,
  rim: 100,
  shadow: 100,
};

/**
 * @typedef {object} ShorelineButtonHandle
 * @property {(u?: number, v?: number) => void} press
 * @property {(next: object) => void} setOptions
 */

/**
 * @typedef {object} ShorelineButtonProps
 * @property {string} [label]
 * @property {string} [link]
 * @property {string} [background]
 * @property {string} [textColor]
 * @property {number} [buttonWidth]
 * @property {number} [buttonHeight]
 * @property {number} [radius]
 * @property {number} [speed]
 * @property {number} [wave]
 * @property {"vertical" | "horizontal"} [orientation]
 * @property {string} [labelBlend]
 * @property {object} [font]
 * @property {object} [fill]
 * @property {object} [placement]
 * @property {object} [response]
 * @property {object} [advanced]
 * @property {(() => void) | null} [onClick]
 * @property {string} [className]
 * @property {import("react").CSSProperties} [style]
 */

/**
 * @type {import("react").ForwardRefExoticComponent<
 *   ShorelineButtonProps & import("react").RefAttributes<ShorelineButtonHandle>
 * >}
 */
export const ShorelineButton = forwardRef(function ShorelineButton(
  {
    label = "HOVER ME",
    link = "",
    background = "#0b0b0c",
    textColor = "#0b0b0c",
    buttonWidth = 520,
    buttonHeight = 160,
    radius = 80,
    speed = 5,
    wave = 5,
    orientation = "vertical",
    labelBlend = "normal",
    font = DEFAULT_FONT,
    fill = DEFAULT_FILL,
    placement = DEFAULT_PLACEMENT,
    response = DEFAULT_RESPONSE,
    advanced = DEFAULT_ADVANCED,
    onClick = null,
    className = "",
    style,
  },
  ref
) {
  const hostRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const apiRef = useRef(
    /** @type {ReturnType<typeof createShorelineButton> | null} */ (null)
  );
  const onClickRef = useRef(onClick);
  onClickRef.current = onClick;

  const fontKey = JSON.stringify(font);
  const fillKey = JSON.stringify(fill);
  const placementKey = JSON.stringify(placement);
  const responseKey = JSON.stringify(response);
  const advancedKey = JSON.stringify(advanced);

  useImperativeHandle(ref, () => ({
    press(u, v) {
      apiRef.current?.press(u, v);
    },
    setOptions(next) {
      apiRef.current?.setOptions(next);
    },
  }));

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;

    const instance = createShorelineButton(host, {
      label,
      link,
      background,
      textColor,
      buttonWidth,
      buttonHeight,
      radius,
      speed,
      wave,
      orientation,
      labelBlend,
      font,
      fill,
      placement,
      response,
      advanced,
      onClick: () => onClickRef.current?.(),
    });

    apiRef.current = instance;

    return () => {
      instance.destroy();
      apiRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- object props keyed via JSON
  }, [
    label,
    link,
    background,
    textColor,
    buttonWidth,
    buttonHeight,
    radius,
    speed,
    wave,
    orientation,
    labelBlend,
    fontKey,
    fillKey,
    placementKey,
    responseKey,
    advancedKey,
  ]);

  return (
    <div
      ref={hostRef}
      className={`ab-shoreline-button-host ${className}`.trim()}
      style={{
        width: "100%",
        height: "100%",
        minHeight: 240,
        ...style,
      }}
      data-animatebox="shoreline-button"
      data-ab-brand="AnimateBox.dev"
    />
  );
});

export default ShorelineButton;
