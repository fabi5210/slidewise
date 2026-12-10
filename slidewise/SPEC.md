# Slidewise — browser PowerPoint clone: master spec

Goal: a **complete, polished, offline-capable PowerPoint-style editor in the browser**: vanilla HTML/CSS/JS, **no build step**, runs by opening `index.html` (file://) or any static server. Everything is a *classic script* (NO `import`/ES modules, no `fetch` of local files — file:// would block them). Only vendored lib: `vendor/jszip.min.js` (global `JSZip`). No CDN, no network.

Research (read the parts relevant to you — they are long):
- `../research/powerpoint-features.md` — feature checklist by tab with P0/P1/P2 priority. **Implement all P0 and P1 items in your area; P2 where time allows.**
- `../research/technical-notes.md` — OOXML/PPTX structure, shape geometry, rendering notes (may still be being written when you start; re-check later).

Quality bar: it must look and feel like PowerPoint (ribbon UI, same tab/group/button names and order, same shortcuts, same defaults). Every control you put on the ribbon must actually work. No placeholder/“coming soon” buttons. No console errors. Robust to empty/odd inputs.

---
## 1. Architecture rules (read carefully — 12 agents work in parallel on disjoint files)

1. **File ownership is exclusive.** You may only create/modify the files listed for you in §9 (stubs already exist). You MAY add new files under your own area if you register them (tell the orchestrator in your final report so `index.html` can include them — or, better, keep everything inside the files you own). Never edit another agent's file or the core files (`js/core/*`, `index.html`, `css/app.css`, `SPEC.md`). If you need a core change, describe it in your final report (“CORE REQUEST: …”) and work around it meanwhile.
2. **Namespace:** everything hangs off `window.SW`. Each file is an IIFE: `(function(){ 'use strict'; var SW = window.SW, U = SW.util; ... })();`
3. **Load order / lazy deps:** scripts load in the order in `index.html`; a file may not assume later files exist at load time. Resolve cross-module calls **lazily at call time** and guard (`SW.charts && SW.charts.render`). Do real initialisation inside `SW.onReady(fn, priority)` (runs after *all* scripts loaded, on DOMContentLoaded). Priorities: 10 data/registries, 30 renderers/engines, 50 default, 70 UI that registers into ribbon/panes, 90 late wiring.
4. **State only through the store** (`SW.store`, §4). Document mutations ONLY inside `SW.store.mutate(label, fn, opts)`. Never keep references to deck objects across mutations/undo (re-find by id). UI state lives in `SW.store.state` (via `setState`) or in your own module closure.
5. **Commands + shortcuts** through `SW.cmd` (§5). Ribbon buttons, context menus, shortcuts, and the search palette all call `SW.cmd.run(id,args)`. Command ids are namespaced; only the owner of a prefix registers it (§6).
6. **Ribbon contributions** via `SW.ribbon.addGroup(tabId, groupDef)` (§7) — each agent adds its own groups to the tabs; the UI agent builds the framework and the tab shells.
7. **Icons:** register your icons with `SW.icons.register(name, svgInnerOrFullSvg)`; reference by name in controls. Style: 24×24 viewBox, `currentColor` strokes/fills, simple flat glyphs. Always register the icons you use (don't rely on someone else's) using a unique prefix `yourarea-name` or generic names only if you are the UI agent.
8. **Units:** layout geometry in **px @96dpi** (slide 1280×720 = 13.333×7.5in); typography (font size, line width, shadow/blur distances, character spacing, paragraph spacing before/after) in **pt**; angles in degrees (clockwise); opacity/alpha 0..1; EMU only inside the PPTX IO code (`U.pxToEmu`).
9. **CSS:** use the `--sw-*` variables from `css/app.css`; scope every selector with a `sw-` prefix (`.sw-foo`) to avoid collisions. Support dark mode through the variables. Slide content itself never uses UI variables (slides render with theme colours).
10. **No globals leaking** other than `SW.*`. No `eval`, no external requests. Use `U.el()` for DOM building or template strings with `U.esc()` for user text (XSS-safe).
11. **Testing (mandatory):** a headless Chromium harness exists: `tools/harness.js` (see header comment) and `tools/check.js`. Run `node --check file.js` on every JS file you write, then drive the real app with Playwright (`require('/abs/path/tools/harness.js')`) to verify your features end-to-end and take screenshots (`h.shot(path)` then Read the png to look at it). Fix everything you find. Put reusable test scripts in `tests/<yourarea>-*.js` (create that folder content freely). Other agents’ modules may be incomplete/buggy while you work — a module that throws must not break yours (separate script tags keep failures isolated), and you may stub the missing pieces **inside your tests only**.
12. Be defensive & fast: debounce re-renders (`requestAnimationFrame`), avoid O(n²) on large decks, no layout thrash in drags.

---
## 2. DOM shell (in `index.html`)

```
#sw-app[data-view]
  #sw-titlebar            (UI)
  #sw-ribbon              (UI)  — tabs row + panel
  #sw-workspace
    #sw-thumbs            (P)   — slide thumbnail panel
    #sw-center
      #sw-view-normal     (E stage inside #sw-stage-wrap; P notes inside #sw-notes)
      #sw-view-outline | #sw-view-sorter | #sw-view-notes | #sw-view-reading   (P)
    #sw-sidepane          (UI pane host: format, animation, comments, selection, designer, ...)
  #sw-statusbar           (P)
  #sw-backstage           (UI)  — File view, full screen
  #sw-overlays            (UI)  — menus, dialogs, tooltips, toasts mount here
```

---
## 3. Data model (JSON, plain objects — everything must `JSON.stringify` cleanly)

Factories & lookups live in `js/core/model.js` (**read it**: `SW.model.newDeck/newSlide/newElement/findElement/geom/getPlaceholderParent/...`).

```
Deck { version:1, meta:{title,author,subject,keywords,created,modified},
       size:{w,h,preset:'16:9'|'4:3'|...|'custom',orientation}, masters:[Master], slides:[Slide],
       sections:[{id,name,collapsed}], customShows:[{id,name,slideIds:[]}],
       showSettings:{type:'speaker'|'individual'|'kiosk', loop, useTimings, showWithoutNarration, showWithoutAnimation, penColor, laserColor, slideRange:{from,to}|null, customShow:id|null, advance:'manual'|'timings'},
       guides:{h:[px],v:[px]}, defaults:{shape,textBox,line}, settings:{language,spellcheck} }
Master { id, name, theme:Theme, background:Fill, textStyles:{title:[Lvl], body:[Lvl x9], other:[Lvl x9]}, elements:[Element], layouts:[Layout] }
Layout { id, masterId, name, type, showMasterShapes, background:Fill|null, elements:[Element] }
Slide  { id, layoutId, name, background:Fill|null, followMaster:true(show master shapes), elements:[Element],
         notes:TextBody, transition:Transition|null, anims:[Anim], comments:[Comment], hidden:bool, sectionId:id|null,
         timing:{advanceAfter:sec|null}|null }       // advance timings live in transition.after
Theme  { id, name, colors:{dk1,lt1,dk2,lt2,accent1..6,hlink,folHlink  -> '#rrggbb'}, fonts:{major,minor}, bgStyles?:[...] }
```

Master/layout elements are ordinary elements with a `placeholder:{type,idx}`; `placeholder.type ∈ title|ctrTitle|subTitle|body|obj|pic|chart|tbl|media|dgm|dt|ftr|sldNum`. Slide placeholders **inherit** geometry (when `x/y/w/h` are absent) and text style from layout → master; use `SW.model.geom(deck, container, el)` for effective geometry, `SW.model.materializeGeom()` before the user moves/resizes one. Text style cascade (lowest→highest priority): theme fonts → master `textStyles[title|body|other][lvl]` → master placeholder paragraph defaults → layout placeholder paragraph defaults → slide element paragraph/run props.

### Colour value (`SW.color`)
`'#rrggbb'` | `'rgba(r,g,b,a)'` | `'transparent'` | `{scheme:'accent1'|'dk1'|'lt1'|'dk2'|'lt2'|'tx1'|'bg1'|'tx2'|'bg2'|'accent2'..'accent6'|'hlink'|'folHlink', lumMod?, lumOff?, tint?, shade?, alpha?}`. Always resolve through `SW.color.css(c, theme)`; pass the theme from `SW.model.themeOf(deck, container)` (ctx.theme in the renderer).

### Fill
`{type:'none'}` | `{type:'solid', color}` | `{type:'gradient', kind:'linear'|'radial'|'rect'|'path', angle:deg(0 = left→right, 90 = top→bottom), stops:[{pos:0..1,color}], rotWithShape?:true}` | `{type:'image', src:'m:id'|url, mode:'stretch'|'tile', alpha?, offset?:{l,t,r,b}, scale?:{x,y}}` | `{type:'pattern', pattern:'ltDnDiag'|'dkUpDiag'|'smCheck'|'cross'|... (OOXML names), fg:color, bg:color}`. `undefined` fill on a shape = "use default for that element kind" (renderer applies theme default: accent1 for shapes).
### Line
`{type:'none'|'solid'|'gradient', color, w:pt, dash:'solid'|'sysDot'|'sysDash'|'dash'|'dashDot'|'lgDash'|'lgDashDot'|'lgDashDotDot', cap:'flat'|'round'|'square', join:'round'|'bevel'|'miter', compound?:'sng'|'dbl'|'thickThin'|'thinThick'|'tri', head?:{type:'none'|'triangle'|'stealth'|'diamond'|'oval'|'arrow', w:'sm'|'med'|'lg', len:'sm'|'med'|'lg'}, tail?:{…}}`
### Effects (`el.effects`, all optional)
`{shadow:{type:'outer'|'inner'|'perspective', color, blur:pt, dist:pt, angle:deg, scale?:1, alpha?}, glow:{color, radius:pt}, softEdge:pt, reflection:{blur:pt, dist:pt, size:0..1, startAlpha, endAlpha}, bevel:{type:'circle'|'slope'|..., w:pt, h:pt}, rot3d:{x,y,z,persp}, opacity:0..1}` — the renderer approximates what CSS/SVG can do; exporter writes what it understands.

### Element (common)
```
{ id, type, name, x, y, w, h, rot:deg, flipH, flipV, locked, hidden, alt, altTitle?,
  placeholder?:{type,idx}, fill?, line?, effects?, link?:{url|slide:id|action:'next'|'prev'|'first'|'last'|'end'|'show:<customShowId>'|'file:..'}, tooltip?,
  // type-specific:
}
```
Z-order = array order (first = back). `type`:

| type | extra fields |
|---|---|
| `shape` | `prst` (OOXML preset name: 'rect','roundRect','ellipse','rightArrow',… `'line'`, `'straightConnector1'`, `'bentConnector3'`, `'curvedConnector3'`…), `adj:{adj1:n,adj2:n,…}` (raw OOXML guide values e.g. 16667), `custGeom?:{paths:[{d:'SVG path in 0..w,0..h of a viewBox', fill?:bool, stroke?:bool}], w, h}` for freeforms, `text?:TextBody`, `textBox?:true`, `conn?:{start:{id,site}|null, end:{id,site}|null}` for glued connectors |
| `image` | `src:'m:id'|url`, `crop:{l,t,r,b}|null` (fractions 0..1 of source trimmed), `imageFx:{brightness,contrast (−1..1), saturation (0..2, 1=normal), grayscale?, sepia?, blur?(px), recolor?:{kind:'grayscale'|'sepia'|'duotone',color?}, artistic?:id, transparency?:0..1, sharpen?}|null`, `prst?` (crop-to-shape), `text?` (rare) |
| `table` | `table:{cols:[px], rows:[{h:px, cells:[Cell]}], style:'<styleId>', flags:{firstRow,lastRow,firstCol,lastCol,bandRow,bandCol}}`; `Cell:{text:TextBody, fill?, borders?:{l,r,t,b: Line|null}, anchor?:'t'|'ctr'|'b', colSpan?, rowSpan?, hMerge?:true, vMerge?:true, margins?:[l,t,r,b]}`; `w`/`h` of element == sum of cols/rows |
| `chart` | `chart:{kind:'column'|'bar'|'line'|'pie'|'doughnut'|'area'|'scatter'|'bubble'|'radar'|'stock'|'combo'|'waterfall'|…, grouping:'clustered'|'stacked'|'percent', title:{show,text}, legend:{show,pos:'t'|'b'|'l'|'r'}, cats:[string], series:[{name, vals:[number], x?:[number], size?:[number], color?, kind?, axis2?}], axes:{cat:{title,show,grid}, val:{title,show,grid,min,max,numFmt}}, labels:{show,value,percent,cat,pos}, style:1..48, …}` |
| `group` | `children:[Element]` — **invariant:** children coordinates are in the same coordinate space as the group's parent *as if the group had rot 0*; group `x,y,w,h` = union bbox of children (unrotated). Rotating a group sets `group.rot` only; moving translates children deeply; resizing rescales children deeply. |
| `video` / `audio` | `src:'m:id'|url`, `poster?`, `play:{auto,loop,volume,start?,end?,controls,hideInShow?,fullscreen?,rewind?}` |
| `ink` | `paths:[{d:'M..' in element-local px, color, w:pt, alpha, tool:'pen'|'pencil'|'highlighter'}]` |
| `smartart` | `smartart:{layout:'<id>', nodes:[{id,text,children:[…]}], colors:'<id>', style:'<id>', …}` |
| `icon` | `icon:{svg:'<svg …>'|id:'<libId>'}` (colourable via `fill`) |
| `equation` | `equation:{latex:'…', display:bool, size:pt}` (rendered with MathML) |

Every type renders through `SW.render.registerType(type, fn)` (§8) — the owner of the type registers it.

### TextBody
```
{ paras:[Para], anchor:'t'|'ctr'|'b', insets:[l,t,r,b] px (default [9.6,4.8,9.6,4.8]), wrap:true, autofit:'none'|'shape'|'norm', fontScale?:0..1, vert:'horz'|'vert'|'vert270'|'eaVert'|'wordArtVert', cols:1, colGap:px, wordArt?:{…} }
Para { runs:[Run], algn:'l'|'ctr'|'r'|'just'|'dist', lvl:0..8, bullet:{type:'none'|'char'|'num', char, font, color?, size?:pct, numType:'arabic'|'alphaLc'|'alphaUc'|'romanLc'|'romanUc'|…, startAt}, lnSpc:{pct:n}|{pts:n}, spcBef:{pts}|{pct}, spcAft:{…}, marL:px, indent:px, rtl?, tabs?:[…],
       // paragraph-level run defaults (apply to runs that don't set them): sz,b,i,u,color,font }
Run  { t, b, i, u:true|'sng'|'dbl'|…, s:bool(strike), sz:pt, color, font, hl:color(highlight), sup:bool, sub:bool, baseline?:±pct, caps:'all'|'small', spc:pt, link:{url|slide|action}, fx:{shadow,outline:{w,color},glow,reflection,fill:Fill}, lang, br:true (line break run, no t), field:'slidenum'|'datetime'|'footer'|'datetime:<fmt>' }
```
`SW.model.textOf(tb)`, `textBodyFromString(str)`. Font names may be theme refs `'+mj'` (major) / `'+mn'` (minor).

### Slide extras
```
Transition { type:'fade'|…(id from SW.transitions catalog), dir?, opts?:{}, dur:sec, onClick:true, after:sec|null, sound?:null }
Anim { id, target:elId, effect:id (SW.anim catalog), cat:'entrance'|'emphasis'|'exit'|'path', trigger:'click'|'with'|'after', dur:sec, delay:sec, repeat:n|'untilNextClick'|'untilEnd', rewind?, autoReverse?, dir?, opts?:{}, para?:null|'all'|index (text build), afterAnim?:'none'|'hide'|'hideOnClick'|{dim:color}, path?:'SVG path (motion)' }   // anims[] order = timeline order
Comment { id, author, initials, text, date, resolved, x?, y?, replies:[{id,author,text,date}] }
```
**Sections:** each slide has `sectionId`; `deck.sections` holds names/order (derived from first appearance); slides of a section are contiguous (`SW.model.sectionGroups(deck)`).

### Native file format
`.swp` = JSON `{format:'slidewise', version:1, deck, media:{id:{mime,name,dataUrl}}}` (see `SW.media.exportFor/importAll`).

---
## 4. Core services (already implemented — `js/core/*`; read the source)

- `SW.util` (`uid, clamp, round, clone, merge, el, esc, debounce, throttle, rotatePoint, rotatedBBox, unionRects, rectsIntersect, download, pickFiles, readFile, dataUrlToBlob, loadImage, px/pt/emu conversions, isMac`).
- `SW.bus` events: `ready, deck:loaded, deck:change{label,key}, slide:change, selection:change, state:change, edit:target, view:change, zoom:change, format:state, media:change, toast`.
- `SW.color` (`css, hex, resolve, parse, lighten, luminance, contrastText, palette(), STANDARD`).
- `SW.model` (factories, `themes` registry + `registerTheme`, `themeOf`, `currentTheme`, `cssFont`, `fontName`, lookups, `geom`, inheritance, `LAYOUT_DEFS`, `newLayout`, `newMaster`, `sectionGroups`).
- `SW.media` (`add(blob|dataUrl) -> Promise<'m:id'>`, `url(ref)`, `toBlob`, `dataUrl`, `arrayBuffer`, `exportFor(deck)`, `importAll`).
- `SW.store`: `state{deck,currentSlideId,selection[],selectedSlides[],editing:{kind:'slide'|'layout'|'master',id},view,zoom,showGrid,showGuides,showRuler,showNotes,snapToGrid,snapToObjects,gridSize,tool,sidePane,dirty,fileName,presenting,…}`, `deck()`, `container()` (current slide/layout/master), `currentSlide()`, `elements()`, `selectedElements()`, `find(id)`, `load(deck,meta)`, `mutate(label, fn(deck,state), {key})`, `undo/redo/canUndo/canRedo`, `setState(patch)`, `select(ids)`, `setCurrentSlide(id)`, `endCoalesce()`.
  - Coalescing: continuous gestures (drag, nudge, slider) pass `{key:'move-'+gestureId}`.
  - A deck must always keep ≥1 slide: deleting the last slide must replace it with a new blank one.
  - After you create/delete things inside `mutate`, call nothing else — `deck:change` is emitted for you and views re-render.
- `SW.cmd` — see §5. `SW.onReady`.
- `SW.errors` (uncaught errors array for tests), `SW.app.ready`.

---
## 5. Commands
`SW.cmd.register(id, {label, run(args), isEnabled(args), isActive(args), shortcut:'Mod+Shift+z'|[..], global:bool, icon})`; `SW.cmd.run(id,args)`. `Mod` = Ctrl/Cmd. Shortcuts don’t fire inside inputs/contenteditable unless `global:true`. Register **every** feature as a command (ribbon, context menu and palette all reuse them). Commands that act on "the selection" must work on the current selection from `SW.store`.

## 6. Command-prefix ownership (register only your own prefixes)
| prefix | owner | notes |
|---|---|---|
| `edit.undo/redo` | core | done |
| `edit.cut/copy/paste/pasteSpecial/duplicate/delete/selectAll/selectNone`, `arrange.*` (align*, distribute*, group, ungroup, regroup, front, back, forward, backward, rotateLeft/Right, flipH/V, lock, unlock), `nav.*` (selection keyboard nav), `view.zoom*`, `view.grid`, `view.guides`, `view.ruler`, `view.snap*`, `select.*`, `selpane.*` | **E** |
| `format.*` (font, size, bold, italic, underline, strike, color, highlight, sup/sub, case, clear, align, bullets, numbering, indent, lnSpc, spcBef/Aft, columns, direction, vertAlign, autofit, textEffects), `text.*` (insert textbox, wordart, symbol, hyperlink, date/time, slide number, object), `edit.find/replace/gotoSlide?`, `wordart.*` | **X** |
| `insert.shape`, `shape.*` that change geometry (changeShape, editPoints, merge*, connector), `draw.*`, `ink.*` | **S** |
| `shape.fill/outline/effects/style/*` styling + `format.painter`, `eyedrop`, `pane.format*`, `size.*` | **Q** |
| `table.*`, `insert.table`, `picture.*`, `insert.picture`, `media.*`, `insert.video/audio` | **M** |
| `chart.*`, `insert.chart` | **C** |
| `smartart.*`, `insert.smartart`, `equation.*`, `insert.equation`, `icon.*`, `insert.icon` | **G** |
| `design.*`, `master.*`, `layout.*`, `theme.*`, `bg.*`, `slidesize.*`, `designer.*`, `template.*`, `slide.layout`, `slide.reset` | **D** |
| `slide.new/duplicate/delete/move/hide/copy/paste…`, `section.*`, `view.normal/outline/sorter/notes/reading`, `view.notes.toggle`, `comment.*`, `review.*`, `spell.*`, `a11y.*`, `status.*` | **P** |
| `trans.*`, `anim.*`, `show.*` (show.start/startCurrent/presenter/setup/rehearse/hide, customshow.*) | **T** |
| `file.*` (new/open/save/saveAs/export*/print/close/share/properties), `io.*`, `import.*` | **F** |
| `ui.*` (palette, shortcuts help, options, theme toggle, ribbon collapse), `app.*` | **UI** |

## 7. Ribbon API (implemented by UI agent in `js/ui/ribbon.js`; used by everyone)
```js
SW.ribbon.addTab({ id, label, order, contextual?:{ label, color, when:()=>bool }, onShow?, panelClass? })   // UI agent registers ALL tabs below; others only addGroup
SW.ribbon.addGroup(tabId, { id, label, order, launcher?:cmdId|fn, controls:[Control], when?:()=>bool })
Control types (all accept: id, label, tooltip, icon, cmd, args, size:'large'|'small'|'icon', disabled?:()=>bool, active?:()=>bool, visible?:()=>bool, width):
  {type:'button', cmd, toggle?:true}                         // toggle uses SW.cmd.isActive for pressed state
  {type:'split', cmd, args, menu:[MenuItem]|()=>[MenuItem]}  // primary action + dropdown arrow
  {type:'menu', label, icon, menu:[MenuItem]|()=>[MenuItem]} // dropdown-only
  {type:'gallery', items:()=>[{id,label,html|svg|node(), cmd, args, active?}], columns, rows, itemW, itemH, more?:[MenuItem], title}   // in-ribbon gallery with scroll/expand arrow
  {type:'color', cmd, get:()=>colorValue, automatic?:true, none?:'No Fill', more?:true, recent?:true, icon}   // split colour button: click applies get(), arrow opens palette → cmd args = colorValue|null
  {type:'select', id, options:[{v,l}]|()=>[..], get, cmd, editable?:bool, width, fontPreview?:bool}          // combobox (font family/size, zoom…) cmd args = chosen value
  {type:'number', get, cmd, min,max,step,unit}               // spinner
  {type:'check', label, cmd, get}
  {type:'row', controls:[…]}  {type:'col', controls:[…]}  {type:'sep'}
  {type:'custom', render:(container)=>void|cleanup}
MenuItem: {label, cmd, args, icon, shortcut?, checked?:()=>bool, disabled?:()=>bool, separator:true, header:'text', submenu:[MenuItem], gallery:{items,columns…}, custom:(container)=>void}
```
Tabs & orders (fixed ids): `file`(backstage), `home`, `insert`, `draw`, `design`, `transitions`, `animations`, `slideshow`, `review`, `view`, `help`; contextual: `shapeformat` (Shape Format), `pictureformat`, `tabledesign`, `tablelayout`, `chartdesign`, `chartformat`, `mediaformat`(Video Format), `playback`(Playback), `smartartdesign`, `smartartformat`, `graphicsformat`(icons), `equation`, `slidemaster`, `inkformat?`. Ribbon state (enabled/active/value) refreshes on `selection:change`, `deck:change`, `format:state`, `state:change`.

UI widgets (`js/ui/widgets.js`, UI agent): `SW.ui.menu(anchor|{x,y}, items, opts)`, `SW.ui.contextMenu(x,y,items)`, `SW.ui.dialog({title, body:Node, buttons:[{label,primary,cancel,onClick(close)}], width, height, onClose, resizable}) -> {el, close}`, `SW.ui.alert/confirm/prompt(msg,…) -> Promise`, `SW.ui.toast(msg,kind)`, `SW.ui.colorPicker({anchor, value, onPick, none, automatic, theme, recent}) -> {close}`, `SW.ui.colorSwatch`, `SW.ui.gridPicker({rows,cols,onPick,label})` (table size), `SW.ui.pane.register({id,title,render(container,api),onShow,onHide,width}) / show(id) / hide() / toggle(id) / current()`, `SW.ui.tooltip` (auto from `title`), `SW.ui.field` helpers (`numberInput`, `slider`, `select`, `checkbox`, `radio`, `colorButton`, `fillEditor(fill, onChange)` — a reusable fill editor, `lineEditor`), `SW.ui.pickFiles = SW.util.pickFiles`.
`SW.icons.register(name, svg)`, `SW.icons.get(name) -> svg string`, `SW.icons.el(name,size)`.

## 8. Rendering API (R agent, `js/render/*`)
```js
SW.render.slide(deck, slide, opts)        -> HTMLElement  // div.sw-slide, width/height = deck.size px, position:relative, overflow:hidden. opts:{mode:'edit'|'view'|'thumb'|'print', prompts:true (placeholder prompt text in edit mode), hideEls:[ids], animState?}
SW.render.container(deck, container, opts)// same for layout / master (master view)
SW.render.element(el, ctx)                // positioned wrapper div.sw-el[data-id][data-type] containing the type renderer's content. ctx:{deck, container, slide?, theme, mode, parent?:group, size}
SW.render.registerType(type, (el, ctx)=>HTMLElement)   // content only, sized el.w × el.h (unrotated, no x/y). Wrapper handles x,y,rot,flip,opacity,effects,hidden.
SW.render.thumbnail(slideId|slide, width, opts)       -> HTMLElement (cached, auto-invalidated when slide JSON changes)
SW.render.toCanvas(slide, {scale}) -> Promise<HTMLCanvasElement> ; SW.render.toBlob(slide,{type:'image/png'|'image/jpeg', scale, quality}) ; SW.render.toSvgString(slide)
SW.render.fillCss(fill, ctx, w, h) / lineCss / effectsCss helpers (exported so tables/charts reuse)
SW.render.shapeSvg(el, ctx) -> SVGElement   // geometry + fill + line + arrowheads for any prst/custGeom (uses SW.shapes)
```
Text content: R calls `SW.text.render(textBody, ctx, el) -> HTMLElement` (X agent) for every element with `.text`.
Wrapper contract (relied on by editor, show, export): every element’s DOM root is `.sw-el[data-id="<id>"]` with `style.left/top/width/height` in px and `transform: rotate(..) scale(flipX, flipY)`; text container inside has class `.sw-text`.
Geometry/shape API (S agent): `SW.shapes.get(prst) -> {id, name, cat, adjDefaults:{adj1:..}, adjConfig:[{key, min,max, ...}], path(w,h,adj) -> {paths:[{d, fill:'norm'|'none'|'lighten'|…, stroke:bool}], textRect:{l,t,r,b}}, connectionSites(w,h,adj)->[{x,y,angle}] }`, `SW.shapes.catalog() -> [{cat, items:[…]}]` grouped as PowerPoint's gallery (Lines, Rectangles, Basic Shapes, Block Arrows, Equation Shapes, Flowchart, Stars and Banners, Callouts, Action Buttons), `SW.shapes.preview(prst, size, opts) -> svg string`.

## 9. File ownership (stubs exist; each is ≥ what the header says)
UI: `css/ui.css js/ui/{icons,widgets,ribbon,titlebar,backstage,palette}.js` · R: `css/slide.css js/render/{render,effects,raster}.js` · S: `js/data/shapes-geom.js js/editor/{shapes-ui,freeform,connectors,merge-shapes}.js js/ui/tab-draw.js` · E: `css/editor.css js/editor/{stage,selection,transform,snap,clipboard,arrange,rulers,contextmenu,selection-pane,tools}.js` · X: `css/text.css js/editor/{text,text-format,text-dialogs,wordart,find,text-tabs}.js` · M: `css/table-media.css js/data/table-styles.js js/editor/{table,table-ui,picture,picture-ui,media-ui}.js` · C: `css/charts.css js/charts/{render,data-editor,ui,ooxml}.js` · G: `js/editor/{smartart,smartart-ui,equation,icons-lib}.js` · D: `css/design.css js/data/themes.js js/ui/{design-tab,master-view,designer,templates,slide-size}.js` · P: `css/panes.css js/ui/{thumbs,sorter,outline,notes,statusbar,slides-cmds,sections,comments,review,views,view-tab}.js` · T: `css/show.css js/show/{transitions,animations,slideshow,presenter,ink,anim-pane,tabs,rehearse}.js` · Q: `css/format.css js/ui/{format-pane,shape-format,styles-presets,format-painter}.js` · F: `js/io/{pptx-export,pptx-import,file,export,print,autosave}.js`. (You may add extra files only inside your own `js/<area>` names with a unique prefix and tell the orchestrator; prefer not to.)

## 10. Cross-module service contracts (what you can rely on others providing — and what you MUST provide)

**E — editor stage** `SW.editor`: `rerender()`, `slideRoot() -> HTMLElement (current rendered .sw-slide)`, `elementNode(id)`, `toSlideCoords(clientX, clientY) -> {x,y}`, `scale() -> number (px per slide px)`, `overlayLayer() -> HTMLElement` (for handles & guides), `setTool(tool)`, `isTextEditing()`, `beginTextEdit(elId, {selectAll, caretAtEnd, point})`, `zoomTo('fit'|n)`, `registerHandleProvider(type, fn)` (types may add custom handles/adjust handles — S uses it for shape adjustment yellow handles & connector end handles; M for table column/row resize; others as needed), `registerDoubleClick(type, fn(el, ev))` (default for text-capable elements = begin text edit; chart → open data editor; smartart → open text pane; image → picture format; …), `registerContextMenu(type, fn(el)->MenuItem[])`. Selection & transforms work for ALL element types, including multi-select, groups, locked elements. Draw-to-insert: `SW.editor.setTool({kind:'shape', prst})` makes the next drag on the stage create a shape; `{kind:'textbox'}`; `{kind:'line', prst:'line'|'straightConnector1'|...}`; other agents may register tool handlers with `SW.editor.registerTool(kind, {onDown(p,ev), onMove(p,ev), onUp(p,ev), cursor})`.
**X — text** `SW.text`: `render(textBody, ctx, el) -> HTMLElement.sw-text` (applies the full inheritance cascade, bullets/numbering, autofit, columns, vertical text, fields, WordArt, links), `parse(domRoot) -> TextBody`, `beginEdit(elId, opts)`, `endEdit(commit)`, `isEditing()`, `editingElementId()`, `getFormatState() -> {bold,italic,underline,strike,sz,font,color,hl,sup,sub,algn,bullet,numbering,lnSpc,…, mixed:{…}}` (works with caret/selection while editing, else with the selected shapes' whole text, else defaults), `applyRun(patch)`, `applyPara(patch)` (same targeting rules), `execCommand`-free implementation preferred (own range → runs model) but contenteditable base is fine. Table cells use `SW.text` the same way (M calls `SW.text.beginEdit` variants: provide `SW.text.beginEditIn(hostNode, textBody, onCommit(newBody), ctx)` so tables/shapes/notes share one editor).
**M**: `SW.table.create(rows, cols, size)`; **C**: `SW.charts.defaultChart(kind)`, `SW.charts.render(chart, w, h, ctx)->SVGElement`, `SW.charts.toOOXML(el)->{chartXml, rels?, workbook?:Promise<Uint8Array>}`, `SW.charts.fromOOXML(xml)->chart`; **G**: `SW.smartart.render`, `SW.equation.render`; **D**: `SW.design.applyTheme(themeId|theme)`, `SW.design.applyLayout(slideIds, layoutId)`, `SW.design.resetSlide`; **P**: `SW.slides.add(layoutId, afterId)`, `duplicate(ids)`, `remove(ids)`, `move(ids,toIndex)`; **T**: catalogs `SW.transitions.list`, `SW.anim.effects` (each with `ooxml` hints), `SW.show.start({from:'beginning'|'current', slideIndex})`, `SW.show.exit()`; **F**: `SW.io.exportPptx(deck)->Promise<Blob>`, `SW.io.importPptx(arrayBuffer)->Promise<deck>`, `SW.io.saveNative/openNative`, `SW.io.restoreSession()->Promise<bool>`, `SW.io.toPdf()`, `SW.io.print()`.

---
## 11. Definition of done (per agent)
1. All JS passes `node --check`; app loads with **zero console errors** (`node tools/check.js`).
2. Every P0+P1 feature in your area works in the real browser (verified by Playwright scripts you wrote in `tests/` + screenshots you looked at).
3. Undo/redo works for everything you mutate; selection/state stay valid.
4. Keyboard shortcuts as in PowerPoint (see research §keyboard shortcuts).
5. Final report (≤ 40 lines): what's done, known gaps, any `CORE REQUEST:`s, the public API you expose beyond this spec, extra files you added.
