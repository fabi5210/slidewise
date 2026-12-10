# Browser PowerPoint clone (vanilla HTML/CSS/JS) - technical research notes

Constraints assumed: no build step, works from `file://` or any static server, classic `<script>` tags (no ES modules, no `import`), no server.
Date of research: 2026-12-09. Items marked **[verified]** were machine-checked during this research (built a PPTX with the included writer, loaded it with python-pptx, rendered all 187 preset shapes to SVG); items marked **[recall]** are from spec/implementation knowledge and should be spot-checked against real PowerPoint output.

## 0. Executive summary and recommended decisions

| Topic | Recommendation |
|---|---|
| Logical slide size | PowerPoint 16:9 widescreen is 13.333 x 7.5 in = 12192000 x 6858000 EMU (4:3 is 10 x 7.5 in = 9144000 x 6858000). **Use model unit = pt, 960 x 540 pt** so that 1 model unit = 1 CSS px at scale 1 and 1 pt = 12700 EMU exactly (12192000/12700 = 960). Convert to EMU only at the PPTX boundary. |
| Renderer | DOM: one absolutely-positioned `div` per element inside a fixed 960x540 "stage" div scaled by `transform: scale(s)`. Shapes' geometry = inline `<svg>` (path from preset evaluator) inside that div; text = a real `div` (contenteditable while editing). Charts = inline SVG. Thumbnails = the same render function in a smaller scaled container with `pointer-events:none`. |
| Preset shapes | Do NOT hand-write 40 formulas. Ship the ECMA-376 `presetShapeDefinitions.xml` converted to a JS data file (`preset-shapes.js`, 196 KB / ~25 KB gzip, 187 shapes) plus a 150-line formula evaluator (`preset-shape-eval.js`). Both are in this research folder and tested. Section 3.5 + Appendix B list the exact guide formulas/path commands for ~55 common shapes (auto-extracted) for reference. |
| PPTX write | `minimal-pptx-writer.js` (in this folder): JSZip-based, ~350 lines, emits master+3 layouts+theme+notes. **[verified]** well-formed, loads in python-pptx. Not verified in real PowerPoint (no PowerPoint available) - XML follows the same structure as PptxGenJS/python-pptx default templates. |
| PPTX read | JSZip + DOMParser, resolve inheritance (slide -> layout -> master), theme colors via clrMap + lumMod/lumOff/tint/shade (code in section 2). |
| JSZip | `https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js` (3.10.1 is the long-standing stable; cdnjs API lists **3.10.2** as latest at research time: `https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.2/jszip.min.js`, SRI `sha512-/ICos1xr6gGjsbC2d7Z6D0hmKAnNbkCv5Pp803Q75xgHowbEcgI4CVOHMHUux/ZorCuod6dzuJOjfNoCKV0tRw==`). For a no-network/offline requirement, vendor `jszip.min.js` (96 KB) next to index.html and use `<script src="vendor/jszip.min.js">` - works from file://. |
| Undo/redo | Per-slide JSON snapshots with structural sharing + coalescing (section 3.7). Binary media lives in a separate `media` map keyed by id so snapshots stay tiny. |
| Persistence | IndexedDB (autosave, debounced) + export/import `.pptx` and a native `.json`. On file:// IndexedDB works in Chrome/Edge/Safari; Firefox treats each file as unique origin (works per file, DB not shared). File System Access API (`showSaveFilePicker`) only in Chromium; fall back to `<a download>` + `<input type=file>`. |
| Presenter view | `window.open` + `postMessage`/`BroadcastChannel`. **Caveat for file://**: BroadcastChannel works between local files in Chrome but not in Firefox (Mozilla bug 1600512, open). Use `window.opener.postMessage` / `popup.postMessage(msg,'*')` as the primary channel (works everywhere, including file://), BroadcastChannel as an optimisation for http(s). |
| Charts | Own SVG renderers for bar/column/stacked/line/area/pie/doughnut/scatter/radar (code in section 4.1). A chart's PPTX form is `c:chartSpace` XML; keep your own JSON chart model and serialise both ways. |

Files delivered next to this document:
- `preset-shapes.js` - `window.PRESET_SHAPES` (all 187 ECMA preset geometries, compact JSON).
- `preset-shape-eval.js` - `PresetGeom.path(name, w, h, {adj:val})` -> SVG path data, text rect, adjust handles, connection sites. Tested over all 187 shapes with no NaN; visually checked ~55 of them.
- `minimal-pptx-writer.js` - `PptxWriter.build(deckJson, JSZip)` -> Blob.

---

## 1. PPTX / PresentationML / DrawingML structure

### 1.1 Package layout (OPC zip)

A .pptx is a ZIP of XML "parts" plus binary media, tied together by **relationships** (`.rels` files) and typed by **[Content_Types].xml**.

```
[Content_Types].xml                      <- must exist, ideally first entry in zip
_rels/.rels                              <- root rels: officeDocument, core props, app props
docProps/core.xml, docProps/app.xml      <- optional but include (PowerPoint is fine without; Keynote/Google import prefer with)
ppt/presentation.xml                     <- slide list, slide size, master list, default text style
ppt/_rels/presentation.xml.rels
ppt/presProps.xml  ppt/viewProps.xml  ppt/tableStyles.xml   <- optional; PowerPoint opens without, but include for safety
ppt/theme/theme1.xml                     <- required (master's theme); theme2.xml for notes master
ppt/slideMasters/slideMaster1.xml (+_rels: layouts + theme)
ppt/slideLayouts/slideLayoutN.xml (+_rels: -> master)
ppt/slides/slideN.xml (+_rels: -> layout, images, charts, notes, hyperlinks, media)
ppt/notesMasters/notesMaster1.xml (+_rels -> theme2)   <- required iff any notesSlide exists
ppt/notesSlides/notesSlideN.xml (+_rels -> notesMaster, slide)
ppt/media/image1.png, video1.mp4, audio1.m4a ...
ppt/charts/chart1.xml (+_rels -> embeddings/Microsoft_Excel_Sheet1.xlsx, optional style1.xml/colors1.xml)
ppt/embeddings/Microsoft_Excel_Sheet1.xlsx   <- chart data workbook (optional; without it "Edit Data" is disabled but chart renders)
ppt/comments/comment1.xml, ppt/commentAuthors.xml   <- legacy comments
ppt/fonts/*.fntdata                      <- embedded fonts (obfuscated); ignore
```

Rules that cause "PowerPoint found a problem with content ... repair" if broken:
1. Every part except `[Content_Types].xml` and `.rels` files must have a content type: either a `<Default Extension=...>` or an `<Override PartName="/ppt/...">`. Missing override for a slide = repair prompt. Extensions used by media (png, jpeg, gif, svg, mp4...) need `Default` entries.
2. Every `r:id` / `r:embed` / `r:link` used inside XML must exist in that part's own `.rels`. Relationship `Target` is relative to the part's folder (`../slideLayouts/slideLayout1.xml` from `ppt/slides/`).
3. `<p:sldId id>` must be >= 256 and unique; `<p:sldMasterId id>` and every `<p:sldLayoutId id>` must be >= 2147483648 and unique **across master + layouts** (master id 2147483648, layouts 2147483649...).
4. Shape ids (`<p:cNvPr id>`) must be unique within a slide (spTree root group is id 1). Duplicates cause repair in some cases and break animation targets.
5. Element order is schema-enforced (xsd:sequence). The most commonly broken ones:
   - `p:sld`: `cSld, clrMapOvr, transition, timing, extLst`
   - `p:presentation`: `sldMasterIdLst, notesMasterIdLst, handoutMasterIdLst, sldIdLst, sldSz, notesSz, ..., defaultTextStyle`
   - `p:sldMaster`: `cSld, clrMap, sldLayoutIdLst, transition, timing, hf, txStyles`
   - `p:spPr`: `xfrm, (custGeom|prstGeom), fill, ln, effectLst, scene3d, sp3d`
   - `a:ln`: `fill, prstDash|custDash, (round|bevel|miter), headEnd, tailEnd`
   - `a:rPr`: `ln, fill, effectLst, highlight, uLnTx/uLn, uFillTx/uFill, latin, ea, cs, sym, hlinkClick, hlinkMouseOver`
   - `a:pPr`: `lnSpc, spcBef, spcAft, buClr*, buSz*, buFont*, (buNone|buAutoNum|buChar|buBlip), tabLst, defRPr`
   - `a:bodyPr` children: `prstTxWarp, (noAutofit|normAutofit|spAutoFit), scene3d, sp3d`
   - `a:p`: `pPr, (r|br|fld)*, endParaRPr`
   - `a:tcPr`: `lnL, lnR, lnT, lnB, lnTlToBr, lnBlToTr, fill`
6. XML-escape `& < >` in `<a:t>`; strip control chars (U+0000-U+001F except tab/LF/CR). Use `xml:space="preserve"` is NOT needed for `a:t` (whitespace preserved), but newlines inside `a:t` are ignored - use separate `<a:p>` or `<a:br/>`.
7. Zip: use DEFLATE; `[Content_Types].xml` first is conventional (PowerPoint does not require it but some validators do). JSZip keeps insertion order - add it first if you care (the writer in this folder adds it after slides; if you want strict ordering, create the zip, `zip.file('[Content_Types].xml', ...)` first with placeholder, then overwrite content later - overwriting keeps position).

### 1.2 Units

| Unit | Meaning |
|---|---|
| EMU | English Metric Unit. 914400 per inch, 360000 per cm, **12700 per pt**, 9525 per CSS px @96dpi |
| Slide size | 16:9 = `cx=12192000 cy=6858000` (13.333 x 7.5 in). 4:3 = `9144000 x 6858000` (10 x 7.5 in). Custom allowed. |
| Font size | `sz` in 1/100 pt (`sz="1800"` = 18 pt) |
| Angles | 60000 per degree (`rot="5400000"` = 90 deg, clockwise positive). Same for `a:lin ang`, arc angles. |
| Percentages | 1/1000 of a percent: `100000` = 100 % (`lumMod val="75000"`, `alpha val="50000"`, `spcPct val="90000"`) |
| Spacing | `spcPts val` in 1/100 pt; `marL`, `indent`, `lIns..bIns` in EMU |
| Line width | `a:ln w` in EMU (12700 = 1 pt) |
| Positions | `a:off x,y` top-left of the unrotated bounding box. Rotation is about the center of that box. flipH/flipV apply before rotation. |

```js
const EMU_PER_PT = 12700, EMU_PER_PX96 = 9525;
const ptToEmu = pt => Math.round(pt * 12700);
const emuToPt = e => e / 12700;
// angle: 60000ths deg
const degToAng = d => Math.round(d * 60000), angToDeg = a => a / 60000;
```

### 1.3 A minimal valid PPTX - exact XML for every part

The files below were produced by `minimal-pptx-writer.js` for a one-slide deck (layout "Title and Content": title placeholder + body placeholder + one rectangle) and **[verified]**: all parts are well-formed XML, python-pptx opens the file and reads slide size, layout name, placeholders, shapes and notes. Whitespace between elements is insignificant (it was added here for readability only; the writer emits compact XML). Minimal set strictly required by PowerPoint = content types, root rels, presentation + rels, one master (+rels), one layout (+rels), theme, one slide (+rels). We include presProps/viewProps/tableStyles/docProps because PowerPoint writes them and some consumers (Keynote, Google Slides) expect them.

Fully-valid wiring checklist: presentation.xml.rels -> master, slides, theme, presProps, viewProps, tableStyles (+ notesMaster); master.rels -> layouts + theme; layout.rels -> master; slide.rels -> layout (+ images/notes/charts).

#### `[Content_Types].xml`

```xml
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  <Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>
  <Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
  <Override PartName="/ppt/slideLayouts/slideLayout2.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
  <Override PartName="/ppt/slideLayouts/slideLayout3.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
  <Override PartName="/ppt/slides/slide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>
  <Override PartName="/ppt/notesMasters/notesMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesMaster+xml"/>
  <Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>
  <Override PartName="/ppt/theme/theme2.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>
  <Override PartName="/ppt/presProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presProps+xml"/>
  <Override PartName="/ppt/viewProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.viewProps+xml"/>
  <Override PartName="/ppt/tableStyles.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.tableStyles+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>
```

#### `_rels/.rels`

```xml
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>
```

#### `docProps/app.xml`

```xml
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
  <TotalTime>0</TotalTime>
  <Application>Microsoft Office PowerPoint</Application>
  <PresentationFormat>Widescreen</PresentationFormat>
  <Slides>1</Slides>
  <Notes>0</Notes>
  <HiddenSlides>0</HiddenSlides>
</Properties>
```

#### `docProps/core.xml`

```xml
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:title>Minimal</dc:title>
  <dc:creator>Author</dc:creator>
  <cp:lastModifiedBy>Author</cp:lastModifiedBy>
  <dcterms:created xsi:type="dcterms:W3CDTF">2026-12-09T15:46:48Z</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">2026-12-09T15:46:48Z</dcterms:modified>
</cp:coreProperties>
```

#### `ppt/presentation.xml`

```xml
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" saveSubsetFonts="1">
  <p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>
  <p:notesMasterIdLst><p:notesMasterId r:id="rId3"/></p:notesMasterIdLst>
  <p:sldIdLst><p:sldId id="256" r:id="rId2"/></p:sldIdLst>
  <p:sldSz cx="12192000" cy="6858000"/>
  <p:notesSz cx="6858000" cy="9144000"/>
  <p:defaultTextStyle>
    <a:defPPr><a:defRPr lang="en-US"/></a:defPPr>
    <a:lvl1pPr marL="0" indent="0" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1">
      <a:buNone/>
      <a:defRPr sz="1800" kern="1200">
        <a:solidFill><a:schemeClr val="tx1"/></a:solidFill>
        <a:latin typeface="+mn-lt"/>
        <a:ea typeface="+mn-ea"/>
        <a:cs typeface="+mn-cs"/>
      </a:defRPr>
    </a:lvl1pPr>
  </p:defaultTextStyle>
</p:presentation>
```

#### `ppt/_rels/presentation.xml.rels`

```xml
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesMaster" Target="notesMasters/notesMaster1.xml"/>
  <Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/presProps" Target="presProps.xml"/>
  <Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/viewProps" Target="viewProps.xml"/>
  <Relationship Id="rId6" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>
  <Relationship Id="rId7" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/tableStyles" Target="tableStyles.xml"/>
</Relationships>
```

#### `ppt/presProps.xml`

```xml
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentationPr xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"/>
```

#### `ppt/viewProps.xml`

```xml
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:viewPr xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:normalViewPr><p:restoredLeft sz="15620"/><p:restoredTop sz="94660"/></p:normalViewPr>
  <p:slideViewPr>
    <p:cSldViewPr>
      <p:cViewPr varScale="1">
        <p:scale><a:sx n="100" d="100"/><a:sy n="100" d="100"/></p:scale>
        <p:origin x="0" y="0"/>
      </p:cViewPr>
      <p:guideLst/>
    </p:cSldViewPr>
  </p:slideViewPr>
  <p:notesTextViewPr>
    <p:cViewPr>
      <p:scale><a:sx n="1" d="1"/><a:sy n="1" d="1"/></p:scale>
      <p:origin x="0" y="0"/>
    </p:cViewPr>
  </p:notesTextViewPr>
  <p:gridSpacing cx="76200" cy="76200"/>
</p:viewPr>
```

#### `ppt/tableStyles.xml`

```xml
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:tblStyleLst xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>
```

#### `ppt/theme/theme1.xml`

```xml
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Office Theme">
  <a:themeElements>
    <a:clrScheme name="Office Theme">
      <a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1>
      <a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>
      <a:dk2><a:srgbClr val="44546A"/></a:dk2>
      <a:lt2><a:srgbClr val="E7E6E6"/></a:lt2>
      <a:accent1><a:srgbClr val="4472C4"/></a:accent1>
      <a:accent2><a:srgbClr val="ED7D31"/></a:accent2>
      <a:accent3><a:srgbClr val="A5A5A5"/></a:accent3>
      <a:accent4><a:srgbClr val="FFC000"/></a:accent4>
      <a:accent5><a:srgbClr val="5B9BD5"/></a:accent5>
      <a:accent6><a:srgbClr val="70AD47"/></a:accent6>
      <a:hlink><a:srgbClr val="0563C1"/></a:hlink>
      <a:folHlink><a:srgbClr val="954F72"/></a:folHlink>
    </a:clrScheme>
    <a:fontScheme name="Office Theme">
      <a:majorFont><a:latin typeface="Calibri Light"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont>
      <a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont>
    </a:fontScheme>
    <a:fmtScheme name="Office">
      <a:fillStyleLst>
        <a:solidFill><a:schemeClr val="phClr"/></a:solidFill>
        <a:gradFill rotWithShape="1">
          <a:gsLst>
            <a:gs pos="0">
              <a:schemeClr val="phClr">
                <a:lumMod val="110000"/>
                <a:satMod val="105000"/>
                <a:tint val="67000"/>
              </a:schemeClr>
            </a:gs>
            <a:gs pos="50000">
              <a:schemeClr val="phClr">
                <a:lumMod val="105000"/>
                <a:satMod val="103000"/>
                <a:tint val="73000"/>
              </a:schemeClr>
            </a:gs>
            <a:gs pos="100000">
              <a:schemeClr val="phClr">
                <a:lumMod val="105000"/>
                <a:satMod val="109000"/>
                <a:tint val="81000"/>
              </a:schemeClr>
            </a:gs>
          </a:gsLst>
          <a:lin ang="5400000" scaled="0"/>
        </a:gradFill>
        <a:gradFill rotWithShape="1">
          <a:gsLst>
            <a:gs pos="0">
              <a:schemeClr val="phClr">
                <a:satMod val="103000"/>
                <a:lumMod val="102000"/>
                <a:tint val="94000"/>
              </a:schemeClr>
            </a:gs>
            <a:gs pos="50000">
              <a:schemeClr val="phClr">
                <a:satMod val="110000"/>
                <a:lumMod val="100000"/>
                <a:shade val="100000"/>
              </a:schemeClr>
            </a:gs>
            <a:gs pos="100000">
              <a:schemeClr val="phClr">
                <a:lumMod val="99000"/>
                <a:satMod val="120000"/>
                <a:shade val="78000"/>
              </a:schemeClr>
            </a:gs>
          </a:gsLst>
          <a:lin ang="5400000" scaled="0"/>
        </a:gradFill>
      </a:fillStyleLst>
      <a:lnStyleLst>
        <a:ln w="6350" cap="flat" cmpd="sng" algn="ctr">
          <a:solidFill><a:schemeClr val="phClr"/></a:solidFill>
          <a:prstDash val="solid"/>
          <a:miter lim="800000"/>
        </a:ln>
        <a:ln w="12700" cap="flat" cmpd="sng" algn="ctr">
          <a:solidFill><a:schemeClr val="phClr"/></a:solidFill>
          <a:prstDash val="solid"/>
          <a:miter lim="800000"/>
        </a:ln>
        <a:ln w="19050" cap="flat" cmpd="sng" algn="ctr">
          <a:solidFill><a:schemeClr val="phClr"/></a:solidFill>
          <a:prstDash val="solid"/>
          <a:miter lim="800000"/>
        </a:ln>
      </a:lnStyleLst>
      <a:effectStyleLst>
        <a:effectStyle><a:effectLst/></a:effectStyle>
        <a:effectStyle><a:effectLst/></a:effectStyle>
        <a:effectStyle>
          <a:effectLst>
            <a:outerShdw blurRad="57150" dist="19050" dir="5400000" algn="ctr" rotWithShape="0">
              <a:srgbClr val="000000"><a:alpha val="63000"/></a:srgbClr>
            </a:outerShdw>
          </a:effectLst>
        </a:effectStyle>
      </a:effectStyleLst>
      <a:bgFillStyleLst>
        <a:solidFill><a:schemeClr val="phClr"/></a:solidFill>
        <a:solidFill>
          <a:schemeClr val="phClr"><a:tint val="95000"/><a:satMod val="170000"/></a:schemeClr>
        </a:solidFill>
        <a:gradFill rotWithShape="1">
          <a:gsLst>
            <a:gs pos="0">
              <a:schemeClr val="phClr">
                <a:tint val="93000"/>
                <a:satMod val="150000"/>
                <a:shade val="98000"/>
                <a:lumMod val="102000"/>
              </a:schemeClr>
            </a:gs>
            <a:gs pos="100000">
              <a:schemeClr val="phClr"><a:shade val="63000"/><a:satMod val="120000"/></a:schemeClr>
            </a:gs>
          </a:gsLst>
          <a:lin ang="5400000" scaled="0"/>
        </a:gradFill>
      </a:bgFillStyleLst>
    </a:fmtScheme>
  </a:themeElements>
  <a:objectDefaults/>
  <a:extraClrSchemeLst/>
</a:theme>
```

#### `ppt/slideMasters/slideMaster1.xml`

```xml
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr>
        <a:xfrm>
          <a:off x="0" y="0"/>
          <a:ext cx="0" cy="0"/>
          <a:chOff x="0" y="0"/>
          <a:chExt cx="0" cy="0"/>
        </a:xfrm>
      </p:grpSpPr>
      <p:sp>
        <p:nvSpPr>
          <p:cNvPr id="2" name="Title Placeholder 1"/>
          <p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr>
          <p:nvPr><p:ph type="title"/></p:nvPr>
        </p:nvSpPr>
        <p:spPr><a:xfrm><a:off x="838200" y="365125"/><a:ext cx="10515600" cy="1325563"/></a:xfrm></p:spPr>
        <p:txBody>
          <a:bodyPr vert="horz" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0" anchor="ctr">
            <a:normAutofit/>
          </a:bodyPr>
          <a:lstStyle/>
          <a:p><a:r><a:rPr lang="en-US"/><a:t>Click to edit Master title style</a:t></a:r></a:p>
        </p:txBody>
      </p:sp>
      <p:sp>
        <p:nvSpPr>
          <p:cNvPr id="3" name="Text Placeholder 2"/>
          <p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr>
          <p:nvPr><p:ph type="body" idx="1"/></p:nvPr>
        </p:nvSpPr>
        <p:spPr><a:xfrm><a:off x="838200" y="1825625"/><a:ext cx="10515600" cy="4351338"/></a:xfrm></p:spPr>
        <p:txBody>
          <a:bodyPr vert="horz" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0">
            <a:normAutofit/>
          </a:bodyPr>
          <a:lstStyle/>
          <a:p>
            <a:pPr lvl="0"/>
            <a:r><a:rPr lang="en-US"/><a:t>Click to edit Master text styles</a:t></a:r>
          </a:p>
        </p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
  <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
  <p:sldLayoutIdLst>
    <p:sldLayoutId id="2147483649" r:id="rId1"/>
    <p:sldLayoutId id="2147483650" r:id="rId2"/>
    <p:sldLayoutId id="2147483651" r:id="rId3"/>
  </p:sldLayoutIdLst>
  <p:txStyles>
    <p:titleStyle>
      <a:lvl1pPr algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1">
        <a:lnSpc><a:spcPct val="90000"/></a:lnSpc>
        <a:spcBef><a:spcPct val="0"/></a:spcBef>
        <a:buNone/>
        <a:defRPr sz="4400" kern="1200">
          <a:solidFill><a:schemeClr val="tx1"/></a:solidFill>
          <a:latin typeface="+mj-lt"/>
          <a:ea typeface="+mj-ea"/>
          <a:cs typeface="+mj-cs"/>
        </a:defRPr>
      </a:lvl1pPr>
    </p:titleStyle>
    <p:bodyStyle>
      <a:lvl1pPr marL="228600" indent="-228600" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1">
        <a:lnSpc><a:spcPct val="90000"/></a:lnSpc>
        <a:spcBef><a:spcPts val="1000"/></a:spcBef>
        <a:buFont typeface="Arial"/>
        <a:buChar char="&#8226;"/>
        <a:defRPr sz="2800" kern="1200">
          <a:solidFill><a:schemeClr val="tx1"/></a:solidFill>
          <a:latin typeface="+mn-lt"/>
          <a:ea typeface="+mn-ea"/>
          <a:cs typeface="+mn-cs"/>
        </a:defRPr>
      </a:lvl1pPr>
      <a:lvl2pPr marL="685800" indent="-228600" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1">
        <a:lnSpc><a:spcPct val="90000"/></a:lnSpc>
        <a:spcBef><a:spcPts val="1000"/></a:spcBef>
        <a:buFont typeface="Arial"/>
        <a:buChar char="&#8226;"/>
        <a:defRPr sz="2400" kern="1200">
          <a:solidFill><a:schemeClr val="tx1"/></a:solidFill>
          <a:latin typeface="+mn-lt"/>
          <a:ea typeface="+mn-ea"/>
          <a:cs typeface="+mn-cs"/>
        </a:defRPr>
      </a:lvl2pPr>
      <a:lvl3pPr marL="1143000" indent="-228600" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1">
        <a:lnSpc><a:spcPct val="90000"/></a:lnSpc>
        <a:spcBef><a:spcPts val="1000"/></a:spcBef>
        <a:buFont typeface="Arial"/>
        <a:buChar char="&#8226;"/>
        <a:defRPr sz="2000" kern="1200">
          <a:solidFill><a:schemeClr val="tx1"/></a:solidFill>
          <a:latin typeface="+mn-lt"/>
          <a:ea typeface="+mn-ea"/>
          <a:cs typeface="+mn-cs"/>
        </a:defRPr>
      </a:lvl3pPr>
      <a:lvl4pPr marL="1600200" indent="-228600" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1">
        <a:lnSpc><a:spcPct val="90000"/></a:lnSpc>
        <a:spcBef><a:spcPts val="1000"/></a:spcBef>
        <a:buFont typeface="Arial"/>
        <a:buChar char="&#8226;"/>
        <a:defRPr sz="1800" kern="1200">
          <a:solidFill><a:schemeClr val="tx1"/></a:solidFill>
          <a:latin typeface="+mn-lt"/>
          <a:ea typeface="+mn-ea"/>
          <a:cs typeface="+mn-cs"/>
        </a:defRPr>
      </a:lvl4pPr>
      <a:lvl5pPr marL="2057400" indent="-228600" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1">
        <a:lnSpc><a:spcPct val="90000"/></a:lnSpc>
        <a:spcBef><a:spcPts val="1000"/></a:spcBef>
        <a:buFont typeface="Arial"/>
        <a:buChar char="&#8226;"/>
        <a:defRPr sz="1800" kern="1200">
          <a:solidFill><a:schemeClr val="tx1"/></a:solidFill>
          <a:latin typeface="+mn-lt"/>
          <a:ea typeface="+mn-ea"/>
          <a:cs typeface="+mn-cs"/>
        </a:defRPr>
      </a:lvl5pPr>
    </p:bodyStyle>
    <p:otherStyle>
      <a:defPPr><a:defRPr lang="en-US"/></a:defPPr>
      <a:lvl1pPr marL="0" indent="0" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1">
        <a:buNone/>
        <a:defRPr sz="1800" kern="1200">
          <a:solidFill><a:schemeClr val="tx1"/></a:solidFill>
          <a:latin typeface="+mn-lt"/>
          <a:ea typeface="+mn-ea"/>
          <a:cs typeface="+mn-cs"/>
        </a:defRPr>
      </a:lvl1pPr>
    </p:otherStyle>
  </p:txStyles>
</p:sldMaster>
```

#### `ppt/slideMasters/_rels/slideMaster1.xml.rels`

```xml
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout2.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout3.xml"/>
  <Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>
</Relationships>
```

#### `ppt/slideLayouts/slideLayout1.xml`

```xml
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="title" preserve="1">
  <p:cSld name="Title Slide">
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr>
        <a:xfrm>
          <a:off x="0" y="0"/>
          <a:ext cx="0" cy="0"/>
          <a:chOff x="0" y="0"/>
          <a:chExt cx="0" cy="0"/>
        </a:xfrm>
      </p:grpSpPr>
      <p:sp>
        <p:nvSpPr>
          <p:cNvPr id="2" name="Title 1"/>
          <p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr>
          <p:nvPr><p:ph type="ctrTitle"/></p:nvPr>
        </p:nvSpPr>
        <p:spPr><a:xfrm><a:off x="1524000" y="1122363"/><a:ext cx="9144000" cy="2387600"/></a:xfrm></p:spPr>
        <p:txBody>
          <a:bodyPr anchor="b"/>
          <a:lstStyle><a:lvl1pPr algn="ctr"><a:defRPr sz="6000"/></a:lvl1pPr></a:lstStyle>
          <a:p><a:r><a:rPr lang="en-US"/><a:t>Click to edit Master title style</a:t></a:r></a:p>
        </p:txBody>
      </p:sp>
      <p:sp>
        <p:nvSpPr>
          <p:cNvPr id="3" name="Subtitle 2"/>
          <p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr>
          <p:nvPr><p:ph type="subTitle" idx="1"/></p:nvPr>
        </p:nvSpPr>
        <p:spPr><a:xfrm><a:off x="1524000" y="3602038"/><a:ext cx="9144000" cy="1655762"/></a:xfrm></p:spPr>
        <p:txBody>
          <a:bodyPr/>
          <a:lstStyle>
            <a:lvl1pPr marL="0" indent="0" algn="ctr"><a:buNone/><a:defRPr sz="2400"/></a:lvl1pPr>
          </a:lstStyle>
          <a:p><a:r><a:rPr lang="en-US"/><a:t>Click to edit Master subtitle style</a:t></a:r></a:p>
        </p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sldLayout>
```

#### `ppt/slideLayouts/slideLayout2.xml`

```xml
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="obj" preserve="1">
  <p:cSld name="Title and Content">
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr>
        <a:xfrm>
          <a:off x="0" y="0"/>
          <a:ext cx="0" cy="0"/>
          <a:chOff x="0" y="0"/>
          <a:chExt cx="0" cy="0"/>
        </a:xfrm>
      </p:grpSpPr>
      <p:sp>
        <p:nvSpPr>
          <p:cNvPr id="2" name="Title 1"/>
          <p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr>
          <p:nvPr><p:ph type="title"/></p:nvPr>
        </p:nvSpPr>
        <p:spPr></p:spPr>
        <p:txBody>
          <a:bodyPr/>
          <a:lstStyle/>
          <a:p><a:r><a:rPr lang="en-US"/><a:t>Click to edit Master title style</a:t></a:r></a:p>
        </p:txBody>
      </p:sp>
      <p:sp>
        <p:nvSpPr>
          <p:cNvPr id="3" name="Content Placeholder 2"/>
          <p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr>
          <p:nvPr><p:ph idx="1"/></p:nvPr>
        </p:nvSpPr>
        <p:spPr></p:spPr>
        <p:txBody>
          <a:bodyPr/>
          <a:lstStyle/>
          <a:p><a:r><a:rPr lang="en-US"/><a:t>Click to edit Master text styles</a:t></a:r></a:p>
        </p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sldLayout>
```

#### `ppt/slideLayouts/slideLayout3.xml`

```xml
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" preserve="1">
  <p:cSld name="Blank">
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr>
        <a:xfrm>
          <a:off x="0" y="0"/>
          <a:ext cx="0" cy="0"/>
          <a:chOff x="0" y="0"/>
          <a:chExt cx="0" cy="0"/>
        </a:xfrm>
      </p:grpSpPr>
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sldLayout>
```

#### `ppt/slideLayouts/_rels/slideLayout1.xml.rels`

```xml
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>
</Relationships>
```

#### `ppt/slides/slide1.xml`

```xml
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr>
        <a:xfrm>
          <a:off x="0" y="0"/>
          <a:ext cx="0" cy="0"/>
          <a:chOff x="0" y="0"/>
          <a:chExt cx="0" cy="0"/>
        </a:xfrm>
      </p:grpSpPr>
      <p:sp>
        <p:nvSpPr>
          <p:cNvPr id="2" name="shape 2"/>
          <p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr>
          <p:nvPr><p:ph type="title"/></p:nvPr>
        </p:nvSpPr>
        <p:spPr></p:spPr>
        <p:txBody>
          <a:bodyPr/>
          <a:lstStyle/>
          <a:p>
            <a:r><a:rPr lang="en-US" dirty="0"/><a:t>Hello PPTX</a:t></a:r>
            <a:endParaRPr lang="en-US" dirty="0"/>
          </a:p>
        </p:txBody>
      </p:sp>
      <p:sp>
        <p:nvSpPr>
          <p:cNvPr id="3" name="shape 3"/>
          <p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr>
          <p:nvPr><p:ph idx="1"/></p:nvPr>
        </p:nvSpPr>
        <p:spPr></p:spPr>
        <p:txBody>
          <a:bodyPr/>
          <a:lstStyle/>
          <a:p>
            <a:r><a:rPr lang="en-US" dirty="0"/><a:t>Body text</a:t></a:r>
            <a:endParaRPr lang="en-US" dirty="0"/>
          </a:p>
        </p:txBody>
      </p:sp>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="4" name="shape 4"/><p:cNvSpPr/><p:nvPr></p:nvPr></p:nvSpPr>
        <p:spPr>
          <a:xfrm><a:off x="1270000" y="4826000"/><a:ext cx="2540000" cy="1016000"/></a:xfrm>
          <a:prstGeom prst="rect"><a:avLst></a:avLst></a:prstGeom>
          <a:solidFill><a:schemeClr val="accent1"></a:schemeClr></a:solidFill>
          <a:ln w="12700"><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill></a:ln>
        </p:spPr>
        <p:txBody>
          <a:bodyPr wrap="square" rtlCol="0" anchor="ctr"><a:noAutofit/></a:bodyPr>
          <a:lstStyle/>
          <a:p>
            <a:pPr algn="ctr"/>
            <a:r>
              <a:rPr lang="en-US" sz="2000" dirty="0"><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill></a:rPr>
              <a:t>Shape</a:t>
            </a:r>
            <a:endParaRPr lang="en-US" dirty="0"/>
          </a:p>
        </p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sld>
```

#### `ppt/slides/_rels/slide1.xml.rels`

```xml
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout2.xml"/>
</Relationships>
```


#### Adding speaker notes (extra / changed parts)

Notes need a **notes master** (with its own theme2.xml) before any notes slide. `presentation.xml` gets `<p:notesMasterIdLst><p:notesMasterId r:id="rIdN"/></p:notesMasterIdLst>` right after `sldMasterIdLst`; `presentation.xml.rels` gets a `notesMaster` relationship; the slide's rels gets a `notesSlide` relationship; the notes slide's rels points back to both notesMaster and slide.

#### `ppt/notesMasters/notesMaster1.xml` (notes variant)

```xml
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:notesMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr>
        <a:xfrm>
          <a:off x="0" y="0"/>
          <a:ext cx="0" cy="0"/>
          <a:chOff x="0" y="0"/>
          <a:chExt cx="0" cy="0"/>
        </a:xfrm>
      </p:grpSpPr>
      <p:sp>
        <p:nvSpPr>
          <p:cNvPr id="2" name="Slide Image Placeholder 1"/>
          <p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr>
          <p:nvPr><p:ph type="sldImg" idx="2"/></p:nvPr>
        </p:nvSpPr>
        <p:spPr>
          <a:xfrm><a:off x="685800" y="1143000"/><a:ext cx="5486400" cy="3086100"/></a:xfrm>
          <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
          <a:noFill/>
          <a:ln w="12700"><a:solidFill><a:prstClr val="black"/></a:solidFill></a:ln>
        </p:spPr>
      </p:sp>
      <p:sp>
        <p:nvSpPr>
          <p:cNvPr id="3" name="Notes Placeholder 2"/>
          <p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr>
          <p:nvPr><p:ph type="body" sz="quarter" idx="3"/></p:nvPr>
        </p:nvSpPr>
        <p:spPr>
          <a:xfrm><a:off x="685800" y="4400550"/><a:ext cx="5486400" cy="3600450"/></a:xfrm>
          <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
        </p:spPr>
        <p:txBody>
          <a:bodyPr vert="horz" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0"/>
          <a:lstStyle/>
          <a:p>
            <a:pPr lvl="0"/>
            <a:r><a:rPr lang="en-US"/><a:t>Click to edit Master text styles</a:t></a:r>
          </a:p>
        </p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
  <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
  <p:notesStyle>
    <a:lvl1pPr marL="0" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1">
      <a:defRPr sz="1200" kern="1200">
        <a:solidFill><a:schemeClr val="tx1"/></a:solidFill>
        <a:latin typeface="+mn-lt"/>
        <a:ea typeface="+mn-ea"/>
        <a:cs typeface="+mn-cs"/>
      </a:defRPr>
    </a:lvl1pPr>
  </p:notesStyle>
</p:notesMaster>
```

#### `ppt/notesMasters/_rels/notesMaster1.xml.rels` (notes variant)

```xml
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme2.xml"/>
</Relationships>
```

#### `ppt/notesSlides/notesSlide1.xml` (notes variant)

```xml
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:notes xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr>
        <a:xfrm>
          <a:off x="0" y="0"/>
          <a:ext cx="0" cy="0"/>
          <a:chOff x="0" y="0"/>
          <a:chExt cx="0" cy="0"/>
        </a:xfrm>
      </p:grpSpPr>
      <p:sp>
        <p:nvSpPr>
          <p:cNvPr id="2" name="Slide Image Placeholder 1"/>
          <p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr>
          <p:nvPr><p:ph type="sldImg"/></p:nvPr>
        </p:nvSpPr>
        <p:spPr/>
      </p:sp>
      <p:sp>
        <p:nvSpPr>
          <p:cNvPr id="3" name="Notes Placeholder 2"/>
          <p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr>
          <p:nvPr><p:ph type="body" idx="1"/></p:nvPr>
        </p:nvSpPr>
        <p:spPr/>
        <p:txBody>
          <a:bodyPr/>
          <a:lstStyle/>
          <a:p><a:r><a:rPr lang="en-US"/><a:t>My notes</a:t></a:r></a:p>
        </p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:notes>
```

#### `ppt/notesSlides/_rels/notesSlide1.xml.rels` (notes variant)

```xml
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesMaster" Target="../notesMasters/notesMaster1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="../slides/slide1.xml"/>
</Relationships>
```

#### `ppt/slides/_rels/slide1.xml.rels` (notes variant)

```xml
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout2.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide" Target="../notesSlides/notesSlide1.xml"/>
</Relationships>
```

#### `[Content_Types].xml` (notes variant)

```xml
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  <Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>
  <Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
  <Override PartName="/ppt/slideLayouts/slideLayout2.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
  <Override PartName="/ppt/slideLayouts/slideLayout3.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
  <Override PartName="/ppt/slides/slide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>
  <Override PartName="/ppt/notesSlides/notesSlide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>
  <Override PartName="/ppt/notesMasters/notesMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesMaster+xml"/>
  <Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>
  <Override PartName="/ppt/theme/theme2.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>
  <Override PartName="/ppt/presProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presProps+xml"/>
  <Override PartName="/ppt/viewProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.viewProps+xml"/>
  <Override PartName="/ppt/tableStyles.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.tableStyles+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>
```


### 1.4 Shapes on a slide (`p:spTree` children)

Every shape-tree child gets a unique `cNvPr id`. Coordinates in EMU.

**Autoshape / text box (`p:sp`)**
```xml
<p:sp>
  <p:nvSpPr>
    <p:cNvPr id="4" name="Rounded Rectangle 3" descr="alt text"/>
    <p:cNvSpPr/>                       <!-- txBox="1" for a text box -->
    <p:nvPr/>
  </p:nvSpPr>
  <p:spPr>
    <a:xfrm rot="1200000" flipH="0" flipV="0">   <!-- 20 deg clockwise -->
      <a:off x="1270000" y="1270000"/><a:ext cx="3810000" cy="1524000"/>
    </a:xfrm>
    <a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 25000"/></a:avLst></a:prstGeom>
    <a:solidFill><a:schemeClr val="accent1"><a:lumMod val="75000"/></a:schemeClr></a:solidFill>
    <a:ln w="25400"><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:prstDash val="dash"/><a:round/></a:ln>
    <a:effectLst>
      <a:outerShdw blurRad="76200" dist="38100" dir="2700000" algn="tl" rotWithShape="0">
        <a:srgbClr val="000000"><a:alpha val="40000"/></a:srgbClr>
      </a:outerShdw>
    </a:effectLst>
  </p:spPr>
  <p:txBody>
    <a:bodyPr wrap="square" lIns="91440" tIns="45720" rIns="91440" bIns="45720" anchor="ctr" rtlCol="0">
      <a:normAutofit fontScale="92500" lnSpcReduction="10000"/>   <!-- or <a:noAutofit/> or <a:spAutoFit/> -->
    </a:bodyPr>
    <a:lstStyle/>
    <a:p>
      <a:pPr algn="ctr" lvl="0" marL="0" indent="0">
        <a:lnSpc><a:spcPct val="100000"/></a:lnSpc>
        <a:spcBef><a:spcPts val="600"/></a:spcBef><a:spcAft><a:spcPts val="0"/></a:spcAft>
        <a:buNone/>
      </a:pPr>
      <a:r>
        <a:rPr lang="en-US" sz="2400" b="1" i="0" u="sng" strike="noStrike" baseline="0" dirty="0">
          <a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill>
          <a:latin typeface="Arial"/>
        </a:rPr>
        <a:t>Hello</a:t>
      </a:r>
      <a:br><a:rPr lang="en-US"/></a:br>
      <a:endParaRPr lang="en-US" sz="2400"/>
    </a:p>
  </p:txBody>
</p:sp>
```

**Picture (`p:pic`)** - media part referenced by `r:embed` (relationship type `.../relationships/image`):
```xml
<p:pic>
  <p:nvPicPr><p:cNvPr id="5" name="Picture 4" descr="alt"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>
  <p:blipFill>
    <a:blip r:embed="rId2"/>
    <a:srcRect l="10000" t="0" r="10000" b="0"/>      <!-- crop, in 1/1000 % of the source image -->
    <a:stretch><a:fillRect/></a:stretch>
  </p:blipFill>
  <p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="3000000" cy="2000000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>
</p:pic>
```
Picture as shape fill: `<a:blipFill rotWithShape="1"><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></a:blipFill>` (or `<a:tile tx="0" ty="0" sx="100000" sy="100000" flip="none" algn="tl"/>`) as the fill child of `p:spPr`.

**Connector (`p:cxnSp`)** - straight/elbow/curved; `stCxn/endCxn` glue to shape id + connection site index; flipH/flipV encode direction; headEnd/tailEnd = arrows:
```xml
<p:cxnSp>
  <p:nvCxnSpPr><p:cNvPr id="7" name="Elbow Connector 6"/>
    <p:cNvCxnSpPr><a:stCxn id="4" idx="3"/><a:endCxn id="5" idx="1"/></p:cNvCxnSpPr><p:nvPr/></p:nvCxnSpPr>
  <p:spPr>
    <a:xfrm flipV="1"><a:off x="2000000" y="2000000"/><a:ext cx="1500000" cy="800000"/></a:xfrm>
    <a:prstGeom prst="bentConnector3"><a:avLst><a:gd name="adj1" fmla="val 50000"/></a:avLst></a:prstGeom>
    <a:ln w="19050"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:tailEnd type="triangle" w="med" len="med"/></a:ln>
  </p:spPr>
</p:cxnSp>
```
Connector presets: `line`, `straightConnector1`, `bentConnector2..5`, `curvedConnector2..5`. Connection sites for a rect: idx 0=top,1=left,2=bottom,3=right (order given by the preset's `cxnLst`; `preset-shape-eval.js` returns `sites[]` in that order).
Arrow ends: `none, triangle, stealth, diamond, oval, arrow`; sizes `w`/`len` = `sm|med|lg`.

**Group (`p:grpSp`)** - children are expressed in the group's *child coordinate space* (`chOff/chExt`); the group's own `off/ext` is where that space lands on the slide. Normally `chOff==off` and `chExt==ext` (identity). Resizing a group changes `ext` only (children scale implicitly):
```xml
<p:grpSp>
  <p:nvGrpSpPr><p:cNvPr id="10" name="Group 9"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
  <p:grpSpPr>
    <a:xfrm rot="0"><a:off x="1000000" y="1000000"/><a:ext cx="4000000" cy="2000000"/>
            <a:chOff x="1000000" y="1000000"/><a:chExt cx="4000000" cy="2000000"/></a:xfrm>
  </p:grpSpPr>
  <p:sp>...</p:sp> <p:pic>...</p:pic> <p:grpSp>...</p:grpSp>
</p:grpSp>
```
Child -> slide mapping: `X = off.x + (cx - chOff.x) * ext.cx / chExt.cx` (same for y), then rotate by group rot around group center. Flatten on import (or keep nested groups in your model - recommended for roundtrip).

**Table (`p:graphicFrame` + `a:tbl`)**
```xml
<p:graphicFrame>
  <p:nvGraphicFramePr><p:cNvPr id="6" name="Table 5"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>
  <p:xfrm><a:off x="1000000" y="2000000"/><a:ext cx="6000000" cy="1200000"/></p:xfrm>      <!-- NOTE: p:xfrm, not a:xfrm, in graphicFrame -->
  <a:graphic>
    <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table">
      <a:tbl>
        <a:tblPr firstRow="1" bandRow="1"><a:tableStyleId>{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}</a:tableStyleId></a:tblPr>
        <a:tblGrid><a:gridCol w="3000000"/><a:gridCol w="3000000"/></a:tblGrid>
        <a:tr h="400000">
          <a:tc>
            <a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US" b="1"/><a:t>Header</a:t></a:r></a:p></a:txBody>
            <a:tcPr marL="91440" marR="91440" marT="45720" marB="45720" anchor="ctr">
              <a:lnB w="12700"><a:solidFill><a:srgbClr val="000000"/></a:solidFill></a:lnB>
              <a:solidFill><a:srgbClr val="DDDDDD"/></a:solidFill>
            </a:tcPr>
          </a:tc>
          <a:tc gridSpan="1"><a:txBody>...</a:txBody><a:tcPr/></a:tc>
        </a:tr>
        <!-- merged cells: first cell gridSpan="2" (or rowSpan="2"), covered cells hMerge="1" (or vMerge="1") and still present -->
      </a:tbl>
    </a:graphicData>
  </a:graphic>
</p:graphicFrame>
```
`tableStyleId` {5C22544A-...} is "Medium Style 2 - Accent 1" - PowerPoint knows built-ins without them being in tableStyles.xml. If you want deterministic look, write explicit `tcPr` fills/borders per cell and omit style reliance (render your own style on import: map banding yourself).

**Chart (`p:graphicFrame` -> `c:chart`)** - frame on slide:
```xml
<p:graphicFrame>
  <p:nvGraphicFramePr><p:cNvPr id="8" name="Chart 7"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr>
  <p:xfrm><a:off x="1000000" y="1000000"/><a:ext cx="6000000" cy="3500000"/></p:xfrm>
  <a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart">
    <c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="rId3"/>
  </a:graphicData></a:graphic>
</p:graphicFrame>
```
slide rels: `<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart1.xml"/>`; content type: `application/vnd.openxmlformats-officedocument.drawingml.chart+xml`.
`ppt/charts/chart1.xml` (clustered column, 2 series; caches are enough for PowerPoint to render - the embedded workbook is only needed for "Edit Data"):
```xml
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <c:roundedCorners val="0"/>
  <c:chart>
    <c:autoTitleDeleted val="1"/>
    <c:plotArea>
      <c:layout/>
      <c:barChart>
        <c:barDir val="col"/>            <!-- col | bar -->
        <c:grouping val="clustered"/>    <!-- clustered | stacked | percentStacked -->
        <c:varyColors val="0"/>
        <c:ser>
          <c:idx val="0"/><c:order val="0"/>
          <c:tx><c:strRef><c:f>Sheet1!$B$1</c:f><c:strCache><c:ptCount val="1"/><c:pt idx="0"><c:v>Sales</c:v></c:pt></c:strCache></c:strRef></c:tx>
          <c:spPr><a:solidFill><a:srgbClr val="4472C4"/></a:solidFill></c:spPr>
          <c:invertIfNegative val="0"/>
          <c:cat><c:strRef><c:f>Sheet1!$A$2:$A$4</c:f><c:strCache><c:ptCount val="3"/><c:pt idx="0"><c:v>Q1</c:v></c:pt><c:pt idx="1"><c:v>Q2</c:v></c:pt><c:pt idx="2"><c:v>Q3</c:v></c:pt></c:strCache></c:strRef></c:cat>
          <c:val><c:numRef><c:f>Sheet1!$B$2:$B$4</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="3"/><c:pt idx="0"><c:v>4.3</c:v></c:pt><c:pt idx="1"><c:v>2.5</c:v></c:pt><c:pt idx="2"><c:v>3.5</c:v></c:pt></c:numCache></c:numRef></c:val>
        </c:ser>
        <c:gapWidth val="150"/><c:overlap val="0"/>
        <c:axId val="111111111"/><c:axId val="222222222"/>
      </c:barChart>
      <c:catAx><c:axId val="111111111"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="222222222"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>
      <c:valAx><c:axId val="222222222"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="l"/><c:majorGridlines/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="111111111"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>
    </c:plotArea>
    <c:legend><c:legendPos val="b"/><c:overlay val="0"/></c:legend>
    <c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/>
  </c:chart>
  <!-- optional, enables Edit Data: --> <c:externalData r:id="rId1"><c:autoUpdate val="0"/></c:externalData>
</c:chartSpace>
```
Other chart elements: `c:lineChart` (`c:marker`, `c:smooth`), `c:areaChart`, `c:pieChart` (`c:firstSliceAng`), `c:doughnutChart` (`c:holeSize`), `c:scatterChart` (`c:scatterStyle`, `c:xVal`/`c:yVal`), `c:radarChart` (`c:radarStyle`). Pie/doughnut have no axes. Per-point colors: `<c:dPt><c:idx val="1"/><c:spPr>..</c:spPr></c:dPt>`. Data labels: `<c:dLbls><c:showVal val="1"/>...`. To write the embedded workbook you need a second tiny zip (xlsx: `[Content_Types].xml`, `_rels/.rels`, `xl/workbook.xml`, `xl/_rels/workbook.xml.rels`, `xl/worksheets/sheet1.xml` with inline strings `t="inlineStr"`) - generate with the same JSZip, store as `ppt/embeddings/Microsoft_Excel_Sheet1.xlsx` (`Default Extension="xlsx" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"`), chart rels `Type=".../relationships/package" Target="../embeddings/Microsoft_Excel_Sheet1.xlsx"`. Skip the workbook in v1.

**Custom geometry (`a:custGeom`)** - freeform: path coordinate space `w,h` is scaled to the shape's ext:
```xml
<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/>
  <a:pathLst>
    <a:path w="100" h="100" fill="norm" stroke="1">
      <a:moveTo><a:pt x="0" y="100"/></a:moveTo>
      <a:lnTo><a:pt x="50" y="0"/></a:lnTo>
      <a:cubicBezTo><a:pt x="60" y="20"/><a:pt x="80" y="40"/><a:pt x="100" y="100"/></a:cubicBezTo>
      <a:quadBezTo><a:pt x="50" y="120"/><a:pt x="0" y="100"/></a:quadBezTo>
      <a:arcTo wR="10" hR="10" stAng="0" swAng="5400000"/>
      <a:close/>
    </a:path>
  </a:pathLst>
</a:custGeom>
```
Path attrs: `fill="none|norm|lighten|lightenLess|darken|darkenLess"`, `stroke="0|1"`, `extrusionOk`. SVG path -> custGeom: map `M,L,C,Q,Z` 1:1 (convert `A` to cubic Beziers or `arcTo`; PowerPoint's `arcTo` is defined by radii + start/sweep angle from the current point, so convert SVG endpoint arcs by approximating with cubics - simpler).

### 1.5 Placeholders and shape styles

A placeholder on a slide is a `p:sp` with `<p:nvPr><p:ph type="title|ctrTitle|subTitle|body|dt|ftr|sldNum|pic|chart|tbl|obj|media|clipArt|sldImg|hdr" idx="N" sz="half|quarter|full" orient="vert"/></p:nvPr>`. Its `spPr` is usually empty (inherits xfrm from layout->master). `idx` ties slide<->layout placeholders; `type` ties layout<->master placeholders. A `p:sp` may also carry `<p:style>` (lnRef/fillRef/effectRef/fontRef) pointing into theme fmtScheme index 1-3 - an *inherited* fill/line when spPr has none. Shapes inserted via PowerPoint UI almost always have:
```xml
<p:style>
  <a:lnRef idx="2"><a:schemeClr val="accent1"><a:shade val="50000"/></a:schemeClr></a:lnRef>
  <a:fillRef idx="1"><a:schemeClr val="accent1"/></a:fillRef>
  <a:effectRef idx="0"><a:schemeClr val="accent1"/></a:effectRef>
  <a:fontRef idx="minor"><a:schemeClr val="lt1"/></a:fontRef>
</p:style>
```
(`p:style` comes between `p:spPr` and `p:txBody`.) When importing, `fillRef idx=1` = solid phClr (the color inside fillRef), idx=2/3 gradients, `lnRef idx` -> theme `lnStyleLst[idx-1]` width. When exporting you can omit `p:style` and always write explicit fill/ln - simplest and robust.

### 1.6 Fills, lines, effects (DrawingML reference)

```xml
<a:noFill/>
<a:solidFill><a:srgbClr val="FF0000"><a:alpha val="50000"/></a:srgbClr></a:solidFill>
<a:solidFill><a:schemeClr val="accent2"><a:lumMod val="60000"/><a:lumOff val="40000"/></a:schemeClr></a:solidFill>
<a:solidFill><a:prstClr val="black"/></a:solidFill>   <!-- also sysClr val="windowText" lastClr="000000" -->

<!-- linear gradient: ang = direction in 60000ths deg (0 = left->right, 5400000 = top->bottom), pos in 1/1000 % -->
<a:gradFill rotWithShape="1"><a:gsLst>
  <a:gs pos="0"><a:srgbClr val="FF0000"/></a:gs><a:gs pos="100000"><a:srgbClr val="0000FF"/></a:gs>
</a:gsLst><a:lin ang="5400000" scaled="0"/></a:gradFill>
<!-- radial/path gradient -->
<a:gradFill><a:gsLst>..</a:gsLst><a:path path="circle"><a:fillToRect l="50000" t="50000" r="50000" b="50000"/></a:path></a:gradFill>   <!-- path = circle|rect|shape -->

<a:pattFill prst="ltDnDiag"><a:fgClr><a:srgbClr val="000000"/></a:fgClr><a:bgClr><a:srgbClr val="FFFFFF"/></a:bgClr></a:pattFill>
<!-- ~48 presets: pct5..pct90, horz, vert, ltHorz, ltVert, dkHorz, dkVert, ltUpDiag, ltDnDiag, dkUpDiag, dkDnDiag, wdUpDiag, wdDnDiag, dashHorz, dashVert, smCheck, lgCheck, smGrid, lgGrid, dotGrid, cross, diagCross, smConfetti, lgConfetti, zigZag, wave, weave, plaid, divot, trellis, sphere, shingle, solidDmnd, openDmnd, dotDmnd, horzBrick, diagBrick, narHorz, narVert, dnHorz, upHorz... -->
<a:blipFill dpi="0" rotWithShape="1"><a:blip r:embed="rId2"/><a:srcRect/><a:stretch><a:fillRect/></a:stretch></a:blipFill>
<a:grpFill/>   <!-- inherit group's fill -->
```
Line (`a:ln`): `w` EMU, `cap="flat|rnd|sq"`, `cmpd="sng|dbl|thickThin|thinThick|tri"`, `algn="ctr|in"`; dash presets `solid, dot, dash, lgDash, dashDot, lgDashDot, lgDashDotDot, sysDash, sysDot, sysDashDot, sysDashDotDot`; custom `<a:custDash><a:ds d="400000" sp="200000"/></a:custDash>` (units 1/1000 %). Join `<a:round/> <a:bevel/> <a:miter lim="800000"/>`. Arrowheads `<a:headEnd type="none|triangle|stealth|diamond|oval|arrow" w="sm|med|lg" len="sm|med|lg"/>` (head = start of path, tail = end).

Effects (inside `a:effectLst`, order: blur, fillOverlay, glow, innerShdw, outerShdw, prstShdw, reflection, softEdge):
```xml
<a:effectLst>
  <a:outerShdw blurRad="50800" dist="38100" dir="2700000" sx="100000" sy="100000" algn="tl" rotWithShape="0"><a:prstClr val="black"><a:alpha val="40000"/></a:prstClr></a:outerShdw>
  <a:innerShdw blurRad="63500" dist="50800" dir="13500000"><a:prstClr val="black"><a:alpha val="50000"/></a:prstClr></a:innerShdw>
  <a:glow rad="101600"><a:srgbClr val="4472C4"><a:alpha val="40000"/></a:srgbClr></a:glow>
  <a:reflection blurRad="6350" stA="52000" stPos="0" endA="300" endPos="35000" dir="5400000" sy="-100000" algn="bl" rotWithShape="0"/>
  <a:softEdge rad="63500"/>
</a:effectLst>
```
CSS mapping: outerShdw -> `filter: drop-shadow(dx dy blur color)` where `dx = dist*cos(dir)`, `dy = dist*sin(dir)` (dir clockwise from +x, in 60000ths deg), blur ~= blurRad (pt); glow -> `drop-shadow(0 0 rad color)`; reflection -> `-webkit-box-reflect` (Chromium/Safari only) or a flipped duplicate with mask-image gradient; softEdge -> `mask-image: radial-gradient`. Use SVG `filter` on shape SVGs for fidelity with `feGaussianBlur`.
3-D (`a:scene3d`, `a:sp3d`) - ignore, round-trip by preserving unknown XML (keep `raw` strings in the model for unsupported nodes).

### 1.7 Text body reference

- `a:bodyPr`: `wrap="square|none"`, `lIns/tIns/rIns/bIns` (EMU; defaults 91440/45720), `anchor="t|ctr|b|just|dist"`, `anchorCtr`, `vert="horz|vert|vert270|wordArtVert|eaVert|mongolianVert"`, `rot`, `numCol`, `spcCol`, autofit child. `normAutofit fontScale="62500" lnSpcReduction="20000"` = "shrink text on overflow" result *as last computed by PowerPoint*; you should recompute if you edit text (binary search on font scale until it fits) - when importing just apply fontScale to sizes.
- `a:pPr`: `algn="l|ctr|r|just|dist"`, `lvl` 0-8, `marL`, `indent` (negative = hanging), `rtl`, `defTabSz`, `eaLnBrk`...; children: `lnSpc` (`spcPct val=100000` or `spcPts`), `spcBef`, `spcAft`, bullets: `buClr`, `buSzPct`, `buFont typeface="Arial"`, `buNone`, `<a:buChar char="&#8226;"/>`, `<a:buAutoNum type="arabicPeriod" startAt="1"/>` (types: arabicPeriod, arabicParenR, alphaLcPeriod, alphaUcPeriod, romanLcPeriod, romanUcPeriod...), `buBlip`; `tabLst`.
- `a:rPr` attributes: `lang`, `sz` (1/100 pt), `b`, `i`, `u` (`sng,dbl,heavy,dotted,dash,wavy,...`), `strike` (`sngStrike|dblStrike|noStrike`), `baseline` (30000 super / -25000 sub), `cap="none|small|all"`, `spc` (letter spacing 1/100 pt), `kern`, `dirty`, `smtClean`; children: `a:ln`, fill (`solidFill/gradFill/...`), `effectLst`, `highlight`, `latin typeface="Calibri" pitchFamily panose`, `ea`, `cs`, `sym`, `hlinkClick r:id="rIdN" tooltip=""`. Theme-font references: `typeface="+mj-lt"` (heading latin), `+mn-lt` (body latin), `+mj-ea`, `+mn-ea`.
- Field: `<a:fld id="{GUID}" type="slidenum"><a:rPr/><a:t>1</a:t></a:fld>` (also `datetime1`).
- Hyperlink: slide rels `Type=".../relationships/hyperlink" Target="https://..." TargetMode="External"`; run `<a:hlinkClick r:id="rId9"/>`; internal slide jump: `<a:hlinkClick r:id="" action="ppaction://hlinksldjump"/>` with a rel of type `slide`.
- Text effects (WordArt) `prstTxWarp` - skip.

### 1.8 Preset geometry names (`prstGeom prst=`)

All 187 names present in ECMA-376 `presetShapeDefinitions.xml` (and therefore in `preset-shapes.js`):
```
accentBorderCallout1-3 accentCallout1-3 actionButton{BackPrevious,Beginning,Blank,Document,End,ForwardNext,Help,Home,Information,Movie,Return,Sound}
arc bentArrow bentConnector2-5 bentUpArrow bevel blockArc borderCallout1-3 bracePair bracketPair callout1-3 can chartPlus chartStar chartX
chevron chord circularArrow cloud cloudCallout corner cornerTabs cube curvedConnector2-5 curvedDownArrow curvedLeftArrow curvedRightArrow curvedUpArrow
decagon diagStripe diamond dodecagon donut doubleWave downArrow downArrowCallout ellipse ellipseRibbon ellipseRibbon2
flowChart{AlternateProcess,Collate,Connector,Decision,Delay,Display,Document,Extract,InputOutput,InternalStorage,MagneticDisk,MagneticDrum,MagneticTape,ManualInput,ManualOperation,Merge,Multidocument,OfflineStorage,OffpageConnector,OnlineStorage,Or,PredefinedProcess,Preparation,Process,PunchedCard,PunchedTape,Sort,SummingJunction,Terminator}
foldedCorner frame funnel gear6 gear9 halfFrame heart heptagon hexagon homePlate horizontalScroll irregularSeal1 irregularSeal2
leftArrow leftArrowCallout leftBrace leftBracket leftCircularArrow leftRightArrow leftRightArrowCallout leftRightCircularArrow leftRightRibbon leftRightUpArrow leftUpArrow
lightningBolt line lineInv mathDivide mathEqual mathMinus mathMultiply mathNotEqual mathPlus moon nonIsoscelesTrapezoid noSmoking notchedRightArrow octagon
parallelogram pentagon pie pieWedge plaque plaqueTabs plus quadArrow quadArrowCallout rect ribbon ribbon2 rightArrow rightArrowCallout rightBrace rightBracket
round1Rect round2DiagRect round2SameRect roundRect rtTriangle smileyFace snip1Rect snip2DiagRect snip2SameRect snipRoundRect squareTabs
star4 star5 star6 star7 star8 star10 star12 star16 star24 star32 straightConnector1 stripedRightArrow sun swooshArrow teardrop trapezoid triangle
upArrow upArrowCallout upDownArrow upDownArrowCallout uturnArrow verticalScroll wave wedgeEllipseCallout wedgeRectCallout wedgeRoundRectCallout
```
Notes: `pentagon` in the spec file is the regular pentagon; PowerPoint's UI "Pentagon" arrow-like shape is `homePlate`. `rect` is also used for text boxes. A text box = `rect` + `txBox="1"` + `noFill`. Adjust values are named `adj`, `adj1`..`adj8` with defaults in the `avLst` (e.g. roundRect `adj=16667` = 16.667 % of min(w,h)); write them only when changed.
Text warps (`prstTxWarp`: textArchUp, textWave1 ...) - not supported; render as plain.

### 1.9 Transitions (`p:transition`, between `clrMapOvr` and `timing`)

```xml
<p:transition spd="med" advClick="1" advTm="3000">   <!-- spd slow|med|fast; advTm auto-advance ms; advClick="0" to disable click -->
  <p:fade/>                                           <!-- <p:fade thruBlk="1"/> -->
  <!-- optional sound: <p:sndAc><p:stSnd><p:snd r:embed="rId5" name="x.wav"/></p:stSnd></p:sndAc> -->
</p:transition>
```
Classic (ECMA) children: `blinds dir="horz|vert"`, `checker dir`, `circle`, `comb dir`, `cover dir="l|u|r|d|lu|ru|ld|rd"`, `cut thruBlk`, `diamond`, `dissolve`, `fade`, `newsflash`, `plus`, `pull dir`, `push dir="l|u|r|d"`, `random`, `randomBar dir`, `split orient="horz|vert" dir="in|out"`, `strips dir`, `wedge`, `wheel spokes="4"`, `wipe dir`, `zoom dir="in|out"`. PowerPoint 2010+ transitions (vortex, ripple, glitter, honeycomb, flash, shred, switch, flip, gallery, cube, doors, box, ferris, conveyor, pan, reveal, wheelReverse, prism, fly, warp, window, flythrough, morph) are wrapped:
```xml
<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006">
  <mc:Choice xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" Requires="p14">
    <p:transition spd="slow" p14:dur="2000"><p14:vortex dir="r"/></p:transition>
  </mc:Choice>
  <mc:Fallback><p:transition spd="slow"><p:fade/></p:transition></mc:Fallback>
</mc:AlternateContent>
```
On import, parse both `p:transition` directly and inside `mc:Choice`; unknown p14 types -> map to nearest (fade). Duration: `p14:dur` ms. Implement subset in the model: `{type:'fade|push|wipe|split|cover|uncover(pull)|zoom|dissolve|none', dir, durationMs, advanceOnClick, advanceAfterMs}`.

### 1.10 Animations (`p:timing`) - basics

Structure: `tnLst > par(root, nodeType="tmRoot") > childTnLst > seq(mainSeq) > par per click step > par per "with/after" group > par per effect (presetClass entr|exit|emph|path, presetID, nodeType clickEffect|withEffect|afterEffect)`. Effect leaf = `p:set` (visibility) + `p:anim` / `p:animEffect` / `p:animScale` / `p:animRot` / `p:animClr` / `p:animMotion`. `bldLst` lists paragraph/shape build info.

Entrance **Fade** on shape id 4 on click (presetID 10, entr). **[recall]** - structure is the standard PowerPoint output; ids in `cTn` must be unique ints:
```xml
<p:timing>
  <p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst>
    <p:seq concurrent="1" nextAc="seek">
      <p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>
        <p:par><p:cTn id="3" fill="hold"><p:stCondLst><p:cond delay="indefinite"/></p:stCondLst><p:childTnLst>   <!-- one click step -->
          <p:par><p:cTn id="4" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>
            <p:par><p:cTn id="5" presetID="10" presetClass="entr" presetSubtype="0" fill="hold" grpId="0" nodeType="clickEffect">
              <p:stCondLst><p:cond delay="0"/></p:stCondLst>
              <p:childTnLst>
                <p:set><p:cBhvr><p:cTn id="6" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn>
                  <p:tgtEl><p:spTgt spid="4"/></p:tgtEl><p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr>
                  <p:to><p:strVal val="visible"/></p:to></p:set>
                <p:animEffect transition="in" filter="fade"><p:cBhvr><p:cTn id="7" dur="500"/><p:tgtEl><p:spTgt spid="4"/></p:tgtEl></p:cBhvr></p:animEffect>
              </p:childTnLst></p:cTn></p:par>
          </p:childTnLst></p:cTn></p:par>
        </p:childTnLst></p:cTn></p:par>
      </p:childTnLst></p:cTn>
      <p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst>
      <p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst>
    </p:seq>
  </p:childTnLst></p:cTn></p:par></p:tnLst>
  <p:bldLst><p:bldP spid="4" grpId="0" animBg="1"/></p:bldLst>
</p:timing>
```
Common presets (presetID / class / filter or anim): Appear 1 (only the `p:set`), Fade 10 (`animEffect filter="fade"`), Fly In 2 (subtype 4=from bottom,8=left,2=right,1=top; `p:anim calcmode="lin" valueType="num"` on `ppt_x`/`ppt_y` from `0-#ppt_w/2` or `1+#ppt_h/2` to `#ppt_x`/`#ppt_y`), Wipe 22 (`filter="wipe(left)"`), Zoom 53 / Grow&Turn 31 (`animScale`), Spin emphasis 8 (`animRot by="21600000"`), Exit = `presetClass="exit"` with `p:set to hidden` at the end and `animEffect transition="out"`. "With previous" = `nodeType="withEffect"` in the same inner par; "after previous" = `nodeType="afterEffect"` in a new inner `par` with `cond delay` = previous end. Model simplification: `{elId, effect:'fade|appear|fly|wipe|zoom|spin', cls:'entr|exit|emph', trigger:'click|with|after', durationMs, delayMs, dir}` and generate the XML via templates; on import parse `presetID`/`presetClass`/`nodeType`/`spTgt spid`/dur and drop the rest.

### 1.11 Comments

Legacy (works in all versions): `ppt/commentAuthors.xml` (rel from presentation.xml: `.../relationships/commentAuthors`, content type `application/vnd.openxmlformats-officedocument.presentationml.commentAuthors+xml`) and `ppt/comments/commentN.xml` (rel from the slide: `.../relationships/comments`, type `...presentationml.comments+xml`):
```xml
<p:cmAuthorLst xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cmAuthor id="0" name="Ann" initials="A" lastIdx="1" clrIdx="0"/></p:cmAuthorLst>
<p:cmLst xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cm authorId="0" dt="2026-12-09T10:00:00.000" idx="1"><p:pos x="10" y="10"/><p:text>Fix this</p:text></p:cm></p:cmLst>
```
Modern (365) uses `ppt/comments/modernComment_*.xml` (`p188:cmLst`) + `ppt/authors.xml`; PowerPoint 365 reads legacy and converts. Write legacy only.

### 1.12 Mapping PPTX <-> a JSON data model

Recommended model (units: pt, angles: degrees, colors: either `"#RRGGBB"` or `{scheme:'accent1', mods:{lumMod:.75, lumOff:0, alpha:1, tint, shade}}`):
```jsonc
{
  "version": 1,
  "meta": {"title": "", "author": "", "created": 0, "modified": 0},
  "size": {"w": 960, "h": 540},
  "theme": {"colors": {"dk1":"#000000","lt1":"#FFFFFF","dk2":"#44546A","lt2":"#E7E6E6","accent1":"#4472C4","accent2":"#ED7D31","accent3":"#A5A5A5","accent4":"#FFC000","accent5":"#5B9BD5","accent6":"#70AD47","hlink":"#0563C1","folHlink":"#954F72"},
            "fonts": {"major":"Calibri Light","minor":"Calibri"}},
  "masters": [{"id":"m1","bg":{"type":"solid","color":"#FFFFFF"},"elements":[],"textStyles":{"title":{},"body":{},"other":{}}}],
  "layouts": [{"id":"l1","masterId":"m1","name":"Title and Content","elements":[ /* placeholders with geometry */ ]}],
  "media": {"img_1": {"mime":"image/png","name":"a.png","dataUrl":"data:..."}},   // or Blob in IndexedDB
  "slides": [{
    "id":"s1","layoutId":"l1","hidden":false,"bg":null,
    "transition":{"type":"fade","dur":500,"onClick":true,"after":null},
    "notes":"plain text or paragraphs[]",
    "elements":[
      {"id":"e1","type":"shape|text|image|line|table|chart|group|video",
       "x":100,"y":100,"w":300,"h":120,"rot":0,"flipH":false,"flipV":false,"z":0,
       "placeholder":{"type":"title","idx":0},
       "geom":"roundRect","adj":{"adj":16667},"path":null,
       "fill":{"type":"solid","color":"#4472C4"},
       "line":{"color":"#FFFFFF","w":2,"dash":"solid","head":"none","tail":"none","join":"round"},
       "effects":{"shadow":{"blur":4,"dist":3,"dir":45,"color":"#00000066"}},
       "text":{"anchor":"ctr","insets":[7.2,3.6,7.2,3.6],"wrap":true,"autofit":"none|shrink|resize",
               "paras":[{"algn":"l","lvl":0,"marL":0,"indent":0,"lnSpc":1.0,"spcBef":0,"spcAft":0,"bullet":null,
                         "runs":[{"t":"Hello","sz":18,"b":true,"i":false,"u":false,"strike":false,"color":"#000","font":"Arial","baseline":0,"link":null}]}]},
       "children":[ /* for group */ ],
       "chart":{"kind":"bar","cats":[],"series":[{"name":"","vals":[],"color":""}],"opts":{}},
       "table":{"cols":[100,100],"rows":[{"h":28,"cells":[{"paras":[],"fill":null,"span":[1,1],"borders":{}}]}]},
       "raw": "<unsupported xml preserved verbatim>"}
    ],
    "animations":[{"el":"e1","cls":"entr","effect":"fade","trigger":"click","dur":500,"delay":0}]
  }]
}
```
Mapping rules:
- px/pt <-> EMU: `emu = round(pt * 12700)`.
- `rot`: `deg * 60000`; normalise to 0..360 (`rot` can be negative or > 360 in files).
- Keep a **sparse** model: only store explicitly-set properties; resolve inheritance at render time (placeholder text size from layout/master) so edits to the master propagate. On import keep `placeholder` link and omit xfrm when the slide's `spPr` omitted it.
- Unknown XML: store `raw` per element (string via `XMLSerializer`) and re-emit on export (needs the namespace declarations - serialize with all `xmlns:*` on root of the fragment; and any `r:id` references inside raw must be remapped).
- IDs: regenerate sequential `cNvPr id` per slide on export; keep a map for animation targets (`spid`) and connector `stCxn/endCxn`.
- Always regenerate rels/content-types from the model (don't preserve) except when round-tripping an imported file's untouched parts (charts, embedded workbooks, fonts, vendor extensions): keep original zip entries and just overwrite the ones you changed. This "patch the original zip" strategy gives the best fidelity: keep `origZip` in memory and on export clone it and replace only `ppt/slides/slideN.xml` etc.

---

## 2. Reading PPTX in the browser

### 2.1 JSZip + file input (works from file://)

```html
<script src="https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js"></script>   <!-- or vendor/jszip.min.js -->
<input type="file" id="open" accept=".pptx,.potx,application/vnd.openxmlformats-officedocument.presentationml.presentation">
<script>
document.getElementById('open').addEventListener('change', async e => {
  const file = e.target.files[0]; if (!file) return;
  const zip = await JSZip.loadAsync(await file.arrayBuffer());          // also accepts Blob/File directly
  const deck = await PptxReader.read(zip);
});
// drag & drop: stage.addEventListener('dragover', e => e.preventDefault()); stage.addEventListener('drop', e => { e.preventDefault(); const f=e.dataTransfer.files[0]; ... });
</script>
```
JSZip API used: `zip.file(path)` -> ZipObject or null; `.async('string'|'uint8array'|'base64'|'blob'|'arraybuffer')`; `zip.file(regex)` -> array; `zip.folder(name)`; `zip.files` map; `zip.generateAsync({type:'blob', compression:'DEFLATE'})`. `fetch()` of a local file is blocked on file:// - always use `<input type=file>` / drag-drop. Zip entry names are case-sensitive and use `/`. Large media: decode lazily (`async('blob')` -> `URL.createObjectURL`) instead of base64.

### 2.2 XML + relationship helpers

```js
const NS = { a:'http://schemas.openxmlformats.org/drawingml/2006/main', p:'http://schemas.openxmlformats.org/presentationml/2006/main',
             r:'http://schemas.openxmlformats.org/officeDocument/2006/relationships', c:'http://schemas.openxmlformats.org/drawingml/2006/chart' };
const parseXml = s => { const d = new DOMParser().parseFromString(s, 'application/xml');
  if (d.getElementsByTagName('parsererror').length) throw new Error('XML parse error'); return d; };
// Namespace-aware child lookups (avoid querySelector with prefixes - it does not do namespaces):
const kids = (el, ln) => [...el.children].filter(c => c.localName === ln);
const kid  = (el, ln) => [...el.children].find(c => c.localName === ln) || null;
const path = (el, ...lns) => lns.reduce((e, ln) => e && kid(e, ln), el);        // path(sp,'spPr','xfrm','off')
const attr = (el, n, d) => el && el.hasAttribute(n) ? el.getAttribute(n) : d;
const num  = (el, n, d) => el && el.hasAttribute(n) ? +el.getAttribute(n) : d;

async function readXml(zip, p) { const f = zip.file(p); return f ? parseXml(await f.async('string')) : null; }

// Resolve relationships of a part: returns Map rId -> {type, target(absolute zip path), external}
async function readRels(zip, partPath) {
  const dir = partPath.substring(0, partPath.lastIndexOf('/') + 1), name = partPath.substring(dir.length);
  const doc = await readXml(zip, `${dir}_rels/${name}.rels`); const m = new Map(); if (!doc) return m;
  for (const r of doc.documentElement.children) {
    const ext = r.getAttribute('TargetMode') === 'External', t = r.getAttribute('Target');
    m.set(r.getAttribute('Id'), { type: r.getAttribute('Type').split('/').pop(), external: ext, target: ext ? t : resolvePath(dir, t) });
  }
  return m;
}
function resolvePath(baseDir, rel) {                                         // handles ../ and absolute (/ppt/...)
  if (rel.startsWith('/')) return rel.slice(1);
  const parts = (baseDir + rel).split('/'), out = [];
  for (const s of parts) { if (s === '..') out.pop(); else if (s !== '.' && s !== '') out.push(s); }
  return out.join('/');
}
```

### 2.3 Read order

1. `ppt/presentation.xml` -> `sldSz` (cx,cy), `sldIdLst` (order + rIds), `defaultTextStyle`; rels -> slide part paths, master, theme.
2. For each slide: slide rels -> layout path (rel type `slideLayout`), `notesSlide`, images, charts, hyperlinks. Layout rels -> master. Master rels -> theme (the theme actually used by a slide is its master's).
3. Parse theme: `a:clrScheme` (dk1, lt1, dk2, lt2, accent1-6, hlink, folHlink; each is `srgbClr val` or `sysClr lastClr`), `a:fontScheme` (`majorFont/latin typeface`, `minorFont/latin`), `a:fmtScheme` (fill/line/effect style lists for `p:style` refs).
4. `clrMap` from master (`bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1..6 hlink folHlink`); a layout/slide may override via `p:clrMapOvr/a:overrideClrMapping` (same attrs) - else `a:masterClrMapping`.
5. Slide -> elements (`p:sp`, `p:pic`, `p:graphicFrame`, `p:grpSp`, `p:cxnSp`, plus `mc:AlternateContent` wrappers - descend into `mc:Choice` (or `mc:Fallback`) and process children normally).

### 2.4 Colour resolution (schemeClr -> clrMap -> theme -> modifiers)

```js
// 'schemeClr val' can be: bg1 tx1 bg2 tx2 accent1-6 hlink folHlink dk1 lt1 dk2 lt2 phClr
function resolveSchemeName(val, clrMap /* {bg1:'lt1',tx1:'dk1',...} */) { return clrMap[val] || val; }   // bg1 -> lt1 -> theme.lt1

function parseColor(el /* a:solidFill's child: srgbClr|schemeClr|sysClr|prstClr|hslClr|scrgbClr */, ctx /* {theme, clrMap, phClr} */) {
  let hex;
  switch (el.localName) {
    case 'srgbClr': hex = el.getAttribute('val'); break;
    case 'sysClr':  hex = el.getAttribute('lastClr') || ({windowText:'000000', window:'FFFFFF'})[el.getAttribute('val')]; break;
    case 'schemeClr': { const v = el.getAttribute('val');
      hex = v === 'phClr' ? ctx.phClr : ctx.theme.colors[resolveSchemeName(v, ctx.clrMap)]; break; }
    case 'prstClr': hex = PRST[el.getAttribute('val')] || '000000'; break;                       // small table: black white red ... or CSS names
    case 'scrgbClr': hex = [...'rgb'].map(k => Math.round(srgb(num(el, k) / 100000) * 255).toString(16).padStart(2, '0')).join(''); break; // linear->sRGB
    default: hex = '000000';
  }
  let rgb = hexToRgb(hex), alpha = 1;
  for (const m of el.children) {                                   // modifiers apply IN DOCUMENT ORDER
    const v = num(m, 'val', 0) / 100000;
    switch (m.localName) {
      case 'alpha': alpha = v; break;
      case 'lumMod': case 'lumOff': case 'satMod': case 'satOff': case 'hueMod': case 'hueOff': {
        let [h, s, l] = rgbToHsl(rgb);
        if (m.localName === 'lumMod') l *= v; else if (m.localName === 'lumOff') l += v;
        else if (m.localName === 'satMod') s *= v; else if (m.localName === 'satOff') s += v;
        else if (m.localName === 'hueMod') h = (h * v) % 360; else h = (h + num(m, 'val', 0) / 60000 + 360) % 360;
        rgb = hslToRgb([h, clamp01(s), clamp01(l)]); break; }
      case 'tint':  rgb = rgb.map(c => lin2srgb(lin(c) * v + (1 - v))); break;                      // v=0.4: 40% colour + 60% white, in linear light
      case 'shade': rgb = rgb.map(c => lin2srgb(lin(c) * v)); break;                                // v=0.5: darker, linear light
      case 'inv': rgb = rgb.map(c => 255 - c); break;
      case 'gray': { const g = Math.round(.299*rgb[0] + .587*rgb[1] + .114*rgb[2]); rgb = [g,g,g]; break; }
      case 'comp': /* hue complement */ { let [h,s,l] = rgbToHsl(rgb); rgb = hslToRgb([(h+180)%360, s, l]); break; }
    }
  }
  return { rgb, alpha, css: alpha < 1 ? `rgba(${rgb.map(Math.round)},${alpha})` : '#' + rgb.map(c => Math.round(c).toString(16).padStart(2,'0')).join('') };
}
const clamp01 = x => Math.min(1, Math.max(0, x));
const lin = c8 => { const c = c8/255; return c <= .04045 ? c/12.92 : Math.pow((c+.055)/1.055, 2.4); };     // 0..1 linear
const lin2srgb = l => 255 * (l <= .0031308 ? l*12.92 : 1.055*Math.pow(l, 1/2.4) - .055);
function rgbToHsl([r,g,b]) { r/=255; g/=255; b/=255; const mx=Math.max(r,g,b), mn=Math.min(r,g,b); let h=0,s=0,l=(mx+mn)/2;
  if (mx!==mn) { const d=mx-mn; s = l>.5 ? d/(2-mx-mn) : d/(mx+mn);
    h = mx===r ? (g-b)/d + (g<b?6:0) : mx===g ? (b-r)/d + 2 : (r-g)/d + 4; h*=60; } return [h,s,l]; }
function hslToRgb([h,s,l]) { h/=360; const f=(p,q,t)=>{ t=(t+1)%1; return t<1/6?p+(q-p)*6*t : t<.5?q : t<2/3?p+(q-p)*(2/3-t)*6 : p; };
  if (s===0) return [l*255,l*255,l*255]; const q = l<.5 ? l*(1+s) : l+s-l*s, p = 2*l-q; return [f(p,q,h+1/3)*255, f(p,q,h)*255, f(p,q,h-1/3)*255]; }
```
Pitfalls:
- `lumMod 75000` = multiply HSL luminance by 0.75 (darker); `lumMod 20000 + lumOff 80000` = "Lighter 80 %" swatch. Always apply mods in order.
- `tint`/`shade` per ECMA are specified in linear RGB; LibreOffice and PowerPoint produce slightly different results for tint with some inputs. The code above is the spec-faithful version; if visual diffs against PowerPoint exist, switch to naive sRGB-space mixing `c*v + 255*(1-v)` and compare. **[recall]**
- `phClr` = the colour supplied by the referencing `p:style` (`fillRef`'s child colour) - theme fmtScheme fill styles contain `<a:schemeClr val="phClr"/>`.
- `bg1/tx1/bg2/tx2` go through the clrMap of the **slide's effective map** (master `clrMap` unless overridden). Dark-theme layouts typically remap `bg1="dk1" tx1="lt1"`. Forgetting this yields black-on-black text.
- Charts have their own `c:clrMapOvr` and often use `schemeClr` with `lumMod`; chart style parts (`style1.xml`, `colors1.xml`) define default series colours (`accent1..6` cycling with `lumMod` variations when > 6 series).
- Gradient stops, line fills, text fills, shadows, glow colors all use the same colour parser.
- Duotone/recolor on images (`a:duotone`, `a:biLevel`, `a:lum bright= contrast=`) - ignore initially (or approximate `a:lum` with CSS `filter: brightness() contrast()`; `a:alphaModFix amt` -> `opacity`).

### 2.5 Inheritance: placeholder geometry & text styles (the #1 source of wrong imports)

Slide placeholder `p:sp` often has **no `a:xfrm`** and no font sizes. Lookup chain:
```
slide shape  --(ph idx / type)-->  layout placeholder  --(ph type)-->  master placeholder
```
Matching rules (from PowerPoint behaviour / LibreOffice oox import):
1. Match slide ph -> layout ph by `idx` if the slide ph has `idx` attr (default 0); otherwise by `type`. Fall back: first layout ph with same `type`; for `ctrTitle` match layout `ctrTitle`/`title`; `subTitle` -> `body` ... and if `type` absent it means `obj` (content).
2. Layout ph -> master ph by `type`, with equivalences: `ctrTitle -> title`, `subTitle -> body`, `obj/chart/tbl/pic/media/clipArt/dgm -> body`; `dt`, `ftr`, `sldNum` match their own types. (Master has one `title`, one `body`, `dt`, `ftr`, `sldNum`.)
3. Geometry = first `a:xfrm` found walking slide -> layout -> master. Also inherits `prstGeom`, fill, ln unless overridden (shape without spPr fill inherits the layout shape's fill).
4. `bodyPr` attributes (insets, anchor, wrap, autofit) merge field-wise slide > layout > master.
5. Text style cascade, from lowest to highest priority, for paragraph level `lvl` (0-8 -> `a:lvl{lvl+1}pPr`):
   - `presentation.xml/defaultTextStyle/lvlNpPr/defRPr`
   - master `p:txStyles`: ph type title/ctrTitle -> `titleStyle`; body/subTitle/obj(content)/others-with-body-semantic -> `bodyStyle`; everything else (text boxes, non-placeholder shapes, dt/ftr/sldNum) -> `otherStyle`. **Non-placeholder shapes and text boxes use `presentation.xml defaultTextStyle` (+ `otherStyle` for masters' own shapes)**, not bodyStyle.
   - master placeholder's own `txBody/lstStyle/lvlNpPr`
   - layout placeholder `lstStyle`
   - slide shape `lstStyle`
   - paragraph `a:pPr` attributes (+ its `defRPr` is ignored by PowerPoint for run formatting; use only for bullets, spacing)
   - run `a:rPr`
   - `p:style/fontRef` supplies default font + colour (`lt1` for filled autoshapes -> white text) *below* the explicit run props but above defaultTextStyle colour. Easy to miss: autoshape text colour comes from `fontRef`'s schemeClr (usually `lt1`) when the run has no `solidFill`.
6. Font names: `+mj-lt`/`+mn-lt` -> theme major/minor latin; `+mj-ea` etc. (East Asian fonts for CJK runs - choose by character class if you care).
7. Bullet inheritance: `buNone`, `buChar`, `buAutoNum` are inherited from the same lvl in the cascade; a paragraph in a body placeholder with `marL/indent` inherited gets hanging indent. A text box has no bullets by default.
8. `normAutofit fontScale`: multiply all run sizes (and sometimes `lnSpcReduction` subtract from line spacing percent) when rendering.
9. Slide number/date/footer placeholders live on the slide only when enabled; `a:fld type="slidenum"` renders the current number: handle `<a:fld>` as run-like node with `a:t` cached text, substitute at render time.
10. Master/layout **non-placeholder shapes** (logos, decorative bars) render on every slide behind slide shapes unless slide has `showMasterSp="0"` (also layouts: `showMasterSp="0"` hides master shapes on that layout). Draw order: slide background (slide `bg` > layout `bg` > master `bg`) -> master shapes -> layout shapes -> slide shapes.
11. Background: `p:bg/p:bgPr` (explicit fill) or `p:bg/p:bgRef idx="1001" + color` (theme `bgFillStyleLst[idx-1001]`).
12. Hidden slides: `<p:sld show="0">`.

```js
function findPlaceholder(shapes, ph) {          // shapes = list of {ph:{type,idx}, xfrm,...} on layout or master
  const idx = ph.idx ?? 0, type = ph.type || 'obj';
  return shapes.find(s => s.ph && ph.idxAttr != null && s.ph.idx === ph.idx)
      || shapes.find(s => s.ph && normType(s.ph.type) === normType(ph.type));
}
const normType = t => ({ctrTitle:'title', subTitle:'body', obj:'body', chart:'body', tbl:'body', pic:'body', media:'body', clipArt:'body', dgm:'body'})[t || 'obj'] || t;
```
Resolve to a **flat effective style** per paragraph/run at import time (so the renderer and editor don't need the cascade), but keep the model sparse for export - i.e. store both `rawProps` (what the file said) and compute `effective` in a renderer helper `resolveRun(slide, el, para, run)`.

Group transforms: a child's `xfrm` is in group child space -> apply `(x - chOff.x) * ext.cx/chExt.cx + off.x` recursively. Rotation of a group rotates children about the group centre; child's own rot adds. If you flatten groups: composite rotation = sum, but non-uniform scaling + rotated child gives skew - PowerPoint avoids it by recomputing. Keep groups as groups in the model for fidelity.

### 2.6 Reading shape contents - a compact reader skeleton

```js
function readXfrm(x /* a:xfrm or p:xfrm */) {
  if (!x) return null; const off = kid(x,'off'), ext = kid(x,'ext');
  return { x: num(off,'x',0)/12700, y: num(off,'y',0)/12700, w: num(ext,'cx',0)/12700, h: num(ext,'cy',0)/12700,
           rot: num(x,'rot',0)/60000, flipH: attr(x,'flipH')==='1', flipV: attr(x,'flipV')==='1',
           chOff: kid(x,'chOff') && {x:num(kid(x,'chOff'),'x',0)/12700, y:num(kid(x,'chOff'),'y',0)/12700},
           chExt: kid(x,'chExt') && {w:num(kid(x,'chExt'),'cx',0)/12700, h:num(kid(x,'chExt'),'cy',0)/12700} };
}
function readShapeTree(spTree, ctx) {
  const out = [];
  for (const n of spTree.children) switch (n.localName) {
    case 'sp':  out.push(readSp(n, ctx)); break;
    case 'pic': out.push(readPic(n, ctx)); break;
    case 'cxnSp': out.push(readCxn(n, ctx)); break;
    case 'graphicFrame': out.push(readFrame(n, ctx)); break;               // a:graphicData uri decides: table | chart | diagram (SmartArt: use fallback drawing ppt/drawings/drawingN.xml via dsp, or skip)
    case 'grpSp': { const g = { type:'group', ...readXfrm(path(n,'grpSpPr','xfrm')), children: readShapeTree(n, ctx) }; out.push(g); break; }
    case 'AlternateContent': { const ch = kid(n,'Choice') || kid(n,'Fallback'); if (ch) out.push(...readShapeTree(ch, ctx)); break; }   // mc: wrapper
  }
  return out;
}
```
Read fills: iterate `spPr` children: `noFill|solidFill|gradFill|blipFill|pattFill|grpFill`. Gradient `gsLst/gs@pos` (1/1000 %), `lin@ang` (60000ths deg, clockwise from +x), `path path="circle|rect|shape"` with `fillToRect`. Images: `blip@r:embed` -> rel -> `ppt/media/*` -> blob URL. SVG images in modern files have both a PNG blip and `a:extLst/a:ext/asvg:svgBlip r:embed` - prefer the PNG (or SVG when available). EMF/WMF images cannot be shown by browsers - show placeholder (or use the cached PNG fallback if present).

Table cell borders come from `a:tcPr/a:lnL|lnR|lnT|lnB`, fill from `tcPr` fill, else from tableStyleId (look up `ppt/tableStyles.xml`; built-in style GUIDs need your own approximations: Medium Style 2 Accent 1 = header bg accent1 + white bold text, band rows tint of accent1 `tint 40000`/`20000`, white 1pt borders).

SmartArt (`dgm`) and OLE objects: PowerPoint stores a fallback drawing (`dsp:drawing` in `ppt/diagrams/drawingN.xml`, shapes in the same `a:` vocabulary) - you can parse it with the same shape reader; otherwise render a labelled placeholder.

### 2.7 Common pitfalls checklist

- `a:off`/`a:ext` of a rotated shape describe the *unrotated* box; the visual AABB must be computed by rotating corners.
- `flipH` on text: PowerPoint does not mirror text on flipped shapes (it keeps text upright for flipH; flipV rotates text 180deg). Apply flip to the geometry only, not the text div (use SVG `scale(-1,1)` for the path layer and keep text un-flipped). `rot` between 90-270 on text: PowerPoint keeps text rotating with the shape (it does not auto-flip), except `upright="1"` bodyPr attribute.
- Text: `a:br` = line break within a paragraph; empty paragraphs still take height (from `endParaRPr` size); `spcBef` of the first paragraph is ignored by PowerPoint in a text frame (applies from the 2nd). Line spacing `spcPct 90000` on titles is common: CSS `line-height: 0.9` of font size is the closest (PowerPoint measures against font's natural line height ~1.2x, so `line-height = pct * 1.2` roughly for Calibri - tune by font).
- Autofit shrink: if `normAutofit` has `fontScale`, apply it. If missing but text overflows, PowerPoint recalculates on open/edit; you may need your own fit algorithm.
- Fonts: Calibri/Cambria/Segoe aren't on Mac/Linux browsers. Provide fallback chains in CSS (`Calibri, Carlito, "Segoe UI", Arial, sans-serif`); Carlito is metric-compatible with Calibri, Liberation Sans with Arial. Text-width differences cause re-wrapping - the dominant fidelity issue. Consider bundling Google Fonts (Carlito, Open Sans...) via a `<link>` when online.
- `a:t` text may include `_x000D_`-style escapes (Excel only); vertical tab `\v` -> line break.
- Zip bombs / huge media: cap sizes; `JSZip.loadAsync(file, {checkCRC32:false})` is default.
- Missing parts: tolerate absent notes/theme/layout (default to white bg, Calibri, black).
- Slide size comes from `sldSz`; 4:3 vs 16:9 vs custom - keep `size` in model and scale stage by it.
- `mc:AlternateContent` also wraps p14/a14 features (e.g. `a14:imgProps`, `p14:section`) - choose Fallback when you don't understand Choice's `Requires`.
- Sections (`p14:sectionLst` in `presentation.xml/extLst`) - lists slide ids per named section; surface as grouped thumbnails if desired.
- Case/emptiness: `<a:solidFill/>` with no child = ignore; `<a:ln>` with only `w` = inherits colour from `p:style/lnRef`.

---

## 3. Rendering and editing engine

### 3.1 Render approaches compared

| | DOM + CSS transform | SVG (whole slide) | Canvas 2D |
|---|---|---|---|
| Text editing | Native contenteditable, IME, spellcheck, selection, a11y: **best** | `foreignObject` needed for rich text (Safari bugs); editing inside foreignObject is awkward | Must implement text layout, caret, IME yourself (Google Slides route): huge |
| Shapes | Inline `<svg>` per shape (path d from preset evaluator) | Native | `Path2D(svgPathString)` works |
| Hit-testing / selection | DOM events, `elementFromPoint` | DOM events | Own geometry hit-testing |
| Transforms (rotate) | CSS `transform: rotate()` trivial | `transform` attr | manual |
| Perf >200 elements | OK (<500 fine); thumbnails: many scaled DOM copies are heavy -> render thumbnails lazily / as `<canvas>` or reuse | OK | Fast |
| Export to image/PDF | print CSS good (vector); PNG via SVG foreignObject / html-to-image | direct SVG serialisation | direct |
| Fidelity to PowerPoint text wrapping | Browser text layout (differs slightly) | same | own layout can match better but hard |

Recommendation: DOM for the editor stage and presentation mode; inline SVG for shape geometry and charts; a lazy "thumbnail" renderer that reuses the same DOM-builder at `scale(0.15)` in a `contain: strict; content-visibility:auto` container, re-rendered only for dirty slides (debounced via `requestIdleCallback`).

### 3.2 Stage structure and scaling to fit

```html
<div id="viewport"><div id="stage" style="width:960px;height:540px;transform-origin:0 0;position:relative;overflow:hidden;background:#fff"> ...elements... </div></div>
```
```js
const SLIDE_W = 960, SLIDE_H = 540;
function fit(viewport, stage, margin = 24) {
  const r = viewport.getBoundingClientRect();
  const s = Math.min((r.width - margin*2) / SLIDE_W, (r.height - margin*2) / SLIDE_H);
  stage.style.transform = `translate(${(r.width - SLIDE_W*s)/2}px, ${(r.height - SLIDE_H*s)/2}px) scale(${s})`;
  stage.dataset.scale = s;  return s;
}
new ResizeObserver(() => fit(viewport, stage)).observe(viewport);
// pointer -> slide coordinates (use getBoundingClientRect of stage, which includes the transform)
function toSlide(ev) { const b = stage.getBoundingClientRect(), s = b.width / SLIDE_W; return { x: (ev.clientX - b.left)/s, y: (ev.clientY - b.top)/s }; }
```
Pitfalls: (a) fonts render at fractional sizes under scale - fine; Chrome may blur text if `will-change: transform` is set - avoid; (b) `zoom` CSS differs from transform for layout/events - use transform; (c) selection handles should stay constant screen size: put them in an overlay layer **outside** the scaled stage, positioned in screen px computed from model coords * scale (or counter-scale `1/s`); (d) borders: use `vector-effect: non-scaling-stroke` for SVG only when you want constant screen-width strokes (PowerPoint lines scale with zoom - so don't); (e) `contenteditable` inside a transformed ancestor works (caret/selection are transformed correctly) but IME popups may be mis-positioned in Safari; (f) use `backface-visibility`/`transform: translateZ(0)` sparingly.

### 3.3 Element DOM builder

```js
function renderElement(el, ctx) {
  const d = document.createElement('div');
  d.className = 'el'; d.dataset.id = el.id;
  Object.assign(d.style, { position:'absolute', left: el.x+'px', top: el.y+'px', width: el.w+'px', height: el.h+'px',
    transform: el.rot ? `rotate(${el.rot}deg)` : '', transformOrigin: '50% 50%' });
  if (el.type === 'shape' || el.type === 'text') {
    const geom = PresetGeom.path(el.geom || 'rect', el.w, el.h, el.adj);
    const svg = `<svg class="geom" width="${el.w}" height="${el.h}" viewBox="0 0 ${el.w} ${el.h}" style="position:absolute;left:0;top:0;overflow:visible;${el.flipH||el.flipV?`transform:scale(${el.flipH?-1:1},${el.flipV?-1:1})`:''}">` +
      defsForFill(el) + geom.paths.map(p => `<path d="${p.d}" fill="${p.fill==='none'?'none':fillRef(el)}" stroke="${p.stroke?strokeColor(el):'none'}" stroke-width="${el.line?.w ?? 0}" ${dash(el)} stroke-linejoin="round"/>`).join('') + '</svg>';
    d.insertAdjacentHTML('afterbegin', svg);
    const tr = geom.rect, t = document.createElement('div');           // text rect from the preset (il,it,ir,ib), e.g. ellipse text area is inset
    t.className = 'txt';
    Object.assign(t.style, { position:'absolute', left: tr.l+'px', top: tr.t+'px', width:(tr.r-tr.l)+'px', height:(tr.b-tr.t)+'px',
      display:'flex', flexDirection:'column', justifyContent: {t:'flex-start',ctr:'center',b:'flex-end'}[el.text?.anchor||'t'],
      boxSizing:'border-box', padding: (el.text?.insets||[7.2,3.6,7.2,3.6]).map(v=>v+'px').join(' '), overflow:'visible', wordBreak:'break-word' });
    t.innerHTML = textToHtml(el.text);                                   // paragraphs -> <div class=p style=...><span style=...>
    d.appendChild(t);
  } else if (el.type === 'image') { /* <img> with object-fit via crop: wrapper overflow:hidden + inner img positioned/scaled by srcRect */ }
  else if (el.type === 'table') { /* <table> with table-layout:fixed, colgroup widths in px */ }
  else if (el.type === 'chart') { d.innerHTML = renderChartSvg(el.chart, el.w, el.h); }
  else if (el.type === 'group') { el.children.forEach(c => d.appendChild(renderElement(c, ctx))); /* child coords are relative to group box scaled by (ext/chExt) - wrap in inner div with transform */ }
  return d;
}
```
Fill mapping to SVG: solid -> color (+`fill-opacity` from alpha); gradient -> `<linearGradient gradientUnits="objectBoundingBox" x1 y1 x2 y2>` computed from `ang` (for angle a deg clockwise from +x: `x1=.5-.5cos(a)`, `y1=.5-.5sin(a)`, `x2=.5+.5cos(a)`, `y2=.5+.5sin(a)` for `scaled=0` non-square approximations) or `<radialGradient>`; pattern -> `<pattern>` with a tiny tile drawn from the preset name (implement 10-12 common ones); picture -> `<pattern patternUnits="objectBoundingBox"><image preserveAspectRatio="none"/></pattern>` (stretch) - for crop use `viewBox` tricks. Shadow -> SVG `<filter>` with `feDropShadow`. Line dash presets -> `stroke-dasharray` in multiples of line width: `dash: 4w 3w`, `dot: 1w 3w`... (PowerPoint: sysDot = 1:1, sysDash = 3:1, dash = 4:3, dashDot = 4:3:1:3, lgDash = 8:3, lgDashDot = 8:3:1:3). Arrowheads -> `<marker>` or draw triangles manually at the path ends (marker `orient="auto-start-reverse"`).

Text -> HTML: each paragraph = `div` with `margin`s from spcBef/spcAft (pt->px 1:1), `line-height` from `lnSpc` (`spcPct` -> `pct*1.2` heuristic ~ or unitless pct if you set `line-height:normal` basis), bullets via `::before` or explicit `<span class="bu">` with `position:absolute; left: marL+indent` and `padding-left: marL` / `text-indent: indent` (indent negative = hanging). Run -> `span` with `font-size: sz pt` (=px at scale 1: **1pt = 1px in our model**, so `font-size: 18px`), `font-weight`, `font-style`, `text-decoration: underline line-through` (combine in one declaration), `vertical-align: super/sub` with `font-size: .65em` (baseline 30000 -> superscript), `letter-spacing: spc/100 px`, `text-transform: uppercase` for `cap="all"`, `font-variant: small-caps`. Autofit shrink: set `font-size` scaled by `fontScale`; implement own fit by looping: `while (t.scrollHeight > t.clientHeight && scale > .25) scale -= .025`.

### 3.4 Preset shapes as SVG paths

Primary approach: **evaluate the ECMA preset definitions** (`preset-shapes.js` + `preset-shape-eval.js`). API:
```js
const g = PresetGeom.path('star5', 200, 120, { adj: 19098 /*...*/ });   // overrides are keyed by avLst names: adj, adj1, hf, vf...
g.d            // concatenated SVG path data (all subpaths)
g.paths        // [{d, fill:'norm|none|lighten|lightenLess|darken|darkenLess', stroke:bool}] (render each with its own fill/stroke; 'darken' = fill-opacity .6-.8 black overlay in PowerPoint; approximated)
g.rect         // {l,t,r,b} text rectangle in shape coordinates
g.handles      // adjust-handle positions [{kind:'xy'|'polar', refX/refY|refAng/refR (adj names), minX,maxX,..., x, y}]  -> drag handles
g.sites        // connection sites [{ang,x,y}]
g.defaults     // {adj: 16667, ...} evaluated default values
PresetGeom.toSvg('cloud', 200, 120, null, '#9cf', '#036', 1.5)   // quick standalone <svg> string
```
How it works (so the team can maintain it):
- Each shape: `avLst` (adjust defaults: `<gd name="adj" fmla="val 16667"/>`), `gdLst` (guide formulas evaluated in order), `pathLst`.
- Built-in guides available to formulas: `l t r b w h hc vc wd2 hd2 wd3 wd4 wd5 wd6 wd8 wd10 wd12 wd16 wd32 hd2..hd32 ss ls ssd2..ssd32 cd2 cd4 cd8 3cd4 3cd8 5cd8 7cd8` (`ss`=min(w,h), `ls`=max(w,h), cd2 = 10800000 = 180 deg, etc.).
- Formula ops: `val x`, `*/ x y z` = x*y/z, `+- x y z` = x+y-z, `+/ x y z` = (x+y)/z, `?: x y z` = x>0 ? y : z, `abs`, `sqrt`, `min`, `max`, `pin lo x hi` (clamp), `mod x y z` = sqrt(x^2+y^2+z^2), `sin x ang` = x*sin(ang), `cos`, `tan`, `at2 x y` = atan2(y,x) in 60000ths deg, `cat2 x y z` = x*cos(atan2(z,y)), `sat2 x y z` = x*sin(atan2(z,y)). Arguments are guide names or integer literals.
- Path commands: `moveTo`, `lnTo`, `arcTo wR hR stAng swAng` (angles are *visual* angles; the evaluator converts to parametric angles with `atan2(wR*sin a, hR*cos a)`, and splits sweeps into <=90 degree SVG `A` segments to avoid large-arc ambiguity), `cubicBezTo`, `quadBezTo`, `close`. A `path` element may have its own `w`/`h` coordinate space (scale factor `shapeW / path.w`). `fill` and `stroke` per path (e.g. 3D-ish shapes: `cube`, `can`, `bevel` use `darken`/`lighten` sub-paths with `stroke="false"`).

Core of the evaluator (full code in `preset-shape-eval.js`, it is ~170 lines):
```js
function evalFmla(fmla, g) {
  const p = fmla.trim().split(/\s+/), op = p[0], v = s => s === undefined ? 0 : (s in g ? g[s] : +s);
  const x = v(p[1]), y = v(p[2]), z = v(p[3]);
  switch (op) {
    case 'val': return x;            case '*/': return z ? x*y/z : 0;     case '+-': return x + y - z;       case '+/': return z ? (x+y)/z : 0;
    case '?:': return x > 0 ? y : z; case 'abs': return Math.abs(x);       case 'max': return Math.max(x,y);  case 'min': return Math.min(x,y);
    case 'mod': return Math.hypot(x,y,z); case 'pin': return y < x ? x : y > z ? z : y; case 'sqrt': return Math.sqrt(x);
    case 'sin': return x*Math.sin(y/60000*Math.PI/180); case 'cos': return x*Math.cos(y/60000*Math.PI/180); case 'tan': return x*Math.tan(y/60000*Math.PI/180);
    case 'at2': return Math.atan2(y,x)*180/Math.PI*60000;
    case 'cat2': return x*Math.cos(Math.atan2(z,y));   case 'sat2': return x*Math.sin(Math.atan2(z,y));
  } return 0;
}
```
Adjust-handle dragging (for roundRect `adj`): `ahXY gdRefX="adj" minX=0 maxX=50000` + `pos x="x1" y="t"` means: handle sits at (x1,t); dragging horizontally sets `adj = clamp(minX, (mouseLocalX / ss) * 100000, maxX)` - the exact inverse depends on the guide formula for the handle position, so implement the inverse by *numeric inversion* (evaluate `pos.x` for adj and adj+1, solve linear since all handle formulas are monotone/affine in the adj they control): `adj' = adj + (targetX - posX(adj)) / ((posX(adj+d) - posX(adj)) / d)`, clamp to min/max (min/max can be numbers or guide names). Polar handles (`ahPolar`) similarly with angle/radius.

Verified shapes (rendered with the evaluator): rect, roundRect, ellipse, triangle, rtTriangle, diamond, pentagon, hexagon, octagon, star4/5/6/24, left/up/down/leftRight/bent arrows, wedgeEllipseCallout, cloudCallout, heart, cloud, lightningBolt, moon, plus, mathPlus, donut, noSmoking, blockArc, flowChartDecision, leftBrace, rightBracket, ribbon2, wave, arc, pie, foldedCorner, gear6, teardrop, curvedRightArrow, circularArrow, uturnArrow. All 187 compute without NaN.

### 3.5 Closed-form path formulas for the common shapes (exact, extracted from the ECMA definitions)

The request was for per-shape path formulas parametrised by w,h and adjust values. Hand-deriving them from memory is error-prone (cloud = 11 arcs, sun, smileyFace, braces, banners ...), so **Appendix B lists the exact guide formulas + path commands for ~55 of the most common shapes, auto-extracted from the ECMA-376 file** (rect, roundRect, ellipse, triangle, rtTriangle, diamond, parallelogram, trapezoid, pentagon, hexagon, octagon, star4/5/6/8, right/left/up/down/leftRight/bent arrows, chevron, homePlate, wedgeRectCallout, wedgeEllipseCallout, cloudCallout, heart, cloud, lightningBolt, moon, sun, smileyFace, plus, mathPlus, donut, noSmoking, blockArc, flowchart shapes, braces/brackets, ribbon2, wave, arc, pie, can, cube, foldedCorner). Appendix B notation: `adj: name=default` (1/100000 units unless an angle), `guides:` evaluated top to bottom, `path:` commands separated by `|` (`M x y`, `L x y`, `A wR hR stAng swAng`, `C x1 y1 x2 y2 x3 y3`, `Q`, `Z`); every token is a built-in guide, a guide name, or a literal. The evaluator in `preset-shape-eval.js` executes exactly this; to reimplement by hand, port the table.

Quick closed forms worth knowing (with `ss = min(w,h)`, adjust defaults in parentheses; checked against the evaluator output):
- `roundRect` (16667): `r = ss * min(adj,50000)/100000`; text inset `r*0.29289`.
- `octagon` (29289): `x = ss*adj/100000`; vertices `(0,x) (x,0) (w-x,0) (w,x) (w,h-x) (w-x,h) (x,h) (0,h-x)`.
- `plus` (25000): `x = ss*adj/100000`; 12-vertex cross.
- `parallelogram` (25000): `x = ss*adj/100000`; `(0,h) (x,0) (w,0) (w-x,h)`. `trapezoid` (25000): `x = ss*adj/100000`; `(0,h) (x,0) (w-x,0) (w,h)`.
- `rightArrow` (adj1 50000 = shaft thickness % of h, adj2 50000 = head length % of ss): `dx = ss*adj2/100000; x1 = w-dx; dy = h*adj1/200000`; points `(0,vc-dy) (x1,vc-dy) (x1,0) (w,vc) (x1,h) (x1,vc+dy) (0,vc+dy)`.
- `chevron` (50000): `x = ss*adj/100000`; `(0,0) (w-x,0) (w,vc) (w-x,h) (0,h) (x,vc)`. `homePlate` (50000): `(0,0) (w-x,0) (w,vc) (w-x,h) (0,h)` where `x = ss*adj/100000` is the point depth.
- Regular stars `starN` (N = 4,5,6,7,8,10,12,16,24,32): outer points on an ellipse in the box, inner points at radius `adj/50000` of the outer (star4 adj 12500, star5 19098 with `hf=105146, vf=110557` stretch factors so the 5-point star fills the box, star6 28868 with hf 115470, star8 37500).
- `ellipse` text rect = box inset to 70.7 % of w,h (inscribed rectangle, `cos 45 deg`): text in ellipses wraps in this rect, don't forget it. The evaluator returns it in `.rect`.

### 3.6 Selection, handles, rotate and resize with rotation

Model for each element: `x,y,w,h` (unrotated box), `rot` degrees about center `c = (x+w/2, y+h/2)`.

```js
const rad = d => d*Math.PI/180;
const rotPt = (p, c, deg) => { const t=rad(deg), cs=Math.cos(t), sn=Math.sin(t), dx=p.x-c.x, dy=p.y-c.y; return {x:c.x+dx*cs-dy*sn, y:c.y+dx*sn+dy*cs}; };
const center = e => ({x:e.x+e.w/2, y:e.y+e.h/2});
const corners = e => { const c=center(e); return [[e.x,e.y],[e.x+e.w,e.y],[e.x+e.w,e.y+e.h],[e.x,e.y+e.h]].map(([x,y]) => rotPt({x,y}, c, e.rot||0)); };
const aabb = e => { const cs=corners(e), xs=cs.map(p=>p.x), ys=cs.map(p=>p.y); return {l:Math.min(...xs), t:Math.min(...ys), r:Math.max(...xs), b:Math.max(...ys)}; };

// handles: dx,dy in {-1,0,1}; (-1,-1)=top-left ... (1,1)=bottom-right
const HANDLES = {nw:[-1,-1], n:[0,-1], ne:[1,-1], e:[1,0], se:[1,1], s:[0,1], sw:[-1,1], w:[-1,0]};

function startResize(el, handle, ev) {
  const [hx, hy] = HANDLES[handle], c0 = center(el), th = el.rot||0;
  // fixed anchor = opposite handle (for side handles, the opposite side midpoint), in world coords
  const anchorLocal = { x: c0.x - hx*el.w/2, y: c0.y - hy*el.h/2 };        // before rotation (unrotated frame, around c0)
  const anchor = rotPt(anchorLocal, c0, th);                                // stays fixed in world space
  const ratio = el.w / el.h, orig = {...el};
  return function move(ev2, {keepAspect=false, fromCenter=false, snap=null}={}) {
    const m = toSlide(ev2);                                                  // pointer in slide coords
    const A = fromCenter ? c0 : anchor;
    // vector from anchor to pointer, expressed in the element's unrotated frame:
    const d = rotPt({x: m.x, y: m.y}, A, -th); const v = { x: d.x - A.x, y: d.y - A.y };
    let w = hx ? Math.abs(v.x) * (fromCenter ? 2 : 1) * Math.sign(v.x || 1) * hx : orig.w;       // sign: dragging past the anchor flips (we clamp instead)
    let h = hy ? Math.abs(v.y) * (fromCenter ? 2 : 1) * Math.sign(v.y || 1) * hy : orig.h;
    w = Math.max(1, hx ? w : orig.w); h = Math.max(1, hy ? h : orig.h);
    if (keepAspect || (hx && hy && ev2.shiftKey)) {                         // corner handles preserve ratio; edge handles scale the other dim around centre line
      if (hx && hy) { const s = Math.max(w/orig.w, h/orig.h); w = orig.w*s; h = orig.h*s; }
      else if (hx) h = w/ratio; else w = h*ratio;
    }
    // new centre: anchor + R(th) * (half-size vector pointing from anchor toward the dragged side)
    const off = { x: hx ? hx*w/2 : 0, y: hy ? hy*h/2 : 0 };
    const nc = fromCenter ? c0 : rotPt({x: A.x + off.x, y: A.y + off.y}, A, th);
    return { x: nc.x - w/2, y: nc.y - h/2, w, h, rot: th };
  };
}
```
(For side handles `hx` or `hy` = 0 the unaffected dimension keeps its size and the centre shifts only along the dragged axis.) Flip when dragging past the anchor: take `sign` into account and toggle `flipH/flipV` (PowerPoint flips); simplest v1: clamp to min size 1 and don't flip.

Rotation handle (circle 24px above top-centre):
```js
function startRotate(el, ev) { const c = center(el);
  return ev2 => { const m = toSlide(ev2); let a = Math.atan2(m.y - c.y, m.x - c.x)*180/Math.PI + 90;   // 0 = pointing up
    if (ev2.shiftKey) a = Math.round(a/15)*15; a = ((a%360)+360)%360; return a; }; }
```
Cursor feedback: choose cursor by handle angle + rotation: `const dirs=['nwse-resize','ns-resize','nesw-resize','ew-resize']`; `idx = Math.round(((baseAngle + el.rot) % 180)/45) % 4`.

Multi-select: selection frame = AABB of all selected (rotated) elements (PowerPoint shows an unrotated frame for mixed rotation). Group-resize = for each element compute normalised position in the frame `(u,v) = ((cx-fx)/fw, (cy-fy)/fh)`, new centre = new frame position; scale `w,h` by `sx, sy` when `rot` is 0/180 (for rot 90/270 swap); arbitrary-rotation + non-uniform scale -> skip scale (just reposition + keep aspect) or only allow proportional. Rotate multi: rotate centres about frame centre and add delta to each `rot`.
Interaction details: click selects topmost; shift/ctrl-click toggles; marquee selection on empty stage (intersects AABB); Esc clears; arrow keys nudge 1px (shift 10 / ctrl-alt 0.1); Tab cycles z-order; Ctrl+A; Delete; Ctrl+D duplicate (offset 10); z-order: `Ctrl+]`, etc.

### 3.7 Snapping / smart guides

```js
const SNAP_PX = 6;                                   // screen px; divide by zoom scale for slide units
function snapMove(movingBox /* AABB in slide units */, others /* AABBs of non-selected elements + slide box */, scale) {
  const th = SNAP_PX/scale;
  const xs = [movingBox.l, (movingBox.l+movingBox.r)/2, movingBox.r], ys = [movingBox.t, (movingBox.t+movingBox.b)/2, movingBox.b];
  let bestX = null, bestY = null, guides = [];
  const cand = (arr, target, key) => 0;
  for (const o of others) {
    const ox = [o.l, (o.l+o.r)/2, o.r], oy = [o.t, (o.t+o.b)/2, o.b];
    for (const mx of xs) for (const tx of ox) { const d = tx - mx; if (Math.abs(d) <= th && (!bestX || Math.abs(d) < Math.abs(bestX.d))) bestX = {d, line: tx, o}; }
    for (const my of ys) for (const ty of oy) { const d = ty - my; if (Math.abs(d) <= th && (!bestY || Math.abs(d) < Math.abs(bestY.d))) bestY = {d, line: ty, o}; }
  }
  const dx = bestX ? bestX.d : 0, dy = bestY ? bestY.d : 0;
  // after applying the snap, collect ALL guide lines that coincide (within 0.5) so every aligned edge is drawn, spanning min..max of the two boxes
  const snapped = {l: movingBox.l+dx, r: movingBox.r+dx, t: movingBox.t+dy, b: movingBox.b+dy};
  for (const o of others) {
    for (const mx of [snapped.l, (snapped.l+snapped.r)/2, snapped.r]) for (const tx of [o.l,(o.l+o.r)/2,o.r])
      if (Math.abs(mx-tx) < .5) guides.push({axis:'v', pos:tx, from:Math.min(snapped.t,o.t), to:Math.max(snapped.b,o.b)});
    for (const my of [snapped.t, (snapped.t+snapped.b)/2, snapped.b]) for (const ty of [o.t,(o.t+o.b)/2,o.b])
      if (Math.abs(my-ty) < .5) guides.push({axis:'h', pos:ty, from:Math.min(snapped.l,o.l), to:Math.max(snapped.r,o.r)});
  }
  return {dx, dy, guides};
}
```
Include slide edges and slide centre lines as `others`. Equal-spacing guides (PowerPoint "distribute" hints): sort neighbours on the axis, find gaps equal to the gap between moving box and nearest neighbour within threshold - add after v1. Resize snapping: snap the moving edge(s) only (the dragged handle's edges). Grid snap: `Math.round(v/grid)*grid`. Draw guides in the overlay as 1px magenta lines; clear on pointerup. Use `performance`: precompute `others` once at drag start (cache AABBs). Alt key disables snapping.

### 3.8 Grouping

- Group: compute AABB of selection; create `{type:'group', x,y,w,h, rot:0, children}` with children coordinates **relative to the group's top-left** (own model choice) - export: `chOff = off`, `chExt = ext` using absolute coordinates, or write children absolute and let `chOff==off`. In the DOM, group div `position:absolute` containing child divs positioned relatively. Group resize in PowerPoint scales children (non-uniform). Implement by keeping `chW/chH` (original child extent) and rendering children inside a wrapper with `transform: scale(w/chW, h/chH)` **only for geometry**, never text (text would stretch). Simpler and what PPTist does: on group resize, recompute each child's box directly and store (no implicit scale).
- Ungroup: apply group transform to each child (translate, scale, rotation composite - rotate child centre around group centre by group `rot`, add `rot`).
- Rotated group: child absolute centre = `rotPt(childCentreInGroupSpace + groupOrigin, groupCentre, group.rot)`.

### 3.9 Undo/redo

Options: (1) command pattern (each action has do/undo - error-prone), (2) full snapshots (simple, memory-heavy), (3) **patch-based**: diff before/after and store forward+inverse patches. For a slide-deck JSON of a few hundred KB, the pragmatic best is **snapshot per slide with structural sharing**:
```js
class History {
  constructor(getState, setState, limit = 200) { this.get = getState; this.set = setState; this.undoS = []; this.redoS = []; this.limit = limit; this.pending = null; }
  // call BEFORE mutating, with a coalescing key so that typing / dragging / slider moves collapse into one undo step
  checkpoint(key = null) {
    const now = performance.now();
    if (key && this.lastKey === key && now - this.lastT < 800) { this.lastT = now; return; }        // coalesce
    this.undoS.push(structuredClone(this.get())); if (this.undoS.length > this.limit) this.undoS.shift();
    this.redoS.length = 0; this.lastKey = key; this.lastT = now;
  }
  undo() { if (!this.undoS.length) return; this.redoS.push(structuredClone(this.get())); this.set(this.undoS.pop()); this.lastKey = null; }
  redo() { if (!this.redoS.length) return; this.undoS.push(structuredClone(this.get())); this.set(this.redoS.pop()); this.lastKey = null; }
}
```
Improvements: snapshot only the changed slide (`{slideIndex, slideJson}` or the whole `slides` array of references if you treat slide objects as immutable and replace them on edit - then a snapshot is just `slides.slice()` = O(n) pointers and structural sharing for free). Use immutable updates: `state.slides[i] = {...slide, elements: slide.elements.map(...)}`. Selection and current slide are part of the undo entry (restore them). Keep media blobs out of snapshots (referenced by id). Text typing: checkpoint on `focus` of editor + on blur commit; inside contenteditable rely on the browser's native undo until blur (then commit as ONE history entry; native undo stack is lost on re-render, so don't re-render the element being edited). Ctrl+Z/Y/Shift+Ctrl+Z: preventDefault only when focus is not in an editing text element (otherwise let native contenteditable undo handle it).
`structuredClone` is available in all evergreen browsers (Chrome 98, Safari 15.4, Firefox 94); fall back to `JSON.parse(JSON.stringify())`.

### 3.10 Text editing in shapes (contenteditable -> structured runs)

Flow: double-click (or Enter on selected shape) -> replace the `.txt` div's content with an editable version: `t.contentEditable = 'true'; t.spellcheck = true; t.focus()`; place caret at click point (`document.caretPositionFromPoint(x,y)` / Chromium `caretRangeFromPoint`) ; Esc or click-outside -> `commitText()`.
```js
function commitText(txtDiv, el) {
  const paras = [];
  const blocks = txtDiv.querySelectorAll(':scope > div.p, :scope > p, :scope > div');   // if user pressed Enter, Chrome creates <div>, Firefox <div>/<br>
  (blocks.length ? [...blocks] : [txtDiv]).forEach(b => {
    const p = { algn: b.dataset.algn || (getComputedStyle(b).textAlign==='center'?'ctr':getComputedStyle(b).textAlign==='right'?'r':'l'), lvl: +(b.dataset.lvl||0), runs: [] };
    (function walk(node, style) {
      for (const n of node.childNodes) {
        if (n.nodeType === 3) { if (n.nodeValue) p.runs.push({ t: n.nodeValue.replace(/ /g,' '), ...style }); }
        else if (n.nodeName === 'BR') { p.runs.push({ br: true }); }
        else { const cs = getComputedStyle(n);
          walk(n, { ...style, b: cs.fontWeight >= 600 || undefined, i: cs.fontStyle==='italic' || undefined,
                    u: cs.textDecorationLine.includes('underline') || undefined, strike: cs.textDecorationLine.includes('line-through') || undefined,
                    sz: parseFloat(cs.fontSize) /* px == pt in model */, color: rgbToHex(cs.color), font: cs.fontFamily.split(',')[0].replace(/["']/g,''),
                    baseline: cs.verticalAlign==='super'?30000: cs.verticalAlign==='sub'?-25000:undefined }); }
      } })(b, {});
    paras.push(mergeAdjacentRuns(p));
  });
  el.text.paras = paras;
}
```
(Computed style of the *ancestor chain* already includes inheritance, so you must only store a property on the run when it differs from the effective default of the shape (to keep the model sparse); compare with the paragraph's base style.)
Formatting toolbar: simplest robust approach is `document.execCommand('bold'|'italic'|'underline'|'strikeThrough'|'foreColor'|'hiliteColor'|'justifyLeft'|'insertUnorderedList'|...)` after `document.execCommand('styleWithCSS', false, true)`. It is formally deprecated but still universally supported and has no replacement; for font size use the trick: `execCommand('fontSize', false, '7')` then replace every `<font size="7">` in the editor with `<span style="font-size:Xpx">`. Alternative: implement your own with `Selection`/`Range`: `range.extractContents()` -> wrap in span with style -> normalise; messy across paragraph boundaries. Keep toolbar state in sync on `selectionchange` using `queryCommandState` or computed style at `getSelection().anchorNode`.
Other points: set `white-space: pre-wrap` in the editor so spaces persist; paste: intercept `paste` -> `e.preventDefault(); const t=e.clipboardData.getData('text/plain'); document.execCommand('insertText', false, t)` (strip foreign styles), optionally parse `text/html` allowing only b/i/u/span styles; block Chrome's `<font>`/`<b>` mess by sanitising on commit; IME: don't re-render on `input` during composition (`compositionstart/end`); prevent the stage from handling keys (Delete would delete the shape) while an editor has focus; `spellcheck` attribute is native (red squiggles, right-click suggestions) - set `spellcheck="true"` and `lang="en-US"` attribute from run `lang`. Bullets/numbering: render with CSS list counters or manual spans (execCommand insertOrderedList adds `ul/ol`, which complicates parsing; implement paragraph-level `data-bullet` instead and handle Tab/Shift+Tab to change `lvl`, Enter on empty bullet to remove bullet).
`beforeinput` (inputType `formatBold`, `insertParagraph`, etc.) can be used to intercept and implement formatting on your own model - the long-term path: keep model-as-truth and re-render on every input event (Google Docs/ProseMirror style). If the team has appetite, a mini editor on `beforeinput` + own selection mapping is robust but large; contenteditable + commit-on-blur is the pragmatic v1.
Text box auto-grow: after each input, if `autofit==='resize'` set `el.h = txt.scrollHeight`; for `shrink` loop as above.

### 3.11 Clipboard

```js
// copy/cut: when focus is on the stage (not in a text editor)
document.addEventListener('copy', e => { if (editingText()) return; const sel = getSelectedElements(); if (!sel.length) return;
  const payload = JSON.stringify({ app: 'ppt-clone', v: 1, elements: structuredClone(sel), media: collectMedia(sel) });
  e.clipboardData.setData('application/x-ppt-clone+json', payload);       // custom MIME works in Chromium/Firefox in same-origin copy events; ALSO set text/plain for Safari
  e.clipboardData.setData('text/plain', 'PPTCLONE:' + payload);
  e.preventDefault(); });
document.addEventListener('paste', async e => { if (editingText()) return;
  const cd = e.clipboardData; let raw = cd.getData('application/x-ppt-clone+json') || (cd.getData('text/plain').startsWith('PPTCLONE:') ? cd.getData('text/plain').slice(9) : '');
  if (raw) { pasteElements(JSON.parse(raw), {offset: 12}); e.preventDefault(); return; }
  for (const it of cd.items) if (it.type.startsWith('image/')) { const f = it.getAsFile(); addImageFromBlob(f); e.preventDefault(); return; }   // screenshots, copied images
  const html = cd.getData('text/html'), text = cd.getData('text/plain'); if (text) { addTextBox(text); e.preventDefault(); } });
// programmatic (needs user gesture + secure context; file:// is treated as secure in Chromium): navigator.clipboard.write([new ClipboardItem({'image/png': pngBlob})]) to copy a slide as PNG.
```
Paste offset repeats (+12px per consecutive paste). Pasting between slides keeps ids unique (regenerate). Pasting PowerPoint-native shapes from the OS clipboard is not feasible (binary formats).

### 3.12 Drag-reorder thumbnails (pointer events, no libs)

```js
list.addEventListener('pointerdown', e => { const item = e.target.closest('.thumb'); if (!item) return; item.setPointerCapture(e.pointerId);
  let moved = false, startY = e.clientY, from = [...list.children].indexOf(item), over = from;
  const ghost = item;                                           // move the actual node with transform; others shift using FLIP
  const onMove = ev => { const dy = ev.clientY - startY; if (!moved && Math.abs(dy) < 4) return; moved = true; item.style.transform = `translateY(${dy}px)`; item.style.zIndex = 5; item.style.opacity = .85;
    const rects = [...list.children].map(n => n.getBoundingClientRect()); const y = ev.clientY;
    over = Math.max(0, rects.findIndex(r => y < r.top + r.height/2)); if (over === -1) over = list.children.length - 1;
    showDropIndicator(over); };
  const onUp = () => { item.removeEventListener('pointermove', onMove); item.removeEventListener('pointerup', onUp);
    item.style.transform = item.style.zIndex = item.style.opacity = ''; hideDropIndicator(); if (moved && over !== from) moveSlide(from, over); else if (!moved) selectSlide(from); };
  item.addEventListener('pointermove', onMove); item.addEventListener('pointerup', onUp); });
```
HTML5 DnD (`draggable="true"`, `dragstart/dragover/drop`) also works and gives OS-level ghost images, but has quirks (no touch, dragover flicker); pointer events recommended. Multi-select slides with shift/ctrl, context menu (duplicate, delete, new slide after, hide), keyboard Delete/Up/Down/Ctrl+Shift+Up/Down to move.

---

## 4. Charts, export, presenting, animation, persistence

### 4.1 Charts without external libraries

Tested renderer: `svg-charts.js` (this folder, ~230 lines, zero deps). `SvgCharts.render(chartModel, w, h)` returns an SVG string; supports **column, bar (horizontal), line (smooth/markers), area, pie, doughnut, scatter, radar**; groupings clustered / stacked / percentStacked; legend b/t/r/none; data labels; title; "nice" 1-2-5 axis scale. All nine variants were rendered and visually checked (column+labels, stacked bar, smooth line, stacked area, pie with %, doughnut, scatter, radar filled, 100 % column).
```js
const svg = SvgCharts.render({
  kind: 'column', grouping: 'clustered',
  cats: ['Q1','Q2','Q3'],
  series: [{ name: 'Sales', vals: [4.3, 2.5, 3.5], color: '#4472C4' }, { name: 'Costs', vals: [2.4, 4.4, 1.8] }],
  opts: { title: 'Revenue', legend: 'b', dataLabels: true, gapWidth: 150, fontSize: 11 }
}, el.w, el.h);
div.innerHTML = svg;                        // re-render on resize (it is cheap), SVG scales crisply in thumbnails/PDF
```
Core techniques (for anyone reimplementing):
- Axis scale: `step = {<=1:1, <=2:2, <=5:5, else 10} * 10^floor(log10(range/target))`; `min = floor(min/step)*step`, `max = ceil(max/step)*step`.
- Column geometry: `band = plotW / nCats`; clustered bar width `bw = band / (nSeries + gapWidth/100)`; stacked: one bar per category with running positive/negative accumulators.
- Pie arc: `M cx+r*cos(a0) cy+r*sin(a0) A r r 0 largeArc 1 cx+r*cos(a1) cy+r*sin(a1) L cx cy Z` (`largeArc = a1-a0 > PI`); doughnut: replace `L cx cy` by `L inner(a1) A ri ri 0 large 0 inner(a0)`; a 100 % slice needs two half-arcs.
- Smooth line: Catmull-Rom to cubic Bezier with tension 1/6 (function `smoothPath` in the file).
- Radar: polar -> cartesian with `a = -PI/2 + i*2PI/n`, polygon per series, concentric polygon grid.
- Legend, tooltips (SVG `<title>` children give free native tooltips), hover highlight via CSS `:hover`.

PPTX chart import mapping (`c:chartSpace`): `c:plotArea` children `c:barChart (barDir col|bar, grouping)`, `c:lineChart`, `c:areaChart`, `c:pieChart`, `c:doughnutChart`, `c:scatterChart`, `c:radarChart`; per `c:ser`: `c:tx//c:v` = name, `c:cat//c:pt/c:v` = categories (strCache or numCache; multi-level `c:multiLvlStrRef` rare), `c:val//c:pt/c:v` = values (`c:pt@idx` can skip -> blanks), `c:xVal/c:yVal` for scatter, `c:spPr/a:solidFill` = colour else cycle `accent1..6` (then lumMod variants), `c:dPt` per-point colour (pie slices), `c:dLbls` data labels, `c:title`, `c:legend/c:legendPos`. Combo charts have several chart types in one plotArea (render axes once; support later). Number formats `c:numFmt formatCode` (`0.0%`, `#,##0`) - write a tiny formatter. Secondary axes, trendlines, error bars, 3-D variants: out of scope v1 (render as 2-D).

If a library is acceptable: **Chart.js** (MIT, canvas, UMD build works as classic script: `https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js` **[recall - verify version exists on cdnjs]**, ~200 KB); **uPlot** (tiny line/area/bar time-series only, ~45 KB); **Frappe Charts** (SVG, ~40 KB, bar/line/pie/percentage/heatmap, no radar/scatter-rich); **D3** (not needed). Downside of canvas libs: no SVG output for PDF/vector export, harder to match PowerPoint look, no per-element DOM for editing. Own SVG renderer recommended; it also lets you pre-render charts into `<svg>` for PNG export.

### 4.2 PDF export through print CSS (vector, selectable text, no libs)

```css
@page { size: 960px 540px; margin: 0; }                  /* Chrome/Edge/Safari honour @page size; Firefox support for @page size is partial - test; users may need "Background graphics" enabled */
@media print {
  html, body { margin: 0; background: #fff; }
  body > *:not(#print-root) { display: none !important; }  /* hide editor chrome */
  #print-root { display: block !important; }
  .print-slide { width: 960px; height: 540px; overflow: hidden; position: relative; break-after: page; page-break-after: always; break-inside: avoid; }
  .print-slide:last-child { break-after: auto; page-break-after: auto; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }   /* keep backgrounds/gradients */
}
#print-root { display: none; }
```
```js
function exportPdf() {
  const root = document.getElementById('print-root'); root.innerHTML = '';
  for (const s of deck.slides) { const d = document.createElement('div'); d.className = 'print-slide'; d.appendChild(renderSlideDom(s)); root.appendChild(d); }  // un-scaled 960x540 DOM
  window.print();                                       // user picks "Save as PDF"; afterprint -> clean up
}
window.addEventListener('afterprint', () => { document.getElementById('print-root').innerHTML = ''; });
```
Notes pages / handouts: another `@media print` variant with 2-up/6-up layout via CSS grid (set a class on `<body>` before printing, `matchMedia('print')` listener for Ctrl+P). Pitfalls: Chrome clips at `960x540` pages fine; ensure no CSS `transform: scale` on ancestors of `.print-slide`; images must be loaded (`await Promise.all(imgs.map(i=>i.decode()))`); fixed `px` sizes yield 10in x 5.625in pages (96 dpi). For programmatic PDF without print dialog: jsPDF + svg2pdf.js (SVG->PDF vector, needs fonts embedded) - heavier; print CSS is the zero-dependency option.

### 4.3 Export slide to PNG

Option A - SVG `foreignObject` -> `<img>` -> canvas (no deps, works on file://):
```js
async function slideToPng(slideDom /* un-scaled 960x540 element subtree */, scale = 2) {
  const clone = slideDom.cloneNode(true);
  await Promise.all([...clone.querySelectorAll('img')].map(async im => { im.src = await toDataUrl(im.src); }));       // blob:/http images must become data: URLs
  const css = await collectCss();                                    // <style> text + @font-face with fonts base64-inlined (external fonts are NOT loaded inside an SVG image)
  const html = new XMLSerializer().serializeToString(clone);         // XHTML-safe serialisation
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${960*scale}" height="${540*scale}" viewBox="0 0 960 540"><foreignObject width="960" height="540"><div xmlns="http://www.w3.org/1999/xhtml"><style>${css}</style>${html}</div></foreignObject></svg>`;
  const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await img.decode();
  const c = Object.assign(document.createElement('canvas'), { width: 960*scale, height: 540*scale });
  c.getContext('2d').drawImage(img, 0, 0); return new Promise(r => c.toBlob(r, 'image/png'));
}
```
Gotchas: use a `data:` URL for the SVG (Blob/object URLs taint the canvas in Safari/older Chrome for foreignObject); no external resources inside (images/fonts/CSS must be inlined); contenteditable carets/selection not captured (fine); Safari has had foreignObject sizing bugs (test), Firefox needs explicit `width/height` attrs. Ready-made: `html-to-image` (MIT; UMD at `https://cdnjs.cloudflare.com/ajax/libs/html-to-image/1.11.11/html-to-image.min.js` **[recall]**) wraps exactly this (inlines fonts/images) - acceptable if you want less code.
Option B - draw to canvas yourself: `ctx.fill(new Path2D(svgPathString))` works for shapes (Path2D accepts SVG path data; apply `ctx.setTransform` for xfrm/rot), images `drawImage`, text via `fillText` with your own wrapper (`measureText`) - most robust/fast, no foreignObject; costs a text-layout reimplementation. Charts: draw SVG string via `new Image()` of `data:image/svg+xml`.
Thumbnails for the slide sorter: reuse the DOM renderer scaled by CSS (cheap), regenerate PNG thumbnails only for export.

### 4.4 Presentation mode (Fullscreen API)

```js
const player = document.getElementById('player');                  // black full-viewport container holding the stage
async function startShow(startIdx = 0) {
  showIdx = startIdx; player.hidden = false; renderSlideInto(player.stage, deck.slides[showIdx]);
  try { await player.requestFullscreen({ navigationUI: 'hide' }); } catch (e) { /* denied/unsupported: fall back to CSS-fixed full viewport */ }
  try { wakeLock = await navigator.wakeLock?.request('screen'); } catch {}
  fitStage(player, player.stage); addEventListener('resize', onResize);
}
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) endShow(); else fitStage(player, player.stage); });
// Safari <16.4 iOS: only <video> fullscreen; macOS Safari uses webkitRequestFullscreen
const reqFS = el => (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
```
Keys: Space/Enter/PageDown/ArrowRight/ArrowDown/N = next (animation step first, then slide), PageUp/ArrowLeft/ArrowUp/P/Backspace = prev, Home/End, digits + Enter = go to slide, `B`/`.` = black screen toggle, `W`/`,` = white screen, `Esc` = exit (browser exits fullscreen on its own; `fullscreenchange` handler ends show), `F` toggles fullscreen, click = next, right-click/back = prev (optional), mouse idle 2 s -> `cursor: none`, laser pointer = `radial-gradient` div following `pointermove` (hold Ctrl). `requestFullscreen` must be called from a user gesture. In fullscreen the stage letterboxes in black: `fit()` with margin 0. Show hidden slides skipped (`slide.hidden`). Auto-advance timers from `transition.after`. Looping/kiosk option.

### 4.5 Presenter view (second window, notes, timer, next-slide preview)

Channel choice: `window.open` + `postMessage` works from file:// in all browsers; `BroadcastChannel` works http(s) in all, file:// in Chrome only (Firefox bug 1600512). Use a thin wrapper that always uses postMessage between opener and popup and optionally BroadcastChannel for extra windows (audience display on a 2nd screen).
```js
// ---- main window (editor/player) ----
let presenterWin = null;
function openPresenter() {                                   // MUST run inside a click handler or popup is blocked
  presenterWin = window.open(location.pathname + '#presenter', 'presenter-view', 'popup=yes,width=1180,height=720');
}
addEventListener('message', e => {
  if (e.source !== presenterWin || !e.data || e.data.app !== 'ppt') return;
  switch (e.data.t) {
    case 'ready': presenterWin.postMessage({ app: 'ppt', t: 'deck', deck: serializeForTransfer(deck), idx: showIdx, step: showStep }, '*'); break;  // structured clone: Blobs OK, functions not
    case 'goto':  goto(e.data.idx, e.data.step); break;      // presenter clicked next/prev
  }
});
function broadcastState() { presenterWin?.postMessage({ app: 'ppt', t: 'state', idx: showIdx, step: showStep }, '*'); }   // call after every navigation
// ---- presenter window (same index.html opened with #presenter) ----
if (location.hash === '#presenter') {
  const main = window.opener;                                 // null if opened with noopener or if main window was closed
  main.postMessage({ app: 'ppt', t: 'ready' }, '*');
  addEventListener('message', e => { if (e.source !== main || e.data?.app !== 'ppt') return;
    if (e.data.t === 'deck') { deck = e.data.deck; buildPresenterUI(); show(e.data.idx, e.data.step); }
    if (e.data.t === 'state') show(e.data.idx, e.data.step); });
  const next = () => main.postMessage({ app: 'ppt', t: 'goto', idx: idx + 1, step: 0 }, '*');
  // UI: current slide (large) + next slide thumbnail (renderSlideDom(slides[idx+1], scale .4)) + notes text + elapsed timer (setInterval) + slide counter + prev/next buttons
}
```
`targetOrigin` `'*'` is needed because `file://` origins are opaque (`'null'`); authenticate by checking `e.source` identity, never by origin. Presenter and audience can both mirror the main window; moving the audience window to the projector = `window.getScreenDetails()` (Chromium Window Management API, needs permission) or user drags it.

### 4.6 Slide transitions and element animations in the browser (Web Animations API)

Two absolutely-positioned layers in the player: `out` (old slide) and `in` (new slide, on top). Use `Element.animate()` (fast, cancelable, `finished` promise). Model type -> keyframes:
```js
const T = {
  fade:    (o, i, d) => [i.animate({ opacity: [0, 1] }, d)],
  push:    (o, i, d, dir='l') => { const [x, y] = ({ l: [100, 0], r: [-100, 0], u: [0, 100], d: [0, -100] })[dir];   // dir = direction of motion (p:push dir="l": content moves left, new slide enters from the right) [recall - verify against PowerPoint output]
             return [i.animate({ transform: [`translate(${x}%,${y}%)`, 'none'] }, d), o.animate({ transform: ['none', `translate(${-x}%,${-y}%)`] }, d)]; },
  cover:   (o, i, d, dir='l') => { const [x, y] = ({ l: [100,0], r: [-100,0], u: [0,100], d: [0,-100] })[dir]; return [i.animate({ transform: [`translate(${x}%,${y}%)`, 'none'] }, d)]; },
  uncover: (o, i, d, dir='l') => { const [x, y] = ({ l: [100,0], r: [-100,0], u: [0,100], d: [0,-100] })[dir]; i.style.zIndex = 0; o.style.zIndex = 1; return [o.animate({ transform: ['none', `translate(${-x}%,${-y}%)`] }, d)]; },
  wipe:    (o, i, d, dir='l') => [i.animate({ clipPath: [({ l: 'inset(0 100% 0 0)', r: 'inset(0 0 0 100%)', u: 'inset(100% 0 0 0)', d: 'inset(0 0 100% 0)' })[dir], 'inset(0)'] }, d)],
  split:   (o, i, d) => [i.animate({ clipPath: ['inset(0 50% 0 50%)', 'inset(0)'] }, d)],              // vertical-out; horizontal: inset(50% 0 50% 0)
  circle:  (o, i, d) => [i.animate({ clipPath: ['circle(0% at 50% 50%)', 'circle(75% at 50% 50%)'] }, d)],
  diamond: (o, i, d) => [i.animate({ clipPath: ['polygon(50% 50%,50% 50%,50% 50%,50% 50%)', 'polygon(50% -50%,150% 50%,50% 150%,-50% 50%)'] }, d)],
  zoom:    (o, i, d) => [i.animate({ transform: ['scale(0)', 'none'], opacity: [0, 1] }, d)],
  dissolve:(o, i, d) => [i.animate({ opacity: [0, 1] }, { ...d, easing: 'steps(12,end)' })],
  none:    () => [],
};
async function transition(outEl, inEl, t) {
  const d = { duration: t.dur ?? 500, easing: 'ease-in-out', fill: 'both' };
  const anims = (T[t.type] || T.fade)(outEl, inEl, d, t.dir); await Promise.all(anims.map(a => a.finished)); anims.forEach(a => a.cancel());
  outEl.remove(); inEl.style.zIndex = '';
}
```
Reduce-motion: honour `matchMedia('(prefers-reduced-motion: reduce)')` (use fade/none).
Element animations: each effect = keyframes on the **element's wrapper** (or use independent CSS properties `translate`, `scale`, `rotate`, `opacity` which compose with the element's own `transform: rotate(...)` instead of replacing it - supported Chrome 104+/Safari 14.1+/Firefox 72+):
```js
const FX = {   // entrance (reverse for exit); sd = shape box for fly-in distance
  appear: () => [{ visibility: 'hidden' }, { visibility: 'visible' }],
  fade:   () => [{ opacity: 0 }, { opacity: 1 }],
  fly:    (el, dir='b') => { const o = { b: [0, 540 - el.y], t: [0, -(el.y + el.h)], l: [-(el.x + el.w), 0], r: [960 - el.x, 0] }[dir]; return [{ translate: `${o[0]}px ${o[1]}px` }, { translate: '0 0' }]; },
  wipe:   (el, dir='l') => [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0)' }],
  zoom:   () => [{ scale: 0, opacity: 0 }, { scale: 1, opacity: 1 }],
  grow:   () => [{ scale: .3 }, { scale: 1 }],
  spin:   () => [{ rotate: '0deg' }, { rotate: '360deg' }],          // emphasis
  pulse:  () => [{ scale: 1 }, { scale: 1.2 }, { scale: 1 }],
};
// Build steps from model: each click-trigger starts a new step; 'with' effects join the current group at delay; 'after' effects start when the previous ends.
function buildSteps(anims) { const steps = []; for (const a of anims) { if (a.trigger === 'click' || !steps.length) steps.push([]); steps.at(-1).push(a); } return steps; }
function playStep(step, domById) {
  let t = 0, prevEnd = 0, ps = [];
  for (const a of step) { const el = domById(a.el); const start = a.trigger === 'after' ? prevEnd + (a.delay||0) : (a.delay||0); const kf = FX[a.effect](a.elModel, a.dir);
    const an = el.animate(a.cls === 'exit' ? kf.slice().reverse() : kf, { duration: a.dur || 500, delay: start, fill: 'both', easing: 'ease-out' });
    prevEnd = start + (a.dur || 500); ps.push(an.finished.then(() => { if (a.cls === 'exit') el.style.visibility = 'hidden'; else if (a.cls === 'entr') { el.style.visibility = 'visible'; } })); }
  return Promise.all(ps);
}
// Before showing a slide: every element that has an 'entr' animation gets style.visibility = 'hidden'; 'exit' ones stay visible. Going back = re-render slide and fast-forward steps (animation.finish()) to the target step.
```
`fill:'both'` keeps the end state; cancel and set explicit styles after finishing for GPU memory. Per-paragraph builds (`bldP build="p"`) need paragraph DOM nodes as targets (`p:txEl/a:pRg st= end=`).

### 4.7 Spellcheck, speech

- **Spellcheck**: native, free. `<div contenteditable spellcheck="true" lang="en-US">` shows squiggles + context-menu suggestions in Chrome/Edge/Safari/Firefox. No JS API to read errors or suggestions (can't build a custom spellcheck panel without a dictionary library like Typo.js/nspell + .dic files - heavy; skip). Set `lang` from the run's `a:rPr lang`; `spellcheck=false` on shapes/pickers. Browsers do not spellcheck while the element is not focused/contenteditable, so squiggles appear only in edit mode (matches PowerPoint closely enough).
- **Speech out** (read notes): `speechSynthesis.speak(Object.assign(new SpeechSynthesisUtterance(text), { lang: 'en-US', rate: 1 }))`; `speechSynthesis.cancel()` on slide change. Works from file://.
- **Speech in** (dictation into the focused text box / live captions): `const R = window.SpeechRecognition || window.webkitSpeechRecognition; const r = new R(); r.continuous = true; r.interimResults = true; r.lang = 'en-US'; r.onresult = e => {...}; r.start()`. Chrome/Edge/Safari only; Chrome sends audio to a Google service (needs network); needs mic permission and a secure context - on file:// Chrome may re-prompt every time or refuse; test. Firefox: not supported. Treat as optional progressive enhancement.

### 4.8 Persistence (autosave) and file I/O

```js
const DB = (() => {                       // tiny promise wrapper; stores: 'decks' (keyPath id) and 'media' (key = mediaId -> Blob)
  let dbp; const open = () => dbp || (dbp = new Promise((res, rej) => { const r = indexedDB.open('ppt-clone', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('decks', { keyPath: 'id' }); r.result.createObjectStore('media'); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
  const run = async (store, mode, fn) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction(store, mode), rq = fn(t.objectStore(store));
    t.oncomplete = () => res(rq && rq.result); t.onerror = t.onabort = () => rej(t.error); }); };
  return { get: (s, k) => run(s, 'readonly', o => o.get(k)), put: (s, v, k) => run(s, 'readwrite', o => o.put(v, k)),
           del: (s, k) => run(s, 'readwrite', o => o.delete(k)), all: s => run(s, 'readonly', o => o.getAll()) };
})();
let saveTimer; function scheduleSave() { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 1000); }
async function saveNow() { try { await DB.put('decks', { id: deck.id, title: deck.meta.title, updated: Date.now(), json: deck /* media blobs already in 'media' store; deck holds ids only */ }); setStatus('Saved'); } catch (e) { setStatus('Autosave failed (storage full or blocked)'); } }
addEventListener('pagehide', saveNow); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveNow(); });
navigator.storage?.persist?.();         // ask the browser not to evict
```
- Store Blobs in IndexedDB (structured clone) rather than base64 in JSON; localStorage ~5 MB limit - only for small prefs/recent list/last deck id. Wrap every storage call in try/catch (private mode, blocked cookies, file:// quirks). `localStorage` on file://: Chrome shares one origin for all file:// pages; Firefox isolates each file; Safari varies - never rely on cross-page sharing.
- Down-scale pasted/dropped images > ~2400 px via canvas (`createImageBitmap(file, {resizeWidth})`) to keep decks small.
- **File System Access API** (Chromium: `showOpenFilePicker`, `showSaveFilePicker`, `FileSystemFileHandle.createWritable()`): needs secure context + user gesture; Chromium treats `file://` as potentially trustworthy so `window.isSecureContext` is normally true there **[recall - check `isSecureContext && 'showSaveFilePicker' in window` at runtime]**. Persist the handle in IndexedDB (handles are structured-cloneable) and call `handle.requestPermission({mode:'readwrite'})` on reopen to enable "Save" (Ctrl+S) without prompts. Firefox/Safari: no `showSaveFilePicker` (Safari 15.2+ has OPFS only).
```js
async function saveBlobAs(blob, suggestedName, mime = 'application/vnd.openxmlformats-officedocument.presentationml.presentation') {
  if (window.showSaveFilePicker) {
    try { const h = await showSaveFilePicker({ suggestedName, types: [{ description: 'PowerPoint', accept: { [mime]: ['.pptx'] } }] });
          const w = await h.createWritable(); await w.write(blob); await w.close(); return h; } catch (e) { if (e.name === 'AbortError') return null; /* else fall through */ }
  }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: suggestedName }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
// Open: <input type="file" accept=".pptx,.json"> (works everywhere) + drag-and-drop; with FSA: const [h] = await showOpenFilePicker({types:[...]}); const file = await h.getFile();
```
Dirty tracking: `beforeunload` prompt (`e.preventDefault(); e.returnValue=''`) while unsaved changes exist. Native format: JSON (`.pptclone.json`) = lossless; `.pptx` export is lossy for unsupported features (so keep both). Recovery: keep last N autosaves in `decks` store with timestamps.

### 4.9 Misc browser features worth using
`<input type="color">` + `EyeDropper` API (Chromium) for colour; `queryLocalFonts()` (Chromium, permission) for the font list - otherwise a curated list of web-safe + Google fonts; `document.fonts.load('16px "Open Sans"')` before measuring text; `ResizeObserver` for stage fit and auto-grow; `content-visibility:auto` for thumbnails; `Intl.Segmenter` for word-wrapping if you write your own text layout; `CSS.supports`; `structuredClone`; `navigator.clipboard`; `pointer events + setPointerCapture` for all drags (works for mouse/touch/pen); `touch-action:none` on the stage.

---

## 5. Survey of open-source projects and lessons

| Project | What it is | Architecture notes / lessons |
|---|---|---|
| **PPTist** (pipipi-pikachu/PPTist; AGPL-3.0; commercial licence available) | Full Vue 3 + TypeScript + Vite web slide editor (text, image, shape, line, chart, table, video/audio, LaTeX, groups, align, layers, speaker notes, animations, transitions, presenter/audience views, laser pen, brushes, AI-assisted generation). Imports PPTX/JSON, exports PPTX/JSON/image/PDF(print). Claims ~85 % import / ~95 % export fidelity (project's own numbers). | **DOM-based rendering** (not canvas): simple, great for text editing, perf worse on huge/complex slides. Import is delegated to a separate library **pptxtojson** (MIT; PPTX -> JSON, all lengths in **pt**; same pt-based unit PPTist uses internally), shapes drawn by **svgPathCreator** (preset shapes -> SVG path). Export via PptxGenJS-style generation. Documents ship an `AI_PPT_SCHEMA.md` = proof that a plain JSON slide/element schema (type, left, top, width, height, rotate, fill, outline, text content as HTML) is a good LLM interface. Lessons: pt-unit JSON model, separate import/export modules, store text as HTML string in element, undo via store snapshots. Licence: AGPL - **do not copy code**, borrow ideas only. |
| **PptxGenJS** (gitbrent; MIT) | Generator-only (browser + Node): `slide.addText/addShape/addImage/addTable/addChart/addNotes`, masters, exports via JSZip. | Source (`gen-xml.ts`) shows the canonical package layout: `makeXmlContTypes`, `makeXmlRootRels`, `makeXmlApp/Core`, `makeXmlPresentationRels`, `makeXmlMaster`, `makeXmlLayout`, `makeXmlSlide`, `makeXmlNotesSlide`, static `notesMaster`; XML is built with **string templates**, not a DOM - fast and easy to diff. Slide objects are written by one shared serializer for slides, masters and layouts (`slideObjectToXml`). Charts embed an xlsx workbook built with JSZip. Good reference for every XML snippet in section 1 and for chart/table XML; use as the cross-check when PowerPoint complains. |
| **PPTXjs** (meshesha/PPTXjs, MIT; jQuery plugin) | Viewer converting PPTX to HTML/SVG/CSS in the browser (dependency stack as recalled: jQuery, JSZip, d3/nv.d3 for charts, helper scripts; newer versions advertise basic editing and export - per its own description, not verified). | Proves HTML+SVG approach works; fidelity moderate; heavy dependency stack and global-state code (not a model for architecture). Their `presetShapeDefinitions` JSON approach = same as our `preset-shapes.js`. |
| **PptxViewJS** (gptsci), **pptx-browser** | Newer canvas-based client-side PPTX renderers (zero-dependency claims; pptx-browser lists Chrome 80 / Firefox 113 / Safari 16.4). | Show the **canvas** route: own text layout + `Path2D`; good for pixel-faithful viewers, exactly the part you would have to write for canvas editing. Useful as reference for parsing logic (placeholder inheritance, theme resolution, autofit). Check each licence before borrowing code. |
| **python-pptx** (scanny; MIT) | Python lib; its docs (`dev/analysis/*`) document XML semantics for placeholders, autoshapes, charts, tables, notes with real PowerPoint-produced examples. | Best prose documentation of what PowerPoint actually writes; use its "analysis" pages when stuck on a particular element. Default template shows a complete valid package. |
| **LibreOffice `oox` module** | C++ importer/exporter: `oox/source/drawingml/` (incl. `customshapes/presetShapeDefinitions.xml`, the file used here, MIT/MPL-licensed upstream ECMA data) | Authoritative open implementation of inheritance, colour transforms, arcTo semantics, text autofit. When behaviour is unclear, read its source. |
| **reveal.js / Slidev / Marp / impress.js / Spectacle** | HTML-presentation frameworks (reveal.js MIT; markdown/HTML sources). | reveal.js architecture = fixed logical size (default 960x700) scaled with CSS transform to fit viewport - same approach as section 3.2 - plus fragments (= click animations), speaker-notes window via `postMessage` (separate popup, `window.opener` messaging - the same technique as 4.5), print-pdf mode via print CSS (4.2), overview mode. Editors built on it (Slides.com - commercial) keep slides as HTML, which is why PPTX round-trip is not their goal. For PPTX-faithful clone, use a structured JSON model instead of free HTML. |
| **OnlyOffice (sdkjs), Univer, Google Slides** | Canvas-based full editors; custom text layout engines, own selection/caret, virtual DOM-free rendering; OnlyOffice docs editors are AGPL; Univer (Apache-2.0) includes a slides module under development. | Show where the "DOM + contenteditable" approach ends: pixel-accurate line breaking, per-paragraph autofit, vertical text, collaborative editing - all need a custom text engine. Not needed for a v1 clone. |

Architecture lessons distilled:
1. **Separate model, renderer, and I/O.** Pure JSON model -> `render(model) -> DOM` functions -> importers/exporters. Never read state back from DOM except in text commit.
2. **Own the units**: one internal unit (pt) and one conversion layer at I/O boundaries; PPTist and pptxtojson both converge on pt.
3. **Resolve inheritance at import** into explicit properties (layout/master become real layouts only for placeholder geometry/style defaults); keep `raw` XML for unknown nodes; keep original zip parts for round-tripping charts, SmartArt, fonts.
4. **Presets as data** (ECMA preset JSON + evaluator), not as 187 hand-coded functions.
5. **Text is the hard part** - choose contenteditable + commit-to-runs for v1; accept slight wrap differences from PowerPoint; bundle metric-compatible fonts (Carlito, Liberation).
6. **Print CSS gives vector PDF for free**; presenter view via postMessage popup is simple; fidelity-critical thing is the stage scaling.
7. **Ship test fixtures**: a corpus of PPTX files (python-pptx default template, PptxGenJS output, PowerPoint-made decks with each feature) and golden screenshots; visual regression on import is the only way to measure fidelity (PPTist/pptx-browser projects publish fidelity percentages measured this way).

---

## 6. file:// and no-build constraints checklist

| Feature | file:// status |
|---|---|
| `<script src="x.js">` classic | works (use for preset-shapes.js, jszip, app modules) |
| `<script type="module">`, ES `import` | **blocked in Chrome/Edge/Safari (CORS on file origin)** - use classic scripts and a namespace: `window.App = window.App || {}` + IIFE modules; load order = dependency order, `defer` attribute keeps order |
| `fetch('data.json')` / XHR to local files | blocked in Chrome (and Firefox by default) - embed data as `.js` (`window.X = {...}`), or ask user to open a file via `<input>` |
| Web Worker from file | `new Worker('w.js')` fails in Chrome on file://; use `new Worker(URL.createObjectURL(new Blob([code])))` (works) - only needed for heavy zip work (JSZip async is chunked already; probably unnecessary) |
| Service worker, `caches` | not available on file:// (needs http(s)/localhost) - no offline PWA from file; fine |
| IndexedDB / localStorage | work in Chrome/Safari (shared origin); Firefox: per-file unique origin but works; always try/catch |
| Canvas `getImageData`/`toBlob` with local `<img src="file:///...">` | tainted (cross-origin) - always load user images as Blob/data URLs (they are, via file input) |
| Clipboard events (`copy/paste` DOM events) | work; `navigator.clipboard.*` async API needs secure context (Chromium treats file:// as secure; Safari/Firefox stricter) - feature-detect |
| Fullscreen, Web Animations, Pointer Events, ResizeObserver, structuredClone | work |
| `window.open` popup + postMessage | works (targetOrigin '*'; compare `e.source`) |
| BroadcastChannel | Chrome OK across file:// pages; Firefox no (bug 1600512) |
| File System Access API | Chromium only; feature-detect; fallback to download/`<input>` |
| `SpeechRecognition` | Chromium/Safari; permission prompts on file:// may repeat |
| CDN scripts | work from file:// when online; for a true offline requirement vendor `jszip.min.js` into `vendor/` |
| Fonts via Google Fonts `<link>` | online only; fallback to metric-compatible local stack |

Suggested folder layout (no build step):
```
index.html
css/app.css  css/slide.css  css/print.css
vendor/jszip.min.js
js/data/preset-shapes.js            <- generated, window.PRESET_SHAPES
js/core/units.js model.js history.js store.js (IndexedDB)
js/render/preset-shape-eval.js shapes.js text.js charts(svg-charts.js) slide-renderer.js
js/editor/selection.js handles.js snapping.js text-edit.js toolbar.js thumbnails.js clipboard.js
js/io/pptx-reader.js pptx-writer.js(minimal-pptx-writer.js) color.js export-pdf.js export-png.js
js/present/player.js presenter.js transitions.js animations.js
js/app.js                           <- boot; window.App namespace
```
Test strategy: build fixtures with the writer + python-pptx (round-trip), assert JSON equality of import(export(model)); open exports in real PowerPoint/Keynote/LibreOffice (`soffice --headless --convert-to pdf`) to catch repair prompts.

---

## Appendix A - helper files in this folder (all classic scripts, no deps except JSZip for the writer)

| File | Purpose | Verified |
|---|---|---|
| `preset-shapes.js` | `window.PRESET_SHAPES` - 187 ECMA-376 preset geometries (guides, adjust defaults, handles, connection sites, text rect, paths); generated from the LibreOffice-hosted copy of `presetShapeDefinitions.xml` (`raw.githubusercontent.com/LibreOffice/core/master/oox/source/drawingml/customshapes/presetShapeDefinitions.xml`, 539 KB) by a 60-line Python converter | all 187 evaluate without NaN; visual check of ~55 shapes |
| `preset-shape-eval.js` | `PresetGeom.path(name,w,h,{adj})` -> `{d, paths[], rect, handles[], sites[], defaults}` and `PresetGeom.toSvg(...)` | closed forms of 8 polygon/arrow shapes match at 3 aspect ratios |
| `minimal-pptx-writer.js` | `PptxWriter.build(deck, JSZip)` -> Blob: master + 3 layouts + theme + notes + slides with shapes/text/images/lines/tables | produces package with 0 XML errors; python-pptx loads it (layout names, placeholders, notes, shapes, picture, table, connector) - not tested in real PowerPoint |
| `svg-charts.js` | `SvgCharts.render(model,w,h)` -> SVG string | 9 chart variants rendered and checked |

To regenerate `preset-shapes.js`: download the XML above, parse with any XML parser, for each top-level element collect `avLst/gdLst/ahLst/cxnLst/rect/pathLst` (keep `fmla` strings verbatim); the converter is trivial (see structure in 3.4).

Licence note: ECMA-376 preset definitions are part of the open standard (Open Specification Promise / ISO 29500); LibreOffice redistributes it under MPL-2.0. Keep attribution in the data file header.

---

## Appendix B - exact preset-shape formulas (auto-extracted from ECMA-376, ~55 common shapes)

Read as: `adj: name=default` | `text rect: l,t,r,b` (guides) | `guides:` evaluated in order, `name=op args` (ops: `*/ x y z` = x*y/z, `+- x y z` = x+y-z, `+/ x y z` = (x+y)/z, `?: x y z`, `pin lo v hi`, `sin/cos x ang`, `at2`, `cat2`, `sat2`, `mod`, `sqrt`, `min/max/abs`; angles in 1/60000 deg: `cd4`=90 deg, `cd2`=180, `3cd4`=270, `cd8`=45) | `path:` commands (`A wR hR stAng swAng` = arcTo from the current point, positive sweep = clockwise on screen). Built-ins: `l t r b w h hc vc ss ls wd2 hd2 wd3 wd4 wd6 wd8 wd10 hd2.. ssd2..`. All coordinates then scaled to the shape's actual `w x h`.

```
// rect   adj: -   text rect: l,t,r,b
path: M l t | L r t | L r b | L l b | Z

// roundRect   adj: adj=16667   text rect: il,il,ir,ib
guides: a=pin 0 adj 50000; x1=*/ ss a 100000; x2=+- r 0 x1; y2=+- b 0 x1; il=*/ x1 29289 100000; ir=+- r 0 il; ib=+- b 0 il
path: M l x1 | A x1 x1 cd2 cd4 | L x2 t | A x1 x1 3cd4 cd4 | L r y2 | A x1 x1 0 cd4 | L x1 b | A x1 x1 cd4 cd4 | Z

// ellipse   adj: -   text rect: il,it,ir,ib
guides: idx=cos wd2 2700000; idy=sin hd2 2700000; il=+- hc 0 idx; ir=+- hc idx 0; it=+- vc 0 idy; ib=+- vc idy 0
path: M l vc | A wd2 hd2 cd2 cd4 | A wd2 hd2 3cd4 cd4 | A wd2 hd2 0 cd4 | A wd2 hd2 cd4 cd4 | Z

// triangle   adj: adj=50000   text rect: x1,vc,x3,b
guides: a=pin 0 adj 100000; x1=*/ w a 200000; x2=*/ w a 100000; x3=+- x1 wd2 0
path: M l b | L x2 t | L r b | Z

// rtTriangle   adj: -   text rect: wd12,it,ir,ib
guides: it=*/ h 7 12; ir=*/ w 7 12; ib=*/ h 11 12
path: M l b | L l t | L r b | Z

// diamond   adj: -   text rect: wd4,hd4,ir,ib
guides: ir=*/ w 3 4; ib=*/ h 3 4
path: M l vc | L hc t | L r vc | L hc b | Z

// parallelogram   adj: adj=25000   text rect: il,it,ir,ib
guides: maxAdj=*/ 100000 w ss; a=pin 0 adj maxAdj; x1=*/ ss a 200000; x2=*/ ss a 100000; x6=+- r 0 x1; x5=+- r 0 x2; x3=*/ x5 1 2; x4=+- r 0 x3; il=*/ wd2 a maxAdj; q1=*/ 5 a maxAdj; q2=+/ 1 q1 12; il=*/ q2 w 1; it=*/ q2 h 1; ir=+- r 0 il; ib=+- b 0 it; q3=*/ h hc x2; y1=pin 0 q3 h; y2=+- b 0 y1
path: M l b | L x2 t | L r t | L x5 b | Z

// trapezoid   adj: adj=25000   text rect: il,it,ir,b
guides: maxAdj=*/ 50000 w ss; a=pin 0 adj maxAdj; x1=*/ ss a 200000; x2=*/ ss a 100000; x3=+- r 0 x2; x4=+- r 0 x1; il=*/ wd3 a maxAdj; it=*/ hd3 a maxAdj; ir=+- r 0 il
path: M l b | L x2 t | L x3 t | L r b | Z

// pentagon   adj: hf=105146, vf=110557   text rect: x2,it,x3,y2
guides: swd2=*/ wd2 hf 100000; shd2=*/ hd2 vf 100000; svc=*/ vc  vf 100000; dx1=cos swd2 1080000; dx2=cos swd2 18360000; dy1=sin shd2 1080000; dy2=sin shd2 18360000; x1=+- hc 0 dx1; x2=+- hc 0 dx2; x3=+- hc dx2 0; x4=+- hc dx1 0; y1=+- svc 0 dy1; y2=+- svc 0 dy2; it=*/ y1 dx2 dx1
path: M x1 y1 | L hc t | L x4 y1 | L x3 y2 | L x2 y2 | Z

// hexagon   adj: adj=25000, vf=115470   text rect: il,it,ir,ib
guides: maxAdj=*/ 50000 w ss; a=pin 0 adj maxAdj; shd2=*/ hd2 vf 100000; x1=*/ ss a 100000; x2=+- r 0 x1; dy1=sin shd2 3600000; y1=+- vc 0 dy1; y2=+- vc dy1 0; q1=*/ maxAdj -1 2; q2=+- a q1 0; q3=?: q2 4 2; q4=?: q2 3 2; q5=?: q2 q1 0; q6=+/ a q5 q1; q7=*/ q6 q4 -1; q8=+- q3 q7 0; il=*/ w q8 24; it=*/ h q8 24; ir=+- r 0 il; ib=+- b 0 it
path: M l vc | L x1 y1 | L x2 y1 | L r vc | L x2 y2 | L x1 y2 | Z

// octagon   adj: adj=29289   text rect: il,il,ir,ib
guides: a=pin 0 adj 50000; x1=*/ ss a 100000; x2=+- r 0 x1; y2=+- b 0 x1; il=*/ x1 1 2; ir=+- r 0 il; ib=+- b 0 il
path: M l x1 | L x1 t | L x2 t | L r x1 | L r y2 | L x2 b | L x1 b | L l y2 | Z

// star4   adj: adj=12500   text rect: sx1,sy1,sx2,sy2
guides: a=pin 0 adj 50000; iwd2=*/ wd2 a 50000; ihd2=*/ hd2 a 50000; sdx=cos iwd2 2700000; sdy=sin ihd2 2700000; sx1=+- hc 0 sdx; sx2=+- hc sdx 0; sy1=+- vc 0 sdy; sy2=+- vc sdy 0; yAdj=+- vc 0 ihd2
path: M l vc | L sx1 sy1 | L hc t | L sx2 sy1 | L r vc | L sx2 sy2 | L hc b | L sx1 sy2 | Z

// star5   adj: adj=19098, hf=105146, vf=110557   text rect: sx1,sy1,sx4,sy3
guides: a=pin 0 adj 50000; swd2=*/ wd2 hf 100000; shd2=*/ hd2 vf 100000; svc=*/ vc  vf 100000; dx1=cos swd2 1080000; dx2=cos swd2 18360000; dy1=sin shd2 1080000; dy2=sin shd2 18360000; x1=+- hc 0 dx1; x2=+- hc 0 dx2; x3=+- hc dx2 0; x4=+- hc dx1 0; y1=+- svc 0 dy1; y2=+- svc 0 dy2; iwd2=*/ swd2 a 50000; ihd2=*/ shd2 a 50000; sdx1=cos iwd2 20520000; sdx2=cos iwd2 3240000; sdy1=sin ihd2 3240000; sdy2=sin ihd2 20520000; sx1=+- hc 0 sdx1; sx2=+- hc 0 sdx2; sx3=+- hc sdx2 0; sx4=+- hc sdx1 0; sy1=+- svc 0 sdy1; sy2=+- svc 0 sdy2; sy3=+- svc ihd2 0; yAdj=+- svc 0 ihd2
path: M x1 y1 | L sx2 sy1 | L hc t | L sx3 sy1 | L x4 y1 | L sx4 sy2 | L x3 y2 | L hc sy3 | L x2 y2 | L sx1 sy2 | Z

// star6   adj: adj=28868, hf=115470   text rect: sx1,sy1,sx4,sy2
guides: a=pin 0 adj 50000; swd2=*/ wd2 hf 100000; dx1=cos swd2 1800000; x1=+- hc 0 dx1; x2=+- hc dx1 0; y2=+- vc hd4 0; iwd2=*/ swd2 a 50000; ihd2=*/ hd2 a 50000; sdx2=*/ iwd2 1 2; sx1=+- hc 0 iwd2; sx2=+- hc 0 sdx2; sx3=+- hc sdx2 0; sx4=+- hc iwd2 0; sdy1=sin ihd2 3600000; sy1=+- vc 0 sdy1; sy2=+- vc sdy1 0; yAdj=+- vc 0 ihd2
path: M x1 hd4 | L sx2 sy1 | L hc t | L sx3 sy1 | L x2 hd4 | L sx4 vc | L x2 y2 | L sx3 sy2 | L hc b | L sx2 sy2 | L x1 y2 | L sx1 vc | Z

// star8   adj: adj=37500   text rect: sx1,sy1,sx4,sy4
guides: a=pin 0 adj 50000; dx1=cos wd2 2700000; x1=+- hc 0 dx1; x2=+- hc dx1 0; dy1=sin hd2 2700000; y1=+- vc 0 dy1; y2=+- vc dy1 0; iwd2=*/ wd2 a 50000; ihd2=*/ hd2 a 50000; sdx1=*/ iwd2 92388 100000; sdx2=*/ iwd2 38268 100000; sdy1=*/ ihd2 92388 100000; sdy2=*/ ihd2 38268 100000; sx1=+- hc 0 sdx1; sx2=+- hc 0 sdx2; sx3=+- hc sdx2 0; sx4=+- hc sdx1 0; sy1=+- vc 0 sdy1; sy2=+- vc 0 sdy2; sy3=+- vc sdy2 0; sy4=+- vc sdy1 0; yAdj=+- vc 0 ihd2
path: M l vc | L sx1 sy2 | L x1 y1 | L sx2 sy1 | L hc t | L sx3 sy1 | L x2 y1 | L sx4 sy2 | L r vc | L sx4 sy3 | L x2 y2 | L sx3 sy4 | L hc b | L sx2 sy4 | L x1 y2 | L sx1 sy3 | Z

// rightArrow   adj: adj1=50000, adj2=50000   text rect: l,y1,x2,y2
guides: maxAdj2=*/ 100000 w ss; a1=pin 0 adj1 100000; a2=pin 0 adj2 maxAdj2; dx1=*/ ss a2 100000; x1=+- r 0 dx1; dy1=*/ h a1 200000; y1=+- vc 0 dy1; y2=+- vc dy1 0; dx2=*/ y1 dx1 hd2; x2=+- x1 dx2 0
path: M l y1 | L x1 y1 | L x1 t | L r vc | L x1 b | L x1 y2 | L l y2 | Z

// leftArrow   adj: adj1=50000, adj2=50000   text rect: x1,y1,r,y2
guides: maxAdj2=*/ 100000 w ss; a1=pin 0 adj1 100000; a2=pin 0 adj2 maxAdj2; dx2=*/ ss a2 100000; x2=+- l dx2 0; dy1=*/ h a1 200000; y1=+- vc 0 dy1; y2=+- vc dy1 0; dx1=*/ y1 dx2 hd2; x1=+- x2  0 dx1
path: M l vc | L x2 t | L x2 y1 | L r y1 | L r y2 | L x2 y2 | L x2 b | Z

// upArrow   adj: adj1=50000, adj2=50000   text rect: x1,y1,x2,b
guides: maxAdj2=*/ 100000 h ss; a1=pin 0 adj1 100000; a2=pin 0 adj2 maxAdj2; dy2=*/ ss a2 100000; y2=+- t dy2 0; dx1=*/ w a1 200000; x1=+- hc 0 dx1; x2=+- hc dx1 0; dy1=*/ x1 dy2 wd2; y1=+- y2  0 dy1
path: M l y2 | L hc t | L r y2 | L x2 y2 | L x2 b | L x1 b | L x1 y2 | Z

// downArrow   adj: adj1=50000, adj2=50000   text rect: x1,t,x2,y2
guides: maxAdj2=*/ 100000 h ss; a1=pin 0 adj1 100000; a2=pin 0 adj2 maxAdj2; dy1=*/ ss a2 100000; y1=+- b 0 dy1; dx1=*/ w a1 200000; x1=+- hc 0 dx1; x2=+- hc dx1 0; dy2=*/ x1 dy1 wd2; y2=+- y1 dy2 0
path: M l y1 | L x1 y1 | L x1 t | L x2 t | L x2 y1 | L r y1 | L hc b | Z

// leftRightArrow   adj: adj1=50000, adj2=50000   text rect: x1,y1,x4,y2
guides: maxAdj2=*/ 50000 w ss; a1=pin 0 adj1 100000; a2=pin 0 adj2 maxAdj2; x2=*/ ss a2 100000; x3=+- r 0 x2; dy=*/ h a1 200000; y1=+- vc 0 dy; y2=+- vc dy 0; dx1=*/ y1 x2 hd2; x1=+- x2 0 dx1; x4=+- x3 dx1 0
path: M l vc | L x2 t | L x2 y1 | L x3 y1 | L x3 t | L r vc | L x3 b | L x3 y2 | L x2 y2 | L x2 b | Z

// bentArrow   adj: adj1=25000, adj2=25000, adj3=25000, adj4=43750   text rect: l,t,r,b
guides: a2=pin 0 adj2 50000; maxAdj1=*/ a2 2 1; a1=pin 0 adj1 maxAdj1; a3=pin 0 adj3 50000; th=*/ ss a1 100000; aw2=*/ ss a2 100000; th2=*/ th 1 2; dh2=+- aw2 0 th2; ah=*/ ss a3 100000; bw=+- r 0 ah; bh=+- b 0 dh2; bs=min bw bh; maxAdj4=*/ 100000 bs ss; a4=pin 0 adj4 maxAdj4; bd=*/ ss a4 100000; bd3=+- bd 0 th; bd2=max bd3 0; x3=+- th bd2 0; x4=+- r 0 ah; y3=+- dh2 th 0; y4=+- y3 dh2 0; y5=+- dh2 bd 0; y6=+- y3 bd2 0
path: M l b | L l y5 | A bd bd cd2 cd4 | L x4 dh2 | L x4 t | L r aw2 | L x4 y4 | L x4 y3 | L x3 y3 | A bd2 bd2 3cd4 -5400000 | L th b | Z

// chevron   adj: adj=50000   text rect: il,t,ir,b
guides: maxAdj=*/ 100000 w ss; a=pin 0 adj maxAdj; x1=*/ ss a 100000; x2=+- r 0 x1; x3=*/ x2 1 2; dx=+- x2 0 x1; il=?: dx x1 l; ir=?: dx x2 r
path: M l t | L x2 t | L r vc | L x2 b | L l b | L x1 vc | Z

// homePlate   adj: adj=50000   text rect: l,t,ir,b
guides: maxAdj=*/ 100000 w ss; a=pin 0 adj maxAdj; dx1=*/ ss a 100000; x1=+- r 0 dx1; ir=+/ x1 r 2; x2=*/ x1 1 2
path: M l t | L x1 t | L r vc | L x1 b | L l b | Z

// wedgeRectCallout   adj: adj1=-20833, adj2=62500   text rect: l,t,r,b
guides: dxPos=*/ w adj1 100000; dyPos=*/ h adj2 100000; xPos=+- hc dxPos 0; yPos=+- vc dyPos 0; dx=+- xPos 0 hc; dy=+- yPos 0 vc; dq=*/ dxPos h w; ady=abs dyPos; adq=abs dq; dz=+- ady 0 adq; xg1=?: dxPos 7 2; xg2=?: dxPos 10 5; x1=*/ w xg1 12; x2=*/ w xg2 12; yg1=?: dyPos 7 2; yg2=?: dyPos 10 5; y1=*/ h yg1 12; y2=*/ h yg2 12; t1=?: dxPos l xPos; xl=?: dz l t1; t2=?: dyPos x1 xPos; xt=?: dz t2 x1; t3=?: dxPos xPos r; xr=?: dz r t3; t4=?: dyPos xPos x1; xb=?: dz t4 x1; t5=?: dxPos y1 yPos; yl=?: dz y1 t5; t6=?: dyPos t yPos; yt=?: dz t6 t; t7=?: dxPos yPos y1; yr=?: dz y1 t7; t8=?: dyPos yPos b; yb=?: dz t8 b
path: M l t | L x1 t | L xt yt | L x2 t | L r t | L r y1 | L xr yr | L r y2 | L r b | L x2 b | L xb yb | L x1 b | L l b | L l y2 | L xl yl | L l y1 | Z

// wedgeEllipseCallout   adj: adj1=-20833, adj2=62500   text rect: il,it,ir,ib
guides: dxPos=*/ w adj1 100000; dyPos=*/ h adj2 100000; xPos=+- hc dxPos 0; yPos=+- vc dyPos 0; sdx=*/ dxPos h 1; sdy=*/ dyPos w 1; pang=at2 sdx sdy; stAng=+- pang 660000 0; enAng=+- pang 0 660000; dx1=cos wd2 stAng; dy1=sin hd2 stAng; x1=+- hc dx1 0; y1=+- vc dy1 0; dx2=cos wd2 enAng; dy2=sin hd2 enAng; x2=+- hc dx2 0; y2=+- vc dy2 0; stAng1=at2 dx1 dy1; enAng1=at2 dx2 dy2; swAng1=+- enAng1 0 stAng1; swAng2=+- swAng1 21600000 0; swAng=?: swAng1 swAng1 swAng2; idx=cos wd2 2700000; idy=sin hd2 2700000; il=+- hc 0 idx; ir=+- hc idx 0; it=+- vc 0 idy; ib=+- vc idy 0
path: M xPos yPos | L x1 y1 | A wd2 hd2 stAng1 swAng | Z

// heart   adj: -   text rect: il,hd4,ir,ib
guides: dx1=*/ w 49 48; dx2=*/ w 10 48; x1=+- hc 0 dx1; x2=+- hc 0 dx2; x3=+- hc dx2 0; x4=+- hc dx1 0; y1=+- t 0 hd3; il=*/ w 1 6; ir=*/ w 5 6; ib=*/ h 2 3
path: M hc hd4 | C x3 y1 x4 hd4 hc b | C x1 hd4 x2 y1 hc hd4 | Z

// cloud   adj: -   text rect: il,it,ir,ib
guides: il=*/ w 2977 21600; it=*/ h 3262 21600; ir=*/ w 17087 21600; ib=*/ h 17337 21600; g27=*/ w 67 21600; g28=*/ h 21577 21600; g29=*/ w 21582 21600; g30=*/ h 1235 21600
path1 w=43200 h=43200: M 3900 14370 | A 6753 9190 -11429249 7426832 | A 5333 7267 -8646143 5396714 | A 4365 5945 -8748475 5983381 | A 4857 6595 -7859164 7034504 | A 5333 7273 -4722533 6541615 | A 6775 9220 -2776035 7816140 | A 5785 7867 37501 6842000 | A 6752 9215 1347096 6910353 | A 7720 10543 3974558 4542661 | A 4360 5918 -16496525 8804134 | A 4345 5945 -14809710 9151131 | Z
path2 fill=none w=43200 h=43200: M 4693 26177 | A 4345 5945 5204520 1585770 | M 6928 34899 | A 4360 5918 4416628 686848 | M 16478 39090 | A 6752 9215 8257449 844866 | M 28827 34751 | A 6752 9215 387196 959901 | M 34129 22954 | A 5785 7867 -4217541 4255042 | M 41798 15354 | A 5333 7273 1819082 1665090 | M 38324 5426 | A 4857 6595 -824660 891534 | M 29078 3952 | A 4857 6595 -8950887 1091722 | M 22141 4720 | A 4365 5945 -9809656 1061181 | M 14000 5192 | A 6753 9190 -4002417 739161 | M 4127 15789 | A 6753 9190 9459261 711490

// lightningBolt   adj: -   text rect: x4,y4,x9,y10
guides: x1=*/ w 5022 21600; x3=*/ w 8472 21600; x4=*/ w 8757 21600; x5=*/ w 10012 21600; x8=*/ w 12860 21600; x9=*/ w 13917 21600; x11=*/ w 16577 21600; y1=*/ h 3890 21600; y2=*/ h 6080 21600; y4=*/ h 7437 21600; y6=*/ h 9705 21600; y7=*/ h 12007 21600; y10=*/ h 14277 21600; y11=*/ h 14915 21600
path w=21600 h=21600: M 8472 0 | L 12860 6080 | L 11050 6797 | L 16577 12007 | L 14767 12877 | L 21600 21600 | L 10012 14915 | L 12222 13987 | L 5022 9705 | L 7602 8382 | L 0 3890 | Z

// moon   adj: adj=50000   text rect: g12w,g15h,g0w,g16h
guides: a=pin 0 adj 87500; g0=*/ ss a 100000; g0w=*/ g0 w ss; g1=+- ss 0 g0; g2=*/ g0 g0 g1; g3=*/ ss ss g1; g4=*/ g3 2 1; g5=+- g4 0 g2; g6=+- g5 0 g0; g6w=*/ g6 w ss; g7=*/ g5 1 2; g8=+- g7 0 g0; dy1=*/ g8 hd2 ss; g10h=+- vc 0 dy1; g11h=+- vc dy1 0; g12=*/ g0 9598 32768; g12w=*/ g12 w ss; g13=+- ss 0 g12; q1=*/ ss ss 1; q2=*/ g13 g13 1; q3=+- q1 0 q2; q4=sqrt q3; dy4=*/ q4 hd2 ss; g15h=+- vc 0 dy4; g16h=+- vc dy4 0; g17w=+- g6w 0 g0w; g18w=*/ g17w 1 2; dx2p=+- g0w g18w w; dx2=*/ dx2p -1 1; dy2=*/ hd2 -1 1; stAng1=at2 dx2 dy2; enAngp1=at2 dx2 hd2; enAng1=+- enAngp1 0 21600000; swAng1=+- enAng1 0 stAng1
path: M r b | A w hd2 cd4 cd2 | A g18w dy1 stAng1 swAng1 | Z

// sun   adj: adj=25000   text rect: x9,y9,x8,y8
// 47 guides - too long to list; see preset-shapes.js

// smileyFace   adj: adj=4653   text rect: il,it,ir,ib
guides: a=pin -4653 adj 4653; x1=*/ w 4969 21699; x2=*/ w 6215 21600; x3=*/ w 13135 21600; x4=*/ w 16640 21600; y1=*/ h 7570 21600; y3=*/ h 16515 21600; dy2=*/ h a 100000; y2=+- y3 0 dy2; y4=+- y3 dy2 0; dy3=*/ h a 50000; y5=+- y4 dy3 0; idx=cos wd2 2700000; idy=sin hd2 2700000; il=+- hc 0 idx; ir=+- hc idx 0; it=+- vc 0 idy; ib=+- vc idy 0; wR=*/ w 1125 21600; hR=*/ h 1125 21600
path1 stroke=false: M l vc | A wd2 hd2 cd2 21600000 | Z
path2 fill=darkenLess: M x2 y1 | A wR hR cd2 21600000 | M x3 y1 | A wR hR cd2 21600000
path3 fill=none: M x1 y2 | Q hc y5 x4 y2
path4 fill=none: M l vc | A wd2 hd2 cd2 21600000 | Z

// plus   adj: adj=25000   text rect: il,it,ir,ib
guides: a=pin 0 adj 50000; x1=*/ ss a 100000; x2=+- r 0 x1; y2=+- b 0 x1; d=+- w 0 h; il=?: d l x1; ir=?: d r x2; it=?: d x1 t; ib=?: d y2 b
path: M l x1 | L x1 x1 | L x1 t | L x2 t | L x2 x1 | L r x1 | L r y2 | L x2 y2 | L x2 b | L x1 b | L x1 y2 | L l y2 | Z

// mathPlus   adj: adj1=23520   text rect: x1,y2,x4,y3
guides: a1=pin 0 adj1 73490; dx1=*/ w 73490 200000; dy1=*/ h 73490 200000; dx2=*/ ss a1 200000; x1=+- hc 0 dx1; x2=+- hc 0 dx2; x3=+- hc dx2 0; x4=+- hc dx1 0; y1=+- vc 0 dy1; y2=+- vc 0 dx2; y3=+- vc dx2 0; y4=+- vc dy1 0
path: M x1 y2 | L x2 y2 | L x2 y1 | L x3 y1 | L x3 y2 | L x4 y2 | L x4 y3 | L x3 y3 | L x3 y4 | L x2 y4 | L x2 y3 | L x1 y3 | Z

// donut   adj: adj=25000   text rect: il,it,ir,ib
guides: a=pin 0 adj 50000; dr=*/ ss a 100000; iwd2=+- wd2 0 dr; ihd2=+- hd2 0 dr; idx=cos wd2 2700000; idy=sin hd2 2700000; il=+- hc 0 idx; ir=+- hc idx 0; it=+- vc 0 idy; ib=+- vc idy 0
path: M l vc | A wd2 hd2 cd2 cd4 | A wd2 hd2 3cd4 cd4 | A wd2 hd2 0 cd4 | A wd2 hd2 cd4 cd4 | Z | M dr vc | A iwd2 ihd2 cd2 -5400000 | A iwd2 ihd2 cd4 -5400000 | A iwd2 ihd2 0 -5400000 | A iwd2 ihd2 3cd4 -5400000 | Z

// noSmoking   adj: adj=18750   text rect: il,it,ir,ib
guides: a=pin 0 adj 50000; dr=*/ ss a 100000; iwd2=+- wd2 0 dr; ihd2=+- hd2 0 dr; ang=at2 w h; ct=cos ihd2 ang; st=sin iwd2 ang; m=mod ct st 0; n=*/ iwd2 ihd2 m; drd2=*/ dr 1 2; dang=at2 n drd2; dang2=*/ dang 2 1; swAng=+- -10800000 dang2 0; t3=at2 w h; stAng1=+- t3 0 dang; stAng2=+- stAng1 0 cd2; ct1=cos ihd2 stAng1; st1=sin iwd2 stAng1; m1=mod ct1 st1 0; n1=*/ iwd2 ihd2 m1; dx1=cos n1 stAng1; dy1=sin n1 stAng1; x1=+- hc dx1 0; y1=+- vc dy1 0; x2=+- hc 0 dx1; y2=+- vc 0 dy1; idx=cos wd2 2700000; idy=sin hd2 2700000; il=+- hc 0 idx; ir=+- hc idx 0; it=+- vc 0 idy; ib=+- vc idy 0
path: M l vc | A wd2 hd2 cd2 cd4 | A wd2 hd2 3cd4 cd4 | A wd2 hd2 0 cd4 | A wd2 hd2 cd4 cd4 | Z | M x1 y1 | A iwd2 ihd2 stAng1 swAng | Z | M x2 y2 | A iwd2 ihd2 stAng2 swAng | Z

// blockArc   adj: adj1=10800000, adj2=0, adj3=25000   text rect: il,it,ir,ib
// 71 guides - too long to list; see preset-shapes.js

// flowChartProcess   adj: -   text rect: l,t,r,b
path w=1 h=1: M 0 0 | L 1 0 | L 1 1 | L 0 1 | Z

// flowChartDecision   adj: -   text rect: wd4,hd4,ir,ib
guides: ir=*/ w 3 4; ib=*/ h 3 4
path w=2 h=2: M 0 1 | L 1 0 | L 2 1 | L 1 2 | Z

// flowChartTerminator   adj: -   text rect: il,it,ir,ib
guides: il=*/ w 1018 21600; ir=*/ w 20582 21600; it=*/ h 3163 21600; ib=*/ h 18437 21600
path w=21600 h=21600: M 3475 0 | L 18125 0 | A 3475 10800 3cd4 cd2 | L 3475 21600 | A 3475 10800 cd4 cd2 | Z

// flowChartDocument   adj: -   text rect: l,t,r,y1
guides: y1=*/ h 17322 21600; y2=*/ h 20172 21600
path w=21600 h=21600: M 0 0 | L 21600 0 | L 21600 17322 | C 10800 17322 10800 23922 0 20172 | Z

// flowChartInputOutput   adj: -   text rect: wd5,t,x5,b
guides: x3=*/ w 2 5; x4=*/ w 3 5; x5=*/ w 4 5; x6=*/ w 9 10
path w=5 h=5: M 0 5 | L 1 0 | L 5 0 | L 4 5 | Z

// leftBrace   adj: adj1=8333, adj2=50000   text rect: il,it,r,ib
guides: a2=pin 0 adj2 100000; q1=+- 100000 0 a2; q2=min q1 a2; q3=*/ q2 1 2; maxAdj1=*/ q3 h ss; a1=pin 0 adj1 maxAdj1; y1=*/ ss a1 100000; y3=*/ h a2 100000; y4=+- y3 y1 0; dx1=cos wd2 2700000; dy1=sin y1 2700000; il=+- r 0 dx1; it=+- y1 0 dy1; ib=+- b dy1 y1
path1 stroke=false: M r b | A wd2 y1 cd4 cd4 | L hc y4 | A wd2 y1 0 -5400000 | A wd2 y1 cd4 -5400000 | L hc y1 | A wd2 y1 cd2 cd4 | Z
path2 fill=none: M r b | A wd2 y1 cd4 cd4 | L hc y4 | A wd2 y1 0 -5400000 | A wd2 y1 cd4 -5400000 | L hc y1 | A wd2 y1 cd2 cd4

// rightBrace   adj: adj1=8333, adj2=50000   text rect: l,it,ir,ib
guides: a2=pin 0 adj2 100000; q1=+- 100000 0 a2; q2=min q1 a2; q3=*/ q2 1 2; maxAdj1=*/ q3 h ss; a1=pin 0 adj1 maxAdj1; y1=*/ ss a1 100000; y3=*/ h a2 100000; y2=+- y3 0 y1; y4=+- b 0 y1; dx1=cos wd2 2700000; dy1=sin y1 2700000; ir=+- l dx1 0; it=+- y1 0 dy1; ib=+- b dy1 y1
path1 stroke=false: M l t | A wd2 y1 3cd4 cd4 | L hc y2 | A wd2 y1 cd2 -5400000 | A wd2 y1 3cd4 -5400000 | L hc y4 | A wd2 y1 0 cd4 | Z
path2 fill=none: M l t | A wd2 y1 3cd4 cd4 | L hc y2 | A wd2 y1 cd2 -5400000 | A wd2 y1 3cd4 -5400000 | L hc y4 | A wd2 y1 0 cd4

// leftBracket   adj: adj=8333   text rect: il,it,r,ib
guides: maxAdj=*/ 50000 h ss; a=pin 0 adj maxAdj; y1=*/ ss a 100000; y2=+- b 0 y1; dx1=cos w 2700000; dy1=sin y1 2700000; il=+- r 0 dx1; it=+- y1 0 dy1; ib=+- b dy1 y1
path1 stroke=false: M r b | A w y1 cd4 cd4 | L l y1 | A w y1 cd2 cd4 | Z
path2 fill=none: M r b | A w y1 cd4 cd4 | L l y1 | A w y1 cd2 cd4

// rightBracket   adj: adj=8333   text rect: l,it,ir,ib
guides: maxAdj=*/ 50000 h ss; a=pin 0 adj maxAdj; y1=*/ ss a 100000; y2=+- b 0 y1; dx1=cos w 2700000; dy1=sin y1 2700000; ir=+- l dx1 0; it=+- y1 0 dy1; ib=+- b dy1 y1
path1 stroke=false: M l t | A w y1 3cd4 cd4 | L r y2 | A w y1 0 cd4 | Z
path2 fill=none: M l t | A w y1 3cd4 cd4 | L r y2 | A w y1 0 cd4

// bracePair   adj: adj=8333   text rect: il,il,ir,ib
guides: a=pin 0 adj 25000; x1=*/ ss a 100000; x2=*/ ss a 50000; x3=+- r 0 x2; x4=+- r 0 x1; y2=+- vc 0 x1; y3=+- vc x1 0; y4=+- b 0 x1; it=*/ x1 29289 100000; il=+- x1 it 0; ir=+- r 0 il; ib=+- b 0 it
path1 stroke=false: M x2 b | A x1 x1 cd4 cd4 | L x1 y3 | A x1 x1 0 -5400000 | A x1 x1 cd4 -5400000 | L x1 x1 | A x1 x1 cd2 cd4 | L x3 t | A x1 x1 3cd4 cd4 | L x4 y2 | A x1 x1 cd2 -5400000 | A x1 x1 3cd4 -5400000 | L x4 y4 | A x1 x1 0 cd4 | Z
path2 fill=none: M x2 b | A x1 x1 cd4 cd4 | L x1 y3 | A x1 x1 0 -5400000 | A x1 x1 cd4 -5400000 | L x1 x1 | A x1 x1 cd2 cd4 | M x3 t | A x1 x1 3cd4 cd4 | L x4 y2 | A x1 x1 cd2 -5400000 | A x1 x1 3cd4 -5400000 | L x4 y4 | A x1 x1 0 cd4

// bracketPair   adj: adj=16667   text rect: il,il,ir,ib
guides: a=pin 0 adj 50000; x1=*/ ss a 100000; x2=+- r 0 x1; y2=+- b 0 x1; il=*/ x1 29289 100000; ir=+- r 0 il; ib=+- b 0 il
path1 stroke=false: M l x1 | A x1 x1 cd2 cd4 | L x2 t | A x1 x1 3cd4 cd4 | L r y2 | A x1 x1 0 cd4 | L x1 b | A x1 x1 cd4 cd4 | Z
path2 fill=none: M x1 b | A x1 x1 cd4 cd4 | L l x1 | A x1 x1 cd2 cd4 | M x2 t | A x1 x1 3cd4 cd4 | L r y2 | A x1 x1 0 cd4

// ribbon2   adj: adj1=16667, adj2=50000   text rect: x2,t,x9,y2
guides: a1=pin 0 adj1 33333; a2=pin 25000 adj2 75000; x10=+- r 0 wd8; dx2=*/ w a2 200000; x2=+- hc 0 dx2; x9=+- hc dx2 0; x3=+- x2 wd32 0; x8=+- x9 0 wd32; x5=+- x2 wd8 0; x6=+- x9 0 wd8; x4=+- x5 0 wd32; x7=+- x6 wd32 0; dy1=*/ h a1 200000; y1=+- b 0 dy1; dy2=*/ h a1 100000; y2=+- b 0 dy2; y4=+- t dy2 0; y3=+/ y4 b 2; hR=*/ h a1 400000; y6=+- b 0 hR; y7=+- y1 0 hR
path1 stroke=false: M l b | L x4 b | A wd32 hR cd4 -10800000 | L x3 y1 | A wd32 hR cd4 cd2 | L x8 y2 | A wd32 hR 3cd4 cd2 | L x7 y1 | A wd32 hR 3cd4 -10800000 | L r b | L x10 y3 | L r y4 | L x9 y4 | L x9 hR | A wd32 hR 0 -5400000 | L x3 t | A wd32 hR 3cd4 -5400000 | L x2 y4 | L l y4 | L wd8 y3 | Z
path2 fill=darkenLess stroke=false: M x5 y6 | A wd32 hR 0 -5400000 | L x3 y1 | A wd32 hR cd4 cd2 | L x5 y2 | Z | M x6 y6 | A wd32 hR cd2 cd4 | L x8 y1 | A wd32 hR cd4 -10800000 | L x6 y2 | Z
path3 fill=none: M l b | L wd8 y3 | L l y4 | L x2 y4 | L x2 hR | A wd32 hR cd2 cd4 | L x8 t | A wd32 hR 3cd4 cd4 | L x9 y4 | L x9 y4 | L r y4 | L x10 y3 | L r b | L x7 b | A wd32 hR cd4 cd2 | L x8 y1 | A wd32 hR cd4 -10800000 | L x3 y2 | A wd32 hR 3cd4 -10800000 | L x4 y1 | A wd32 hR 3cd4 cd2 | Z | M x5 y2 | L x5 y6 | M x6 y6 | L x6 y2 | M x2 y7 | L x2 y4 | M x9 y4 | L x9 y7

// wave   adj: adj1=12500, adj2=0   text rect: il,it,ir,ib
guides: a1=pin 0 adj1 20000; a2=pin -10000 adj2 10000; y1=*/ h a1 100000; dy2=*/ y1 10 3; y2=+- y1 0 dy2; y3=+- y1 dy2 0; y4=+- b 0 y1; y5=+- y4 0 dy2; y6=+- y4 dy2 0; dx1=*/ w a2 100000; of2=*/ w a2 50000; x1=abs dx1; dx2=?: of2 0 of2; x2=+- l 0 dx2; dx5=?: of2 of2 0; x5=+- r 0 dx5; dx3=+/ dx2 x5 3; x3=+- x2 dx3 0; x4=+/ x3 x5 2; x6=+- l dx5 0; x10=+- r dx2 0; x7=+- x6 dx3 0; x8=+/ x7 x10 2; x9=+- r 0 x1; xAdj=+- hc dx1 0; xAdj2=+- hc 0 dx1; il=max x2 x6; ir=min x5 x10; it=*/ h a1 50000; ib=+- b 0 it
path: M x2 y1 | C x3 y2 x4 y3 x5 y1 | L x10 y4 | C x8 y6 x7 y5 x6 y4 | Z

// cloudCallout   adj: adj1=-20833, adj2=62500   text rect: il,it,ir,ib
guides: dxPos=*/ w adj1 100000; dyPos=*/ h adj2 100000; xPos=+- hc dxPos 0; yPos=+- vc dyPos 0; ht=cat2 hd2 dxPos dyPos; wt=sat2 wd2 dxPos dyPos; g2=cat2 wd2 ht wt; g3=sat2 hd2 ht wt; g4=+- hc g2 0; g5=+- vc g3 0; g6=+- g4 0 xPos; g7=+- g5 0 yPos; g8=mod g6 g7 0; g9=*/ ss 6600 21600; g10=+- g8 0 g9; g11=*/ g10 1 3; g12=*/ ss 1800 21600; g13=+- g11 g12 0; g14=*/ g13 g6 g8; g15=*/ g13 g7 g8; g16=+- g14 xPos 0; g17=+- g15 yPos 0; g18=*/ ss 4800 21600; g19=*/ g11 2 1; g20=+- g18 g19 0; g21=*/ g20 g6 g8; g22=*/ g20 g7 g8; g23=+- g21 xPos 0; g24=+- g22 yPos 0; g25=*/ ss 1200 21600; g26=*/ ss 600 21600; x23=+- xPos g26 0; x24=+- g16 g25 0; x25=+- g23 g12 0; il=*/ w 2977 21600; it=*/ h 3262 21600; ir=*/ w 17087 21600; ib=*/ h 17337 21600; g27=*/ w 67 21600; g28=*/ h 21577 21600; g29=*/ w 21582 21600; g30=*/ h 1235 21600; pang=at2 dxPos dyPos
path1 w=43200 h=43200: M 3900 14370 | A 6753 9190 -11429249 7426832 | A 5333 7267 -8646143 5396714 | A 4365 5945 -8748475 5983381 | A 4857 6595 -7859164 7034504 | A 5333 7273 -4722533 6541615 | A 6775 9220 -2776035 7816140 | A 5785 7867 37501 6842000 | A 6752 9215 1347096 6910353 | A 7720 10543 3974558 4542661 | A 4360 5918 -16496525 8804134 | A 4345 5945 -14809710 9151131 | Z
path2: M x23 yPos | A g26 g26 0 21600000 | Z
path3: M x24 g17 | A g25 g25 0 21600000 | Z
path4: M x25 g24 | A g12 g12 0 21600000 | Z
path5 fill=none w=43200 h=43200: M 4693 26177 | A 4345 5945 5204520 1585770 | M 6928 34899 | A 4360 5918 4416628 686848 | M 16478 39090 | A 6752 9215 8257449 844866 | M 28827 34751 | A 6752 9215 387196 959901 | M 34129 22954 | A 5785 7867 -4217541 4255042 | M 41798 15354 | A 5333 7273 1819082 1665090 | M 38324 5426 | A 4857 6595 -824660 891534 | M 29078 3952 | A 4857 6595 -8950887 1091722 | M 22141 4720 | A 4365 5945 -9809656 1061181 | M 14000 5192 | A 6753 9190 -4002417 739161 | M 4127 15789 | A 6753 9190 9459261 711490

// arc   adj: adj1=16200000, adj2=0   text rect: il,it,ir,ib
guides: stAng=pin 0 adj1 21599999; enAng=pin 0 adj2 21599999; sw11=+- enAng 0 stAng; sw12=+- sw11 21600000 0; swAng=?: sw11 sw11 sw12; wt1=sin wd2 stAng; ht1=cos hd2 stAng; dx1=cat2 wd2 ht1 wt1; dy1=sat2 hd2 ht1 wt1; wt2=sin wd2 enAng; ht2=cos hd2 enAng; dx2=cat2 wd2 ht2 wt2; dy2=sat2 hd2 ht2 wt2; x1=+- hc dx1 0; y1=+- vc dy1 0; x2=+- hc dx2 0; y2=+- vc dy2 0; sw0=+- 21600000 0 stAng; da1=+- swAng 0 sw0; g1=max x1 x2; ir=?: da1 r g1; sw1=+- cd4 0 stAng; sw2=+- 27000000 0 stAng; sw3=?: sw1 sw1 sw2; da2=+- swAng 0 sw3; g5=max y1 y2; ib=?: da2 b g5; sw4=+- cd2 0 stAng; sw5=+- 32400000 0 stAng; sw6=?: sw4 sw4 sw5; da3=+- swAng 0 sw6; g9=min x1 x2; il=?: da3 l g9; sw7=+- 3cd4 0 stAng; sw8=+- 37800000 0 stAng; sw9=?: sw7 sw7 sw8; da4=+- swAng 0 sw9; g13=min y1 y2; it=?: da4 t g13; cang1=+- stAng 0 cd4; cang2=+- enAng cd4 0; cang3=+/ cang1 cang2 2
path1 stroke=false: M x1 y1 | A wd2 hd2 stAng swAng | L hc vc | Z
path2 fill=none: M x1 y1 | A wd2 hd2 stAng swAng

// pie   adj: adj1=0, adj2=16200000   text rect: il,it,ir,ib
guides: stAng=pin 0 adj1 21599999; enAng=pin 0 adj2 21599999; sw1=+- enAng 0 stAng; sw2=+- sw1 21600000 0; swAng=?: sw1 sw1 sw2; wt1=sin wd2 stAng; ht1=cos hd2 stAng; dx1=cat2 wd2 ht1 wt1; dy1=sat2 hd2 ht1 wt1; x1=+- hc dx1 0; y1=+- vc dy1 0; wt2=sin wd2 enAng; ht2=cos hd2 enAng; dx2=cat2 wd2 ht2 wt2; dy2=sat2 hd2 ht2 wt2; x2=+- hc dx2 0; y2=+- vc dy2 0; idx=cos wd2 2700000; idy=sin hd2 2700000; il=+- hc 0 idx; ir=+- hc idx 0; it=+- vc 0 idy; ib=+- vc idy 0
path: M x1 y1 | A wd2 hd2 stAng swAng | L hc vc | Z

// can   adj: adj=25000   text rect: l,y2,r,y3
guides: maxAdj=*/ 50000 h ss; a=pin 0 adj maxAdj; y1=*/ ss a 200000; y2=+- y1 y1 0; y3=+- b 0 y1
path1 stroke=false: M l y1 | A wd2 y1 cd2 -10800000 | L r y3 | A wd2 y1 0 cd2 | Z
path2 fill=lighten stroke=false: M l y1 | A wd2 y1 cd2 cd2 | A wd2 y1 0 cd2 | Z
path3 fill=none: M r y1 | A wd2 y1 0 cd2 | A wd2 y1 cd2 cd2 | L r y3 | A wd2 y1 0 cd2 | L l y1

// cube   adj: adj=25000   text rect: l,y1,x4,b
guides: a=pin 0 adj 100000; y1=*/ ss a 100000; y4=+- b 0 y1; y2=*/ y4 1 2; y3=+/ y1 b 2; x4=+- r 0 y1; x2=*/ x4 1 2; x3=+/ y1 r 2
path1 stroke=false: M l y1 | L x4 y1 | L x4 b | L l b | Z
path2 fill=darkenLess stroke=false: M x4 y1 | L r t | L r y4 | L x4 b | Z
path3 fill=lightenLess stroke=false: M l y1 | L y1 t | L r t | L x4 y1 | Z
path4 fill=none: M l y1 | L y1 t | L r t | L r y4 | L x4 b | L l b | Z | M l y1 | L x4 y1 | L r t | M x4 y1 | L x4 b

// foldedCorner   adj: adj=16667   text rect: l,t,r,y2
guides: a=pin 0 adj 50000; dy2=*/ ss a 100000; dy1=*/ dy2 1 5; x1=+- r 0 dy2; x2=+- x1 dy1 0; y2=+- b 0 dy2; y1=+- y2 dy1 0
path1 stroke=false: M l t | L r t | L r y2 | L x1 b | L l b | Z
path2 fill=darkenLess stroke=false: M x1 b | L x2 y1 | L r y2 | Z
path3 fill=none: M x1 b | L x2 y1 | L r y2 | L x1 b | L l b | L l t | L r t | L r y2
```
