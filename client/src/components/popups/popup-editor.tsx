import { createContext, useContext, useMemo, useState } from "react";
import { createUsePuck, FieldLabel, Puck, type Field } from "@puckeditor/core";
import "@puckeditor/core/puck.css";
import "./puck-theme.css";
import { Monitor, Palette, Smartphone, Target, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PopupKind } from "@/lib/api-client/types";
import {
  FontsContext,
  LiveContext,
  popupConfig,
  type ClientFont,
  type LiveData,
  type PopupDocument,
  type PopupDefaults,
  type PopupMetadata,
} from "@/lib/popups";
import { EditorStyles } from "@/lib/popups/editor-styles";
import { cn } from "@/lib/utils";
import { ColorField } from "./color-field";
import { FontField } from "./font-field";
import { BASE_URL } from "@/lib/api";
import { LivePicker } from "./live-picker";
import { SaveLook } from "./save-look";
import { countdownStyle, type SavedLook } from "@/lib/looks/countdown";
import { goalLookOf, type GoalSavedLook } from "@/lib/looks/goal";
import type { StoreLookBody } from "@/lib/api-client/types";

/** The widths the canvas shows the page at: a phone, and a laptop. */
const POPUP_VIEWPORTS = { phone: 375, desktop: 1280 } as const;
type PopupViewport = keyof typeof POPUP_VIEWPORTS;

const colorField = (label: string): Field<string> => ({
  type: "custom",
  label,
  // Puck's label (as its other fields have), our control.
  render: ({ value, onChange, readOnly }) => (
    <FieldLabel
      label={label}
      icon={<Palette size={16} />}
      el="div"
      readOnly={readOnly}
    >
      <ColorField
        label={label}
        labelHidden
        value={value ?? ""}
        onChange={onChange}
        readOnly={readOnly}
      />
    </FieldLabel>
  ),
});

/** The client's uploaded fonts, for the font fields. */
const UploadsContext = createContext<readonly ClientFont[]>([]);

function PuckFontField({
  label,
  empty,
  value,
  onChange,
  readOnly,
}: {
  label: string;
  empty: string;
  value: string;
  onChange: (value: string) => void;
  readOnly?: boolean;
}) {
  const uploads = useContext(UploadsContext);
  return (
    <FieldLabel label={label} el="div" readOnly={readOnly}>
      <FontField
        label={label}
        labelHidden
        emptyLabel={empty}
        value={value}
        onChange={onChange}
        uploads={uploads}
        readOnly={readOnly}
      />
    </FieldLabel>
  );
}

const fontField = (label: string, empty: string): Field<string> => ({
  type: "custom",
  label,
  render: ({ value, onChange, readOnly }) => (
    <PuckFontField
      label={label}
      empty={empty}
      value={value ?? ""}
      onChange={onChange}
      readOnly={readOnly}
    />
  ),
});

/** The API's origin: bundled fonts are served from it (`/f/b/{key}.woff2`). */
const API_ORIGIN = BASE_URL.replace(/\/api\/?$/, "");

/** Where the workspace's countdowns and goals are managed, for the pickers' links. */
const ManageLinks = createContext<Partial<Record<keyof LiveData, string>>>({});

function LiveField({
  kind,
  label,
  value,
  onChange,
  readOnly,
}: {
  kind: keyof LiveData;
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  readOnly?: boolean;
}) {
  const live = useContext(LiveContext);
  const links = useContext(ManageLinks);
  const options = (live?.[kind] ?? []).map((x) => ({
    id: x.id,
    name: x.name ?? `#${x.id}`,
  }));
  return (
    <FieldLabel
      label={label}
      icon={kind === "countdowns" ? <Timer size={16} /> : <Target size={16} />}
      el="div"
      readOnly={readOnly}
    >
      <LivePicker
        label={label}
        value={value}
        onChange={onChange}
        options={options}
        manageHref={links[kind]}
        readOnly={readOnly}
      />
    </FieldLabel>
  );
}

const liveField =
  (kind: keyof LiveData) =>
  (label: string): Field<number | null> => ({
    type: "custom",
    label,
    render: ({ value, onChange, readOnly }) => (
      <LiveField
        kind={kind}
        label={label}
        value={value ?? null}
        onChange={onChange}
        readOnly={readOnly}
      />
    ),
  });

const usePuck = createUsePuck();

/** Saves a look; the editor's caller gives it (useSaveLook). */
const SaveLookContext = createContext<
  ((look: StoreLookBody) => Promise<unknown>) | null
>(null);

/** "Save this look": the selected countdown's or goal's look, saved as one of the client's looks. */
function SaveLookField({
  readOnly,
  kind,
}: {
  readOnly?: boolean;
  kind: "countdown" | "goal";
}) {
  const onSave = useContext(SaveLookContext);
  const props = usePuck(
    (s) => s.selectedItem?.props as Record<string, unknown> | undefined,
  );
  if (!onSave) return null;
  return (
    <div className="pb-1">
      <SaveLook
        label="Save this look"
        disabled={readOnly || !props}
        onSave={(name) =>
          onSave(
            kind === "goal"
              ? { kind, name, settings: goalLookOf(props ?? {}) }
              : { kind, name, settings: countdownStyle(props ?? {}) },
          )
        }
      />
    </div>
  );
}

const saveLookField = (
  label: string,
  kind: "countdown" | "goal",
): Field<null | undefined> => ({
  type: "custom",
  label,
  render: ({ readOnly }) => <SaveLookField readOnly={readOnly} kind={kind} />,
});

const HEADING =
  "px-3 pt-3 pb-1.5 font-mono text-[11px] tracking-[0.12em] text-muted-foreground uppercase";

export interface PopupEditorProps {
  /** The document to start from. Puck keeps the working copy; changes come back through onChange. */
  data: PopupDocument;
  kind: PopupKind;
  /** Defaults for elements added from the palette (the brand's colours and fonts). */
  defaults?: PopupDefaults;
  onChange: (data: PopupDocument) => void;
  /** The workspace's countdowns and goals, as they are now: the canvas shows them, the pickers list them. */
  live?: LiveData;
  /** Where they are managed (the pickers link there). */
  manage?: Partial<Record<keyof LiveData, string>>;
  /** The client's saved countdown looks, offered in a countdown's Preset. */
  looks?: readonly SavedLook[];
  /** The client's saved goal looks, offered in a goal's Saved look. */
  goalLooks?: readonly GoalSavedLook[];
  /** Saves a countdown's or goal's look as one of the client's looks. Without, no "Save this look". */
  onSaveLook?: (look: StoreLookBody) => Promise<unknown>;
  /** The client's uploaded fonts: offered in the font fields and loaded into the canvas. */
  fonts?: readonly ClientFont[];
  className?: string;
}

/**
 * The Puck editor laid out as one of our editors: elements and outline on the left, the canvas
 * (the pop-up over a stand-in page, at phone or desktop width) in the middle, the selected
 * element's settings on the right (the pop-up's own when nothing is selected). The canvas is
 * Puck's iframe with the host's styles NOT copied in: it is styled by the pop-up's own CSS,
 * as a client's page will be.
 */
export function PopupEditor({
  data,
  kind,
  defaults,
  onChange,
  live,
  manage,
  looks,
  goalLooks,
  onSaveLook,
  fonts,
  className,
}: PopupEditorProps) {
  const config = useMemo(
    () =>
      popupConfig({
        defaults,
        colorField,
        fontField,
        editorStyles: EditorStyles,
        countdownField: liveField("countdowns"),
        goalField: liveField("goals"),
        looks,
        goalLooks,
        saveLookField: onSaveLook ? saveLookField : undefined,
      }),
    [defaults, looks, goalLooks, onSaveLook],
  );
  const liveData = useMemo<LiveData>(
    () => live ?? { countdowns: [], goals: [] },
    [live],
  );
  const links = useMemo(() => manage ?? {}, [manage]);
  const uploads = useMemo(() => fonts ?? [], [fonts]);
  const canvasFonts = useMemo(
    () => ({ origin: API_ORIGIN, uploads }),
    [uploads],
  );
  const metadata = useMemo<PopupMetadata>(() => ({ kind }), [kind]);
  const [viewport, setViewport] = useState<PopupViewport>("desktop");

  return (
    <LiveContext.Provider value={liveData}>
      <FontsContext.Provider value={canvasFonts}>
        <UploadsContext.Provider value={uploads}>
          <SaveLookContext.Provider value={onSaveLook ?? null}>
            <ManageLinks.Provider value={links}>
              <div className={cn("mosso-puck flex min-h-0 flex-1", className)}>
                <Puck
                  config={config}
                  data={data}
                  onChange={onChange}
                  metadata={metadata}
                  iframe={{ enabled: true, syncHostStyles: false }}
                >
                  <div className="grid min-h-0 w-full flex-1 grid-cols-[15rem_minmax(0,1fr)_18rem]">
                    <aside
                      aria-label="Elements"
                      className="min-h-0 overflow-y-auto border-r bg-card"
                    >
                      <h2 className={HEADING}>Elements</h2>
                      <div className="px-3 pb-3">
                        <Puck.Components />
                      </div>
                      <div className="border-t px-1 pb-3">
                        <Puck.Outline />
                      </div>
                    </aside>
                    <section
                      aria-label="Canvas"
                      className="flex min-h-0 flex-col bg-muted"
                    >
                      <div className="flex items-center justify-center gap-1 border-b bg-card px-3 py-1.5">
                        {(["phone", "desktop"] as const).map((v) => (
                          <Button
                            key={v}
                            type="button"
                            size="sm"
                            variant={viewport === v ? "secondary" : "ghost"}
                            aria-pressed={viewport === v}
                            onClick={() => setViewport(v)}
                          >
                            {v === "phone" ? <Smartphone /> : <Monitor />}
                            {v === "phone" ? "Phone" : "Desktop"}
                          </Button>
                        ))}
                      </div>
                      <div className="flex min-h-0 flex-1 justify-center overflow-auto p-4">
                        <div
                          data-viewport={viewport}
                          className="popup-canvas h-full min-h-[32rem] border bg-background"
                          style={{
                            width:
                              viewport === "phone"
                                ? POPUP_VIEWPORTS.phone
                                : "100%",
                            maxWidth: POPUP_VIEWPORTS.desktop,
                          }}
                        >
                          <Puck.Preview />
                        </div>
                      </div>
                    </section>
                    <aside
                      aria-label="Settings"
                      className="min-h-0 overflow-y-auto border-l bg-card"
                    >
                      <h2 className={HEADING}>Settings</h2>
                      <Puck.Fields />
                    </aside>
                  </div>
                </Puck>
              </div>
            </ManageLinks.Provider>
          </SaveLookContext.Provider>
        </UploadsContext.Provider>
      </FontsContext.Provider>
    </LiveContext.Provider>
  );
}
