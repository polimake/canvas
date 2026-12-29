import React from "react";
import type { FontFamilyValues } from "../../element/types";
import "./FontPicker.scss";
export declare const DEFAULT_FONTS: readonly [{
    readonly value: number;
    readonly icon: import("react/jsx-runtime").JSX.Element;
    readonly label: "labels.handDrawn";
    readonly testId: "font-family-hand-drawn";
}, {
    readonly value: number;
    readonly icon: import("react/jsx-runtime").JSX.Element;
    readonly label: "labels.normal";
    readonly testId: "font-family-normal";
}, {
    readonly value: number;
    readonly icon: import("react/jsx-runtime").JSX.Element;
    readonly label: "labels.code";
    readonly testId: "font-family-code";
}];
export declare const isDefaultFont: (fontFamily: number | null) => boolean;
interface FontPickerProps {
    isOpened: boolean;
    selectedFontFamily: FontFamilyValues | null;
    hoveredFontFamily: FontFamilyValues | null;
    onSelect: (fontFamily: FontFamilyValues) => void;
    onHover: (fontFamily: FontFamilyValues) => void;
    onLeave: () => void;
    onPopupChange: (open: boolean) => void;
}
export declare const FontPicker: React.MemoExoticComponent<({ isOpened, selectedFontFamily, hoveredFontFamily, onSelect, onHover, onLeave, onPopupChange, }: FontPickerProps) => import("react/jsx-runtime").JSX.Element>;
export {};
