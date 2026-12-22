# UI and UX

The source presents a landing/home experience, trip workspace and navigation for itinerary, people, expenses, accommodation, transportation, favourites and polls. Dialogs support trip and sharing actions; `SectionNav`, reusable `ui.jsx` controls, `NumberInput`, `SecureImage` and table/card styles are starting points. See [Home](../../frontend/src/Home.jsx), [navigation](../../frontend/src/SectionNav.jsx), [dialogs](../../frontend/src/TripDialogs.jsx), [shared UI](../../frontend/src/ui.jsx), [styles](../../frontend/src/styles.css).

The stylesheet defines ink `#182C24`, paper `#F8F7F2`, panel `#FFFFFF`, green `#194D3A`, red delete `#B42318`, and a 13px base radius. Inter/system fonts are used, with Be Vietnam Pro in some styles. Responsive rules include 1024px and 450px breakpoints, with other component-specific thresholds; reduced-motion rules exist. These are source observations, not a complete design-token specification or a visual review. Inspect relevant component states, forms, tables and neighboring layouts before changes; confirm loading, empty and error states per screen.

Project reference links supplied by the owner: [desktop](https://www.figma.com/design/tuoI2lJLWpT4p3o6GWWhmM?node-id=3-2) and [mobile](https://www.figma.com/design/tuoI2lJLWpT4p3o6GWWhmM?node-id=3-5857). Access, approval status and fidelity to the current source are **UNKNOWN**. No screenshots or rendered design comparisons were observed during this documentation task.

## Screens, dialogs and shared components

| Area | Components and common interactions |
|---|---|
| Landing and trips | `Home.jsx`: trip list/create and authentication entry; `TripDialogs.jsx`: create, sign-in, share, add/manage sections. |
| Workspace | `main.jsx`, `SectionNav.jsx`: section selection and shared save/loading/error state; `TripCover.jsx` and `SecureImage.jsx` handle image display. |
| Trip details | `Itinerary.jsx` for day navigation, activity form, Nominatim **Địa điểm** picker, participant picker, compact weather on period cards (Theo buổi) or activity hours (Theo giờ), outline **Xem lộ trình** / **Lộ trình đi** / **Lộ trình về** chips and a compact mint **Tổng {km}** chip in one row under the heading (Figma `189:217`, mint family `88:16`); `Sections.jsx` for people, expenses, hotels, transit, rentals and custom rows; `Favourite.jsx` for check-in/food. Weather is a hint, not a widget; km is OSRM, not a map. Mountain header, snap day picker (optional mint **Hôm nay** pill on today’s on-trip day in the trip time zone), swipe section bar, and two activity chips (**Xem bản đồ** + **Xem thêm**) stay. **Xem bản đồ** uses Maps `search/?api=1&query=` with the place display name, not a bare coordinate pin. |
| Money and polls | `Fund.jsx`, `SettlementPanel.jsx`, `Vote.jsx`: fund/settlement and general poll forms, results, voting and owner reset. |
| Data import | `ExcelImport.jsx`: workbook selection, preview, mode and feedback. |

`ui.jsx` provides `Dialog`, `EditorForm`, `Field`, `FieldGroup`, `FilePicker`, `MoreMenu`, `RowMoreMenu`, `ColumnControls` and custom cell/field helpers. `NumberInput` handles numeric input; `Icons` supplies symbols. Related rows, custom columns and mobile cards should be checked together when changing shared controls.

## Controls and interaction states

Base `.button` uses padding and border; variants include `.button-primary`, `.button-danger`, `.button-quiet`, `.button-small` and `.button-icon`. Source includes hover, active, disabled and focus-visible styles; sizing is contextual rather than a single universal scale. Forms use labeled `Field`, required/optional indicators and `EditorForm`, with validation errors rendered as `role="alert"`; notices can use `role="status"`. `Dialog` uses a native dialog with labelled title, optional description, close control and busy handling. More menus support Escape and return focus; row menus handle positioning and keyboard movement. Use source rather than assuming every component implements the same behavior. [Shared controls](../../frontend/src/ui.jsx), [styles](../../frontend/src/styles.css).

Tables use `.table-scroll` and, for supported sections, `.mobile-card-table` to switch presentation; mobile cards expose primary values and details/actions. Breakpoints include 1024px for many workspace/table adaptations, 450px for narrow layouts, and component-specific 1100, 760, 700, 640, 600 and 360px rules. Buttons have accessible names for icon actions; day controls use `aria-pressed` and `aria-live`; poll results have accessible labels. Some animations respect reduced-motion preferences. Review keyboard focus, dialog focus, overflow menus, screen-reader labels and disabled/loading/empty/error states at desktop and mobile; the existence of these conventions is not an accessibility audit or proof of visual fidelity. [Itinerary](../../frontend/src/Itinerary.jsx), [polls](../../frontend/src/Vote.jsx), [styles](../../frontend/src/styles.css).
