import { type ExcalidrawImperativeAPI } from '../../core/excal';
/** La tecla de borrar de Excalidraw: Supr o Retroceso, sin Ctrl/Cmd. */
export declare function isDeleteKey(event: KeyboardEvent): boolean;
/** ¿Es un clic en «Borrar» de Excalidraw (la papelera o el menú contextual)? */
export declare function isDeleteControl(target: EventTarget | null, deleteLabel: string): boolean;
export declare function PageDeleteGuard({ api, enabled }: {
    api: ExcalidrawImperativeAPI | null;
    enabled: boolean;
}): import("react").JSX.Element;
//# sourceMappingURL=pageDeleteGuard.d.ts.map